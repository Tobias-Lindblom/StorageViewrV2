import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';
import mongoose, { Types } from 'mongoose';
import { closeDatabase, connectDatabase } from '../../src/infrastructure/database/connection.ts';
import { getSessionGrantModel } from '../../src/modules/identity/session-grant.ts';
import { revokeAllSessions } from '../../src/modules/identity/sessions.ts';
import { getUserModel } from '../../src/modules/identity/user.ts';
import { AuthClient, authAppName, startApp, startHttpsApp } from './auth-http.ts';

const runFile = promisify(execFile);
const indexScript = fileURLToPath(new URL('../../scripts/db-indexes.ts', import.meta.url));
const { MONGODB_URI: uri, MONGODB_DB: database, STORAGEVIEWR_AUTH_TEST_PROJECT: project,
  STORAGEVIEWR_AUTH_TEST_KEY: keyPath, NODE_EXTRA_CA_CERTS: certPath } = process.env;
if (database !== 'storageviewr_2b_auth' || !project || !keyPath || !certPath ||
    !uri || !/^mongodb:\/\/127\.0\.0\.1:\d+\/\?directConnection=true&replicaSet=storageviewr_2b$/u.test(uri)) {
  throw new Error('Starta sessionstesterna via npm run test:auth.');
}

const secret = randomBytes(32).toString('base64url');
const config = { project, uri, database, secret };
const mongo = new mongoose.mongo.MongoClient(uri);
const db = mongo.db(database);
const users = db.collection<{ _id: Types.ObjectId; active: unknown; sessionVersion?: unknown }>('users');
const memberships = db.collection('memberships');
const organizations = db.collection('organizations');
const grants = db.collection('session_grants');
const latches = db.collection<{ _id: Types.ObjectId; state: string }>('auth_test_latches');
const privateLogValues = new Set([secret]);
let app: Awaited<ReturnType<typeof startApp>>;

before(async () => {
  await mongo.connect();
  await runFile(process.execPath, ['--conditions=react-server', indexScript, '--database', database], { windowsHide: true });
  app = await startApp(config);
});

after(async () => {
  try {
    if (app) {
      await app.stop();
      const log = app.logs();
      assert.ok(!Array.from(privateLogValues).some((value) => log.includes(value)), 'Appserverns logg innehåller privata uppgifter.');
      assert.ok(!/sessionDigest|sessionVersion|passwordDigest|next-auth\.session-token=/u.test(log), 'Appserverns logg innehåller interna uppgifter.');
    }
  } finally {
    await closeDatabase();
    await mongo.close();
  }
});

async function createActor(active = true, legacy = false) {
  const userId = new Types.ObjectId();
  const credentials = { login: randomBytes(16).toString('hex'), password: randomBytes(24).toString('base64url') };
  privateLogValues.add(credentials.login);
  privateLogValues.add(credentials.password);
  const passwordDigest = createHash('sha256').update(credentials.password).digest('hex');
  await users.insertOne({ _id: userId, active, ...(!legacy && { sessionVersion: 0 }) });
  await db.collection('auth_test_accounts').insertOne({ userId, login: credentials.login, passwordDigest });
  return { userId, credentials };
}

async function fixture(options: { legacy?: boolean } = {}) {
  const actor = await createActor(true, options.legacy);
  const a = new Types.ObjectId();
  const b = new Types.ObjectId();
  const c = new Types.ObjectId();
  const userId = actor.userId;
  await organizations.insertMany([a, b, c].map((_id, index) => ({ _id, name: `Företag ${index + 1}`, active: true })));
  await memberships.insertMany([
    { userId, organizationId: a, role: 'admin', active: true },
    { userId, organizationId: b, role: 'staff', active: true },
  ]);
  return { ...actor, a, b, c };
}

async function assertResponse(response: Response, status: number, body: Record<string, unknown>) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const result = await response.json();
  assert.ok(result && typeof result === 'object' && !Array.isArray(result), 'Svarskroppen ska vara ett objekt.');
  assert.ok(Object.keys(result).length === Object.keys(body).length &&
    Object.entries(body).every(([key, value]) => result[key] === value), 'Svarskroppen innehåller oväntade uppgifter.');
}

async function assertCompany(client: AuthClient, organization: Types.ObjectId, role: 'admin' | 'staff', action = 'member:read') {
  const organizationId = organization.toHexString();
  await assertResponse(await client.company(organizationId, action), 200, { organizationId, role });
}

