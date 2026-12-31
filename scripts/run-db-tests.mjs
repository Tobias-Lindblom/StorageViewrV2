import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import mongoose from 'mongoose';

const root = fileURLToPath(new URL('../', import.meta.url));
const local = '127.0.0.1';
const replicaSet = 'storageviewr_2b';
const auth = process.argv[2] === 'auth';
const runFile = promisify(execFile);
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

async function removeOwnedDirectory(path, parent, prefix) {
  const resolvedPath = await realpath(path);
  if (resolvedPath !== path || dirname(resolvedPath) !== parent || !basename(resolvedPath).startsWith(prefix)) {
    throw new Error('Oväntad sökväg för temporär testkatalog.');
  }
  await rm(resolvedPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

async function generateCertificate(directory) {
  const cert = join(directory, 'loopback.crt');
  const key = join(directory, 'loopback.key');
  const args = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', key, '-out', cert];
  try {
    await runFile('openssl', args, { env: childEnv, windowsHide: true });
  } catch (error) {
    if (error.code !== 'ENOENT' || process.platform !== 'win32') throw new Error('Kunde inte skapa TLS-certifikatet. Kontrollera OpenSSL.');
    try {
      const { stdout } = await runFile('where.exe', ['git.exe'], { env: childEnv, windowsHide: true });
      const [git] = stdout.trim().split(/\r?\n/u);
      await runFile(join(dirname(dirname(git)), 'usr', 'bin', 'openssl.exe'), args, { env: childEnv, windowsHide: true });
    } catch {
      throw new Error('OpenSSL saknas. Lägg OpenSSL på PATH eller använd Git för Windows med OpenSSL.');
    }
  }
  return { cert, key };
}

async function buildAuthApp(project, env) {
  const next = join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
  const build = spawn(process.execPath, [next, 'build', project], { cwd: root, env, stdio: 'inherit', windowsHide: true });
  const [code] = await once(build, 'close');
  if (code !== 0) throw new Error('Den isolerade Auth.js-testappen kunde inte byggas.');
}

const temp = await realpath(tmpdir());
const fixtures = auth ? await realpath(join(root, 'tests', 'fixtures')) : undefined;
const dbPrefix = auth ? 'storageviewr-auth-' : 'storageviewr-2b-';
const dbPath = await mkdtemp(join(temp, dbPrefix));
const logPath = join(dbPath, 'mongo.log');
let mongo;
let mongoClosed;
let authProject;
try {
  const port = await localPort();
  const mongoArgs = [
    '--bind_ip', local, '--port', String(port), '--dbpath', dbPath, '--logpath', logPath, '--replSet', replicaSet,
  ];
  if (auth) mongoArgs.push('--setParameter', 'ttlMonitorEnabled=false', '--setParameter', 'enableTestCommands=1');
  mongo = spawn(process.env.MONGOD_BIN || 'mongod', mongoArgs, { cwd: root, env: childEnv, stdio: 'ignore', windowsHide: true });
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

  const env = { ...childEnv, MONGODB_URI: `${uri}&replicaSet=${replicaSet}`, MONGODB_DB: auth ? 'storageviewr_2b_auth' : 'storageviewr_2b_membership' };
  if (fixtures) {
    authProject = await mkdtemp(join(fixtures, '.auth-run-'));
    await cp(join(fixtures, 'auth-app'), authProject, { recursive: true });
    const { cert, key } = await generateCertificate(dbPath);
    env.STORAGEVIEWR_AUTH_TEST_PROJECT = authProject;
    env.STORAGEVIEWR_AUTH_TEST_KEY = key;
    env.NODE_EXTRA_CA_CERTS = cert;
    env.NEXT_TELEMETRY_DISABLED = '1';
    await buildAuthApp(authProject, { ...childEnv, NEXT_TELEMETRY_DISABLED: '1' });
  }

  const args = ['--conditions=react-server', '--test', '--test-timeout=20000'];
  if (auth) args.push('--test-isolation=none', '--test-reporter=tap');
  args.push(auth ? 'tests/integration/auth.test.ts' : 'tests/integration/database.test.ts');
  const test = spawn(process.execPath, args, {
    cwd: root,
    env,
    stdio: auth ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    windowsHide: true,
  });
  let passedTests = 0;
  if (test.stdout) {
    createInterface({ input: test.stdout }).on('line', (line) => {
      const count = /^# pass (\d+)$/u.exec(line);
      if (count) passedTests = Number(count[1]);
      console.log(line);
    });
  }
  const [code] = await once(test, 'close');
  if (auth && code === 0 && passedTests === 0) throw new Error('Inga sessionstester kördes med godkänt resultat.');
  process.exitCode = code ?? 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Databastesterna kunde inte starta.');
  const log = await readFile(logPath, 'utf8').catch(() => '');
  if (log) console.error(log.trimEnd().split('\n').slice(-5).join('\n'));
  process.exitCode = 1;
} finally {
  if (mongo?.pid && mongo.exitCode === null && mongo.signalCode === null) mongo.kill();
  await mongoClosed;
  try {
    await removeOwnedDirectory(dbPath, temp, dbPrefix);
  } finally {
    if (authProject && fixtures) await removeOwnedDirectory(authProject, fixtures, '.auth-run-');
  }
}
