import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { replicaName } from './lib/database.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const local = '127.0.0.1';
const children = [];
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

async function start(file, args, env = childEnv, stdio = 'inherit') {
  const child = spawn(file, args, { cwd: root, env, stdio, windowsHide: true });
  const done = new Promise((resolve) => child.once('close', resolve));
  await once(child, 'spawn');
  const service = { child, done };
  children.push(service);
  return service;
}

async function waitFor(service, description, ready) {
  const deadline = Date.now() + 25000;
  let lastError;
  while (Date.now() < deadline) {
    if (service.child.exitCode !== null) throw new Error(`${description} avslutades med kod ${service.child.exitCode}.`);
    try { if (await ready()) return; } catch (error) { lastError = error; }
    await pause(250);
  }
  throw new Error(`${description} blev inte redo.`, { cause: lastError });
}

await access(join(root, '.next', 'BUILD_ID')).catch(() => {
  throw new Error('Bygg prövningen med npm run build före npm test.');
});

const temp = await realpath(tmpdir());
const dbPath = await mkdtemp(join(temp, 'storageviewr-2a-'));
const logFile = join(dbPath, 'mongo.log');

try {
  const databasePort = await localPort();
  const mongo = await start(process.env.MONGOD_BIN || 'mongod', [
    '--bind_ip', local, '--port', String(databasePort), '--dbpath', dbPath, '--logpath', logFile,
    '--replSet', replicaName, '--setParameter', 'ttlMonitorEnabled=false',
  ], childEnv, 'ignore');
  const control = new mongoose.mongo.MongoClient(`mongodb://${local}:${databasePort}/?directConnection=true`, {
    serverSelectionTimeoutMS: 1000,
  });

  try {
    const admin = control.db('admin');
    await waitFor(mongo, 'MongoDB', async () => {
      await control.connect();
      const status = await admin.command({ serverStatus: 1 });
      return Number(status.pid) === mongo.child.pid;
    });
    await admin.command({ replSetInitiate: { _id: replicaName, members: [{ _id: 0, host: `localhost:${databasePort}` }] } });
    await waitFor(mongo, 'MongoDB:s primärnod', async () => {
      const hello = await admin.command({ hello: 1 });
      return hello.setName === replicaName && hello.isWritablePrimary;
    });
    const { version } = await admin.command({ buildInfo: 1 });
    console.log(`MongoDB ${version}, lokal replika med en primärnod.`);
  } finally {
    await control.close();
  }

  const httpPort = await localPort();
  const env = {
    ...childEnv,
    NEXT_TELEMETRY_DISABLED: '1',
    NEXTAUTH_URL: `http://${local}:${httpPort}`,
    NEXTAUTH_SECRET: randomBytes(32).toString('base64url'),
    STORAGEVIEWR_SPIKE_PASSWORD: randomBytes(24).toString('base64url'),
    STORAGEVIEWR_SPIKE_DB_PORT: String(databasePort),
  };
  const app = await start(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'start', '--hostname', local, '--port', String(httpPort)], env);
  await waitFor(app, 'Next.js', async () => (await fetch(`${env.NEXTAUTH_URL}/api/auth/csrf`, { signal: AbortSignal.timeout(1000) })).ok);
  const test = await start(process.execPath, ['--test', '--test-timeout=25000', 'test/spike.test.mjs'], env);
  process.exitCode = (await test.done) ?? 1;
} catch (error) {
  const log = await readFile(logFile, 'utf8').catch(() => '');
  if (log) console.error(log.trimEnd().split('\n').slice(-5).join('\n'));
  throw error;
} finally {
  for (const { child, done } of children.reverse()) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await done;
  }
  const resolvedDbPath = await realpath(dbPath);
  if (resolvedDbPath !== dbPath || dirname(resolvedDbPath) !== temp || !basename(resolvedDbPath).startsWith('storageviewr-2a-')) {
    throw new Error('Oväntad sökväg för temporär databas.');
  }
  await rm(resolvedDbPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