async function assertDenied(client: AuthClient, organization: Types.ObjectId, status: 401 | 403, action = 'member:read') {
  await assertResponse(await client.company(organization.toHexString(), action), status, {
    error: status === 401 ? 'UNAUTHENTICATED' : 'FORBIDDEN',
  });
}

async function signIn(actor: Awaited<ReturnType<typeof createActor>>, origin = app.origin) {
  const client = new AuthClient(origin);
  const response = await client.login(actor.credentials);
  assert.equal(response.status, 200);
  assert.equal(client.hasSession, true);
  for (const [name, value] of client.cookies) {
    if (name.includes('next-auth.session-token')) privateLogValues.add(value);
  }
  return { client, response };
}

async function getGrant(userId: Types.ObjectId) {
  const grant = await grants.findOne({ userId });
  assert.ok(grant, 'Inloggningen saknar registerpost.');
  if (typeof grant.sessionDigest === 'string') privateLogValues.add(grant.sessionDigest);
  return grant;
}

async function withMongoFailure<T>(command: 'find' | 'insert' | 'update', check: () => Promise<T>): Promise<T> {
  const admin = mongo.db('admin');
  await admin.command({ configureFailPoint: 'failCommand', mode: { times: 1 },
    data: { appName: authAppName, failCommands: [command], errorCode: 2 } });
  try {
    return await check();
  } finally {
    await admin.command({ configureFailPoint: 'failCommand', mode: 'off' });
  }
}

function assertSessionCookie(response: Response, secure: boolean) {
  const cookie = response.headers.getSetCookie().find((value) => /^(?:__Secure-)?next-auth\.session-token=/u.test(value));
  assert.ok(cookie, 'Auth.js-svarets sessionscookie saknas.');
  assert.ok(/;\s*HttpOnly(?:;|$)/iu.test(cookie));
  assert.ok(/;\s*SameSite=Lax(?:;|$)/iu.test(cookie));
  assert.ok(/;\s*Path=\/(?:;|$)/iu.test(cookie));
  assert.equal(/;\s*Domain=/iu.test(cookie), false);
  assert.equal(/;\s*Secure(?:;|$)/iu.test(cookie), secure);
  assert.equal(cookie.startsWith('__Secure-'), secure);
}

test('provtur via HTTP: två klienter delar aktuell företagsroll, enskild utloggning och återkallelse av alla', async (t) => {
  const actor = await fixture();
  const other = await createActor();
  await memberships.insertOne({ userId: other.userId, organizationId: actor.a, role: 'staff', active: true });
  const { client: first } = await signIn(actor);
  const { client: second } = await signIn(actor);
  const { client: otherClient } = await signIn(other);
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 2);
  for (const client of [first, second]) {
    await assertCompany(client, actor.a, 'admin', 'admin:read');
    await assertCompany(client, actor.b, 'staff');
    await assertDenied(client, actor.b, 403, 'admin:read');
    await assertDenied(client, actor.c, 403);
  }
  t.diagnostic('A gav 200 för administration, B gav 200 för medlemsläsning och 403 för administration, C gav 403 för båda klienterna.');

  await memberships.updateOne({ userId: actor.userId, organizationId: actor.a }, { $set: { role: 'staff' } });
  for (const client of [first, second]) {
    await assertDenied(client, actor.a, 403, 'admin:read');
    await assertCompany(client, actor.a, 'staff');
    await assertCompany(client, actor.b, 'staff');
  }
  t.diagnostic('Rolländringen gav 403 för administration vid nästa anrop för båda klienterna. B gav fortsatt 200.');

  const firstCopy = new AuthClient(app.origin, first.cookies);
  assert.equal((await first.logout()).status, 200);
  assert.equal(first.hasSession, false);
  await assertDenied(firstCopy, actor.a, 401);
  await assertCompany(second, actor.a, 'staff');
  t.diagnostic('Utloggning rensade förstaklientens cookie. Kopian gav 401 och den andra klienten gav 200.');

  assert.equal(await revokeAllSessions(actor.userId.toHexString()), true);
  await assertDenied(second, actor.a, 401);
  await assertDenied(second, actor.b, 401);
  await assertCompany(otherClient, actor.a, 'staff');
  const { client: fresh } = await signIn(actor);
  await assertCompany(fresh, actor.a, 'staff');
  await assertCompany(fresh, actor.b, 'staff');
  await assertDenied(fresh, actor.c, 403);
  t.diagnostic('Generationsbyte gav 401 för den andra klienten. Ny inloggning och den andra användaren gav 200 med aktuella roller.');
});

