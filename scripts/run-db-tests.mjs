import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const root = fileURLToPath(new URL('../', import.meta.url));
const local = '127.0.0.1';
const replicaSet = 'storageviewr_2b';
const childEnv = {};
for (const name of ['PATH', 'SystemRoot', 'SystemDrive', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'LC_ALL']) {
  if (process.env[name]) childEnv[name] = process.env[name];
}

async function localPort() {
  const listener = createServer().listen(0, local);
  await once(listener, 'listening');
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));
  return port;
}

async function waitForMongo(child, ready) {
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`mongod avslutades med kod ${child.exitCode ?? child.signalCode}.`);
    if (await ready().catch(() => false)) return;
    await pause(250);
  }
  throw new Error('Den lokala MongoDB-replikan blev inte redo.');
}

const temp = await realpath(tmpdir());
const dbPath = await mkdtemp(join(temp, 'storageviewr-2b-'));
const logPath = join(dbPath, 'mongo.log');
let mongo;
let mongoClosed;
try {
  const port = await localPort();
  mongo = spawn(process.env.MONGOD_BIN || 'mongod', [
    '--bind_ip', local, '--port', String(port), '--dbpath', dbPath, '--logpath', logPath, '--replSet', replicaSet,
  ], { cwd: root, env: childEnv, stdio: 'ignore', windowsHide: true });
  mongoClosed = once(mongo, 'close').catch(() => undefined);
  try {
    await once(mongo, 'spawn');
  } catch {
    throw new Error('Kunde inte starta mongod. Ange en körbar MongoDB Community-binär med MONGOD_BIN eller lägg mongod på PATH.');
  }

  const uri = `mongodb://${local}:${port}/?directConnection=true`;
  const control = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 1000 });
  try {
    const admin = control.db('admin');
    await waitForMongo(mongo, async () => {
      await control.connect();
      const { pid } = await admin.command({ serverStatus: 1 });
      return Number(pid) === mongo.pid;
    });
    await admin.command({ replSetInitiate: { _id: replicaSet, members: [{ _id: 0, host: `localhost:${port}` }] } });
    await waitForMongo(mongo, async () => {
      const hello = await admin.command({ hello: 1 });
      return hello.setName === replicaSet && hello.isWritablePrimary === true;
    });
    const { version } = await admin.command({ buildInfo: 1 });
    console.log(`MongoDB ${version}, lokal skrivbar primärnod.`);
  } finally {
    await control.close();
  }

  const test = spawn(process.execPath, ['--conditions=react-server', '--test', '--test-timeout=20000', 'tests/integration/database.test.ts'], {
    cwd: root,
    env: { ...childEnv, MONGODB_URI: `${uri}&replicaSet=${replicaSet}`, MONGODB_DB: 'storageviewr_2b_membership' },
    stdio: 'inherit',
    windowsHide: true,
  });
  const [code] = await once(test, 'close');
  process.exitCode = code ?? 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Databastesterna kunde inte starta.');
  const log = await readFile(logPath, 'utf8').catch(() => '');
  if (log) console.error(log.trimEnd().split('\n').slice(-5).join('\n'));
  process.exitCode = 1;
} finally {
  if (mongo?.pid && mongo.exitCode === null && mongo.signalCode === null) mongo.kill();
  await mongoClosed;
  const resolvedDbPath = await realpath(dbPath);
  if (resolvedDbPath !== dbPath || dirname(resolvedDbPath) !== temp || !basename(resolvedDbPath).startsWith('storageviewr-2b-')) {
    throw new Error('Oväntad sökväg för temporär testdatabas.');
  }
  await rm(resolvedDbPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