test('inloggning använder CSRF, verifierade uppgifter och en avgränsad cookie på lokal HTTP', async () => {
  const actor = await fixture();
  const anonymous = new AuthClient(app.origin);
  await assertResponse(await anonymous.company('fel'), 401, { error: 'UNAUTHENTICATED' });
  const withoutCsrf = await anonymous.login(actor.credentials, false);
  const { url } = await withoutCsrf.json();
  assert.ok(typeof url === 'string' && new URL(url).searchParams.get('csrf') === 'true');
  assert.equal(anonymous.hasSession, false);

  const wrong = new AuthClient(app.origin);
  assert.equal((await wrong.login({ ...actor.credentials, password: 'felaktig-testuppgift' })).status, 401);
  assert.equal(wrong.hasSession, false);
  const inactive = await createActor(false);
  assert.equal((await wrong.login(inactive.credentials)).status, 401);
  assert.equal(wrong.hasSession, false);
  assert.equal(await grants.countDocuments({ userId: { $in: [actor.userId, inactive.userId] } }), 0);

  const { client, response } = await signIn(actor);
  assertSessionCookie(response, false);
  await assertCompany(client, actor.a, 'admin');
  const grant = await getGrant(actor.userId);
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 1);
  assert.ok(/^[a-f0-9]{64}$/u.test(grant.sessionDigest));
  assert.ok(isDeepStrictEqual(Object.keys(grant).sort(),
    ['__v', '_id', 'createdAt', 'expiresAt', 'revokedAt', 'sessionDigest', 'sessionVersion', 'userId'].sort()),
  'Registerposten har oväntade fält.');
  assert.equal(grant.sessionVersion, 0);
  assert.equal(grant.revokedAt, null);
  assert.equal(grant.expiresAt.getTime() - grant.createdAt.getTime(), 900000);
});

test('utgången Auth.js-token, borttagen post och utgången post nekas var för sig', async () => {
  const actor = await fixture();
  const expiredApp = await startApp(config, { expiredJwt: true });
  try {
    const { client } = await signIn(actor, expiredApp.origin);
    await assertDenied(client, actor.a, 401);
    const grant = await getGrant(actor.userId);
    assert.ok(grant.expiresAt.getTime() > Date.now());
    await grants.deleteOne({ _id: grant._id });
  } finally {
    await expiredApp.stop();
  }

  const { client: missing } = await signIn(actor);
  await assertCompany(missing, actor.a, 'admin');
  await grants.deleteOne({ userId: actor.userId });
  await assertDenied(missing, actor.a, 401);

  const { client: deadline } = await signIn(actor);
  await assertCompany(deadline, actor.a, 'admin');
  const grant = await getGrant(actor.userId);
  const past = new Date(Date.now() - 60000);
  await grants.updateOne({ _id: grant._id }, { $set: { createdAt: new Date(past.getTime() - 900000), expiresAt: past } });
  await assertDenied(deadline, actor.a, 401);
  assert.equal(await grants.countDocuments({ _id: grant._id, expiresAt: past }), 1);
});

test('sessionsläsning och klientuppdatering bevarar identitet, antal poster och absolut sluttid', async () => {
  const actor = await fixture();
  const other = await createActor();
  const { client } = await signIn(actor);
  const grant = await getGrant(actor.userId);
  const expires = grant.expiresAt.toISOString();
  for (let count = 0; count < 2; count++) {
    await assertResponse(await client.send('/api/auth/session'), 200, { expires });
  }
  await assertResponse(await client.updateSession({ user: { id: other.userId.toHexString(), role: 'admin' },
    sub: other.userId.toHexString(), sessionId: 'ändring-från-klienten', sessionVersion: 17, role: 'admin' }), 200, { expires });
  await assertCompany(client, actor.a, 'admin');
  await assertDenied(client, actor.b, 403, 'admin:read');
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 1);
  assert.equal(await grants.countDocuments({ userId: other.userId }), 0);
  const current = await getGrant(actor.userId);
  assert.ok(current._id.equals(grant._id) && current.expiresAt.toISOString() === expires);

  const copy = new AuthClient(app.origin, client.cookies);
  assert.equal((await client.logout(false)).status, 200);
  assert.equal(client.hasSession, true);
  await assertCompany(client, actor.a, 'admin');
  assert.equal((await client.logout()).status, 200);
  assert.equal(client.hasSession, false);
  const revoked = await getGrant(actor.userId);
  assert.ok(revoked.revokedAt instanceof Date);
  const duplicateLogout = new AuthClient(app.origin, copy.cookies);
  assert.equal((await duplicateLogout.logout()).status, 200);
  assert.equal(duplicateLogout.hasSession, false);
  assert.ok((await getGrant(actor.userId)).revokedAt.getTime() === revoked.revokedAt.getTime());
  await assertResponse(await copy.updateSession({ role: 'admin' }), 200, {});
  await assertDenied(copy, actor.a, 401);
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 1);
});

test('företagsval gäller per HTTP-anrop och begärd roll, identitet och arbetsläge ger ingen behörighet', async () => {
  const actor = await fixture();
  const other = await createActor();
  await memberships.insertOne({ userId: other.userId, organizationId: actor.a, role: 'staff', active: true });
  const { client } = await signIn(actor);
  const { client: staff } = await signIn(other);
  await Promise.all([assertCompany(client, actor.a, 'admin', 'admin:read'), assertCompany(client, actor.b, 'staff')]);
  await assertCompany(staff, actor.a, 'staff');
  await assertResponse(await staff.company(actor.a.toHexString(), 'admin:read', {
    role: 'admin', mode: 'admin', userId: actor.userId.toHexString(),
  }), 403, { error: 'FORBIDDEN' });
  await assertResponse(await client.company(actor.a.toHexString(), 'okänd'), 403, { error: 'FORBIDDEN' });
  await assertResponse(await client.company('fel'), 400, { error: 'INVALID_ORGANIZATION' });
  await memberships.deleteOne({ userId: actor.userId, organizationId: actor.a });
  await assertDenied(client, actor.a, 403);
  await assertCompany(client, actor.b, 'staff');
});

test('inaktivt eller borttaget konto och inaktivt företag nekas med befintlig cookie', async () => {
  const actor = await fixture();
  const { client } = await signIn(actor);
  await organizations.updateOne({ _id: actor.a }, { $set: { active: false } });
  await assertDenied(client, actor.a, 403);
  assert.equal(await memberships.countDocuments({ userId: actor.userId, organizationId: actor.a, active: true }), 1);
  await assertCompany(client, actor.b, 'staff');
  await users.updateOne({ _id: actor.userId }, { $set: { active: false } });
  await assertDenied(client, actor.b, 401);
  await users.deleteOne({ _id: actor.userId });
  await assertDenied(client, actor.b, 401);
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 1);
});

test('paus efter verifiering kan inte ge den pågående inloggningen en ny generation', async () => {
  const actor = await fixture({ legacy: true });
  assert.ok(!Object.hasOwn((await users.findOne({ _id: actor.userId }))!, 'sessionVersion'));
  await latches.insertOne({ _id: actor.userId, state: 'armed' });
  const delayed = new AuthClient(app.origin);
  const login = delayed.login(actor.credentials);
  void login.catch(() => undefined);
  try {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline && !await latches.findOne({ _id: actor.userId, state: 'verified' })) await pause(25);
    assert.ok(await latches.findOne({ _id: actor.userId, state: 'verified' }), 'Identiteten verifierades inte före återkallelsen.');
    assert.equal(await revokeAllSessions(actor.userId.toHexString()), true);
    assert.equal((await users.findOne({ _id: actor.userId }))?.sessionVersion, 1);
  } finally {
    await latches.updateOne({ _id: actor.userId }, { $set: { state: 'released' } });
  }
  assert.equal((await login).status, 200);
  assert.equal((await getGrant(actor.userId)).sessionVersion, 0);
  await assertDenied(delayed, actor.a, 401);
  const { client } = await signIn(actor);
  assert.equal(await grants.countDocuments({ userId: actor.userId, sessionVersion: 1 }), 1);
  await assertCompany(client, actor.a, 'admin');
});

test('samma hemlighet och replika bevarar giltig och återkallad session efter appomstart', async () => {
  const actor = await fixture();
  let server = await startApp(config);
  try {
    const { client: active } = await signIn(actor, server.origin);
    const { client: ending } = await signIn(actor, server.origin);
    const revoked = new AuthClient(server.origin, ending.cookies);
    assert.equal((await ending.logout()).status, 200);
    const { port } = server;
    await server.stop();
    server = await startApp(config, { port });
    await assertCompany(active, actor.a, 'admin');
    await assertDenied(revoked, actor.a, 401);
  } finally {
    await server.stop();
  }
});

test('injicerat databasfel vid läsning, utfärdande och utloggning ger kontrollerade svar och tillåter omförsök', async () => {
  const actor = await fixture();
  const { client } = await signIn(actor);
  await withMongoFailure('find', async () => {
    await assertResponse(await client.company(actor.a.toHexString()), 503, { error: 'SESSION_UNAVAILABLE' });
  });
  await assertCompany(client, actor.a, 'admin');

  const failed = new AuthClient(app.origin);
  await withMongoFailure('insert', async () => {
    await assertResponse(await failed.login(actor.credentials), 503, { error: 'SESSION_UNAVAILABLE' });
  });
  assert.equal(failed.hasSession, false);
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 1);
  await assertDenied(failed, actor.a, 401);
  const preserved = new AuthClient(app.origin, client.cookies);
  await withMongoFailure('update', async () => {
    const response = await client.logout();
    assert.equal(response.headers.getSetCookie().length, 0);
    await assertResponse(response, 503, { error: 'SESSION_UNAVAILABLE' });
  });
  assert.equal(client.hasSession, true);
  await assertCompany(preserved, actor.a, 'admin');
  assert.equal((await client.logout()).status, 200);
  assert.equal(client.hasSession, false);
  await assertDenied(preserved, actor.a, 401);
  const { client: fresh } = await signIn(actor);
  await assertCompany(fresh, actor.a, 'admin');
});

for (const method of ['GET', 'POST'] as const) {
  test(`${method} /api/auth/session ska tåla ett tillfälligt läsfel i MongoDB`, async (t) => {
    const actor = await fixture();
    const otherActor = await fixture();
    const { client } = await signIn(actor);
    const { client: other } = await signIn(otherActor);
    const original = new AuthClient(app.origin, client.cookies);
    const grant = await getGrant(actor.userId);
    const otherGrant = await getGrant(otherActor.userId);
    const requestSession = (target: AuthClient) => method === 'POST'
      ? target.updateSession({})
      : target.send('/api/auth/session');

    const failed = await withMongoFailure('find', async () => {
      const response = await requestSession(client);
      await assertResponse(await requestSession(other), 200, { expires: otherGrant.expiresAt.toISOString() });
      return response;
    });
    const body = await failed.json();
    const retry = await client.company(actor.a.toHexString());
    const preserved = await original.company(actor.a.toHexString());
    const saved = await getGrant(actor.userId);
    t.diagnostic(`Svar ${failed.status}, cookieförändringar ${failed.headers.getSetCookie().length}, ` +
      `tomt svar ${Object.keys(body).length === 0}, samma klient ${retry.status}, ` +
      `bevarad cookie ${preserved.status}, aktiv registerpost ${saved.revokedAt === null}.`);

    assert.equal(failed.status, 503);
    assert.equal(failed.headers.get('cache-control'), 'private, no-store');
    assert.ok(isDeepStrictEqual(body, { error: 'SESSION_UNAVAILABLE' }), 'Svaret ska enbart innehålla felkoden.');
    assert.equal(failed.headers.getSetCookie().length, 0);
    assert.equal(client.hasSession, true);
    assert.equal(retry.status, 200);
    assert.equal(preserved.status, 200);
    assert.equal(saved.revokedAt, null);
    assert.equal(saved.expiresAt.getTime(), grant.expiresAt.getTime());
    assert.equal(await grants.countDocuments({ userId: actor.userId }), 1);
    await assertResponse(await requestSession(client), 200, { expires: grant.expiresAt.toISOString() });
  });
}

test('riktig demoadministratörscookie ger ensam ingen åtkomst och ändrar inte rollen med båda cookies', async () => {
  const actor = await fixture();
  const demo = new AuthClient(app.origin);
  const demoResponse = await demo.send('/demo/session', { method: 'POST', body: new URLSearchParams({ role: 'admin' }) });
  assert.equal(demoResponse.status, 303);
  assert.equal(demo.cookies.has('storageviewr-demo'), true);
  await assertDenied(demo, actor.b, 401, 'admin:read');
  assert.equal((await demo.login(actor.credentials)).status, 200);
  assert.equal(demo.cookies.has('storageviewr-demo') && demo.hasSession, true);
  await assertCompany(demo, actor.b, 'staff');
  await assertDenied(demo, actor.b, 403, 'admin:read');
});

test('sessionsindex är repeterbara och unik digest, obligatoriska fält och generation valideras', async () => {
  const actor = await fixture();
  await signIn(actor);
  const grant = await getGrant(actor.userId);
  await grants.createIndex({ createdAt: 1 }, { name: 'fixture_created_at' });
  const indexes = await grants.indexes();
  const digest = indexes.find(({ name }) => name === 'unique_session_digest');
  const user = indexes.find(({ name }) => name === 'session_grants_by_user');
  const expiry = indexes.find(({ name }) => name === 'session_grants_expiry');
  assert.deepEqual(digest?.key, { sessionDigest: 1 });
  assert.equal(digest?.unique, true);
  assert.deepEqual(user?.key, { userId: 1 });
  assert.deepEqual(expiry?.key, { expiresAt: 1 });
  assert.equal(expiry?.expireAfterSeconds, 0);
  const duplicate = { ...grant, _id: new Types.ObjectId() };
  await assert.rejects(grants.insertOne(duplicate), { code: 11000 });
  for (let count = 0; count < 2; count++) {
    await runFile(process.execPath, ['--conditions=react-server', indexScript, '--database', database!], { windowsHide: true });
  }
  assert.deepEqual(await grants.indexes(), indexes);
  assert.ok(isDeepStrictEqual(await getGrant(actor.userId), grant), 'Indexsteget ändrade en befintlig registerpost.');

  const connection = await connectDatabase();
  const SessionGrant = getSessionGrantModel(connection);
  await assert.rejects(new SessionGrant({ userId: actor.userId }).validate(), { name: 'ValidationError' });
  await assert.rejects(new SessionGrant({ ...grant, sessionVersion: -1 }).validate(), { name: 'ValidationError' });
  await assert.rejects(getUserModel(connection).create({ active: true, sessionVersion: Number.MAX_SAFE_INTEGER + 1 }), { name: 'ValidationError' });
});

test('befintlig 2B-användare får generation noll och felaktiga lagrade värden nekas', async () => {
  const actor = await fixture({ legacy: true });
  const { client } = await signIn(actor);
  await assertCompany(client, actor.a, 'admin');
  const grant = await getGrant(actor.userId);
  assert.equal(grant.sessionVersion, 0);
  assert.ok(!Object.hasOwn((await users.findOne({ _id: actor.userId }))!, 'sessionVersion'));
  for (const invalid of [-1, 0.1, null, [0], '0', Number.MAX_SAFE_INTEGER + 1]) {
    await users.updateOne({ _id: actor.userId }, { $set: { sessionVersion: invalid } });
    await assertDenied(client, actor.a, 401);
    assert.equal(await revokeAllSessions(actor.userId.toHexString()), false);
  }
  await users.updateOne({ _id: actor.userId }, { $set: { sessionVersion: 0 } });
  await assertCompany(client, actor.a, 'admin');
  await grants.updateOne({ _id: grant._id }, { $set: { sessionVersion: 1 } });
  await assertDenied(client, actor.a, 401);
  await grants.updateOne({ _id: grant._id }, { $set: { sessionVersion: 0 }, $unset: { revokedAt: '' } });
  await assertDenied(client, actor.a, 401);
  await grants.updateOne({ _id: grant._id }, { $set: { revokedAt: null, userId: [actor.userId] } });
  await assertDenied(client, actor.a, 401);
});

test('loopback över TLS utfärdar Secure-cookie och servern verifierar den vid skyddat HTTP-anrop', async () => {
  const actor = await fixture();
  const tlsApp = await startHttpsApp(config, keyPath, certPath);
  try {
    const { client, response } = await signIn(actor, tlsApp.origin);
    assertSessionCookie(response, true);
    await assertCompany(client, actor.a, 'admin', 'admin:read');
  } finally {
    await tlsApp.stop();
  }
});
