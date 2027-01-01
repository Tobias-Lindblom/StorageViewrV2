import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';
import mongoose, { Types } from 'mongoose';
import { decode } from 'next-auth/jwt';
import { closeDatabase, connectDatabase } from '../../src/infrastructure/database/connection.ts';
import { verifyExistingCredentials } from '../../src/modules/identity/credentials.ts';
import { assignFirstSignIn, firstSignInProofLifetimeMs, firstSignInPurpose } from '../../src/modules/identity/first-sign-in.ts';
import type { FirstSignInProof } from '../../src/modules/identity/first-sign-in.ts';
import { hashLoginPassword, verifyLoginPassword } from '../../src/modules/identity/password.ts';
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
const users = db.collection<{ _id: Types.ObjectId; active: unknown; sessionVersion?: unknown; signIn?: unknown }>('users');
const memberships = db.collection('memberships');
const organizations = db.collection('organizations');
const grants = db.collection('session_grants');
const latches = db.collection<{ _id: Types.ObjectId; state: string }>('auth_test_latches');
const credentialLatches = db.collection('auth_test_credential_latches');
const firstSignInProofs = db.collection<FirstSignInProof>('first_sign_in_proofs');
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
      assertPrivateLogs(app.logs());
    }
  } finally {
    await closeDatabase();
    await mongo.close();
  }
});

function assertPrivateLogs(log: string) {
  assert.ok(!Array.from(privateLogValues).some((value) => log.includes(value)), 'Appserverns logg innehåller privata uppgifter.');
  assert.ok(!/sessionDigest|sessionVersion|passwordDigest|passwordHash|contextDigest|proofDigest|next-auth\.session-token=/u.test(log),
    'Appserverns logg innehåller interna uppgifter.');
}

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
  return { ...actor, ...await assignCompanies(actor.userId) };
}

async function assignCompanies(userId: Types.ObjectId) {
  const a = new Types.ObjectId();
  const b = new Types.ObjectId();
  const c = new Types.ObjectId();
  await organizations.insertMany([a, b, c].map((_id, index) => ({ _id, name: `Företag ${index + 1}`, active: true })));
  await memberships.insertMany([
    { userId, organizationId: a, role: 'admin', active: true },
    { userId, organizationId: b, role: 'staff', active: true },
  ]);
  return { a, b, c };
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

function fictitiousEmail() {
  const email = `lager.${randomBytes(8).toString('hex')}+prov@example.test`;
  privateLogValues.add(email);
  return email;
}

async function passwordFixture({ active = true, legacy = false } = {}) {
  const userId = new Types.ObjectId();
  const email = fictitiousEmail();
  const password = ` ${randomBytes(24).toString('base64url')} å `;
  const hash = await hashLoginPassword(password);
  privateLogValues.add(password);
  privateLogValues.add(password.trim());
  privateLogValues.add(hash);
  await getUserModel(await connectDatabase()).create({ _id: userId, active, sessionVersion: 4,
    signIn: { email, emailVerifiedAt: new Date(), passwordHash: hash } });
  if (legacy) await users.updateOne({ _id: userId }, { $unset: { sessionVersion: '' } });
  return { userId, hash, credentials: { email, password }, ...await assignCompanies(userId) };
}

async function assertPasswordLogin(response: Response, client: AuthClient) {
  await assertResponse(response, 200, { url: client.origin });
  assertSessionCookie(response, client.origin.startsWith('https:'));
  const sessionCookie = Array.from(client.cookies).find(([name]) => name.endsWith('next-auth.session-token'))?.[1];
  assert.ok(sessionCookie, 'Sessionscookien saknas i klienten.');
  privateLogValues.add(sessionCookie);
  const token = await decode({ token: sessionCookie, secret });
  assert.ok(typeof token?.sessionId === 'string', 'Sessionstoken saknar id.');
  privateLogValues.add(token.sessionId);
  return token;
}

async function assertCredentialsDenied(response: Response, client: AuthClient) {
  const url = new URL('/api/auth/error', client.origin);
  url.searchParams.set('error', 'CredentialsSignin');
  url.searchParams.set('provider', 'existing-account');
  await assertResponse(response, 401, { url: url.href });
  assert.equal(response.headers.getSetCookie().some((cookie) => /next-auth\.session-token=/u.test(cookie)), false);
  assert.equal(client.hasSession, false);
}

test('Credentials binder normaliserad adress och exakt lösenord till ett befintligt konto med aktuella företagsroller', async () => {
  const actor = await passwordFixture({ legacy: true });
  const client = new AuthClient(app.origin);
  const { email, password } = actor.credentials;
  const otherId = new Types.ObjectId().toHexString();
  const token = await assertPasswordLogin(await client.loginWithPassword({
    email: `\t ${email.toUpperCase()} \n`, password, id: otherId, userId: otherId,
    sessionVersion: 99, organizationId: actor.c.toHexString(), role: 'admin', workMode: 'admin',
  }), client);
  assert.equal(token.sub, actor.userId.toHexString());
  assert.equal(token.sessionVersion, 0);
  const grant = await getGrant(actor.userId);
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 1);
  assert.equal(grant.sessionVersion, 0);
  assert.equal(grant.expiresAt.getTime() - grant.createdAt.getTime(), 900000);
  assert.equal(Object.hasOwn((await users.findOne({ _id: actor.userId }))!, 'sessionVersion'), false);
  await assertResponse(await client.send('/api/auth/session'), 200, { expires: grant.expiresAt.toISOString() });
  await assertCompany(client, actor.a, 'admin', 'admin:read');
  await assertCompany(client, actor.b, 'staff');
  await assertDenied(client, actor.b, 403, 'admin:read');
  await assertDenied(client, actor.c, 403);
  await assertResponse(await client.company(actor.b.toHexString(), 'admin:read',
    { role: 'admin', workMode: 'admin', userId: otherId }), 403, { error: 'FORBIDDEN' });
  await memberships.updateOne({ userId: actor.userId, organizationId: actor.a }, { $set: { role: 'staff' } });
  await assertDenied(client, actor.a, 403, 'admin:read');
  await assertCompany(client, actor.a, 'staff');
  await memberships.updateOne({ userId: actor.userId, organizationId: actor.b }, { $set: { active: false } });
  await assertDenied(client, actor.b, 403);
});

test('Credentials avslår okända, felaktiga och skadade uppgifter likadant och ändrar inga lagrade tillstånd', async () => {
  const good = await passwordFixture();
  const inactive = await passwordFixture({ active: false });
  const legacy = await fixture({ legacy: true });
  const broken: Parameters<typeof users.updateOne>[1][] = [
    { $unset: { 'signIn.emailVerifiedAt': '' } },
    { $set: { 'signIn.emailVerifiedAt': 'overifierad' } },
    { $set: { 'signIn.emailVerifiedAt': new Date('2100-01-01') } },
    { $set: { 'signIn.passwordHash': 'ogiltigt-format' } },
    { $set: { 'signIn.passwordHash': good.hash.replace('m=19456', 'm=8192000') } },
    { $set: { sessionVersion: '4' } },
  ];
  const damaged = [];
  for (const update of broken) {
    const actor = await passwordFixture();
    await users.updateOne({ _id: actor.userId }, update);
    damaged.push(actor);
  }
  const ambiguous = await passwordFixture();
  await users.updateOne({ _id: ambiguous.userId }, { $set: { signIn: [
    { email: ambiguous.credentials.email, emailVerifiedAt: new Date(), passwordHash: ambiguous.hash },
  ] } });
  const oldLogin = fictitiousEmail();
  await db.collection('auth_test_accounts').updateOne({ userId: legacy.userId }, { $set: { login: oldLogin } });
  const legacyProof = new AuthClient(app.origin);
  assert.equal((await legacyProof.login({ ...legacy.credentials, login: oldLogin })).status, 200);
  const savedUsers = await users.find().sort({ _id: 1 }).toArray();
  const savedMemberships = await memberships.find().sort({ _id: 1 }).toArray();
  const savedGrants = await grants.find().sort({ _id: 1 }).toArray();
  const client = new AuthClient(app.origin);
  for (const credentials of [
    { ...good.credentials, password: good.credentials.password.trim() },
    { ...good.credentials, email: fictitiousEmail() },
    { ...good.credentials, email: good.credentials.email.replace('.', '') },
    { ...good.credentials, email: good.credentials.email.replace('+prov', '') },
    { email: oldLogin, password: legacy.credentials.password },
    { login: oldLogin, password: legacy.credentials.password },
    inactive.credentials, ambiguous.credentials, ...damaged.map(({ credentials }) => credentials),
  ]) {
    await assertCredentialsDenied(await client.loginWithPassword(credentials), client);
    await assertDenied(client, good.a, 401);
  }
  assert.ok(isDeepStrictEqual(await users.find().sort({ _id: 1 }).toArray(), savedUsers), 'Kontona ändrades av inloggningen.');
  assert.ok(isDeepStrictEqual(await memberships.find().sort({ _id: 1 }).toArray(), savedMemberships), 'Medlemskapen ändrades av inloggningen.');
  assert.ok(isDeepStrictEqual(await grants.find().sort({ _id: 1 }).toArray(), savedGrants), 'Sessionsregistret ändrades av inloggningen.');
});

test('Credentials kontrollerar typer och gränser före databasen och använder en ersättningshash vid oanvändbara konton', async () => {
  const active = await passwordFixture();
  const inactive = await passwordFixture({ active: false });
  const damaged = await passwordFixture();
  await users.updateOne({ _id: damaged.userId }, { $set: { sessionVersion: null } });
  const invalid = [
    ...['', 42, { $ne: null }, ['a@example.test'], 'å@example.test', 'a @example.test', 'a..b@example.test',
      'x'.repeat(65) + '@example.test', 'a@' + 'x'.repeat(64) + '.test',
      'a@' + ('x'.repeat(63) + '.').repeat(4) + 'test', ' '.repeat(321) + 'a@example.test']
      .map((email) => ({ ...active.credentials, email })),
    ...['', 42, { $ne: null }, ['password'], '\ud800', 'a'.repeat(513), 'å'.repeat(257)]
      .map((password) => ({ ...active.credentials, password })),
  ];
  const client = new AuthClient(app.origin);
  await withMongoFailure('find', async () => {
    for (const fields of invalid) await assertCredentialsDenied(await client.loginWithPassword(fields), client);
    await assertResponse(await client.loginWithPassword(active.credentials), 503, { error: 'SESSION_UNAVAILABLE' });
  });
  let calls = 0;
  for (const fields of invalid) {
    assert.equal(await verifyExistingCredentials(fields, async () => { calls++; return true; }), null);
  }
  assert.equal(calls, 0);
  const duplicateHash = await hashLoginPassword(active.credentials.password);
  assert.ok(duplicateHash.split('$')[4] !== active.hash.split('$')[4], 'Salt återanvändes för samma lösenord.');
  assert.equal(await verifyLoginPassword(duplicateHash, active.credentials.password), true);
  let dummyHash: string | undefined;
  for (const fields of [inactive.credentials, { ...active.credentials, email: fictitiousEmail() }, damaged.credentials]) {
    assert.equal(await verifyExistingCredentials(fields, async (hash, password) => {
      calls++;
      assert.ok(hash !== inactive.hash && hash !== damaged.hash && hash !== active.hash);
      assert.ok(password === fields.password);
      assert.ok(dummyHash === undefined || hash === dummyHash);
      dummyHash = hash;
      assert.equal(await verifyLoginPassword(hash, password), false);
      return true;
    }), null);
  }
  assert.equal(calls, 3);
  assert.equal(await verifyExistingCredentials(active.credentials, async (hash) => {
    calls++;
    assert.ok(hash === active.hash);
    return false;
  }), null);
  assert.equal(calls, 4);
});

async function duringPasswordLogin(
  actor: Awaited<ReturnType<typeof passwordFixture>>,
  checkpoint: 'before-password' | 'before-registration',
  change: () => Promise<void>,
) {
  const client = new AuthClient(app.origin);
  const filter = { email: actor.credentials.email, checkpoint };
  await credentialLatches.insertOne({ ...filter, state: 'armed' });
  const pending = client.loginWithPassword(actor.credentials);
  void pending.catch(() => undefined);
  try {
    const deadline = Date.now() + 7000;
    while (!await credentialLatches.findOne({ ...filter, state: 'paused' })) {
      if (Date.now() >= deadline) assert.fail('Den avsedda kontrollpunkten nåddes aldrig.');
      await pause(25);
    }
    assert.equal((await users.findOne({ _id: actor.userId }))?.sessionVersion, 4);
    assert.equal(await grants.countDocuments({ userId: actor.userId }), 0);
    await change();
    assert.equal((await users.findOne({ _id: actor.userId }))?.sessionVersion, 5);
  } finally {
    await credentialLatches.updateOne(filter, { $set: { state: 'released' } });
  }
  const token = await assertPasswordLogin(await pending, client);
  assert.equal(token.sessionVersion, 4);
  assert.equal((await getGrant(actor.userId)).sessionVersion, 4);
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 1);
  await assertDenied(client, actor.a, 401);
}

test('återkallelse efter läst kontounderlag men före lösenordskontroll stoppar den äldre generationen', async () => {
  const actor = await passwordFixture();
  await duringPasswordLogin(actor, 'before-password', async () => {
    assert.equal(await revokeAllSessions(actor.userId.toHexString()), true);
  });
  const fresh = new AuthClient(app.origin);
  const token = await assertPasswordLogin(await fresh.loginWithPassword(actor.credentials), fresh);
  assert.equal(token.sessionVersion, 5);
  assert.equal(await grants.countDocuments({ userId: actor.userId, sessionVersion: 5 }), 1);
  await assertCompany(fresh, actor.a, 'admin');
});

for (const [checkpoint, description] of [
  ['before-password', 'efter läst kontounderlag'],
  ['before-registration', 'efter godkänt lösenord men före registrering'],
] as const) {
  test(`atomiskt lösenordsbyte ${description} låter bara det nya lösenordet ge åtkomst`, async () => {
    const actor = await passwordFixture();
    const password = randomBytes(32).toString('base64url');
    const hash = await hashLoginPassword(password);
    privateLogValues.add(password);
    privateLogValues.add(hash);
    await duringPasswordLogin(actor, checkpoint, async () => {
      const result = await db.collection('users').updateOne({ _id: actor.userId, sessionVersion: 4 },
        { $set: { 'signIn.passwordHash': hash }, $inc: { sessionVersion: 1 } });
      assert.equal(result.modifiedCount, 1);
    });
    const fresh = new AuthClient(app.origin);
    await assertCredentialsDenied(await fresh.loginWithPassword(actor.credentials), fresh);
    await assertDenied(fresh, actor.a, 401);
    const token = await assertPasswordLogin(await fresh.loginWithPassword({ ...actor.credentials, password }), fresh);
    assert.equal(token.sessionVersion, 5);
    assert.equal(await grants.countDocuments({ userId: actor.userId, sessionVersion: 5 }), 1);
    await assertCompany(fresh, actor.a, 'admin');
  });
}

test('Credentials kräver CSRF, utfärdar skyddad cookie på HTTPS och avvisar återanvändning efter utloggning', async () => {
  const actor = await passwordFixture();
  const tlsApp = await startHttpsApp(config, keyPath, certPath);
  try {
    const client = new AuthClient(tlsApp.origin);
    for (const csrf of ['missing', 'invalid'] as const) {
      const response = await client.loginWithPassword(actor.credentials, csrf);
      const { url } = await response.json();
      assert.ok(typeof url === 'string' && new URL(url).searchParams.get('csrf') === 'true');
      assert.equal(client.hasSession, false);
      await assertDenied(client, actor.a, 401);
    }
    assert.equal(await grants.countDocuments({ userId: actor.userId }), 0);
    const demo = new AuthClient(app.origin);
    assert.equal((await demo.send('/demo/session', { method: 'POST', body: new URLSearchParams({ role: 'admin' }) })).status, 303);
    assert.equal(demo.cookies.has('storageviewr-demo'), true);
    await assertDenied(demo, actor.b, 401, 'admin:read');
    for (const [name, value] of demo.cookies) client.cookies.set(name, value);
    await assertPasswordLogin(await client.loginWithPassword(actor.credentials), client);
    await assertCompany(client, actor.a, 'admin', 'admin:read');
    await assertCompany(client, actor.b, 'staff');
    await assertDenied(client, actor.b, 403, 'admin:read');
    const replay = new AuthClient(tlsApp.origin, client.cookies);
    assert.equal((await client.logout()).status, 200);
    assert.equal(client.hasSession, false);
    await assertDenied(replay, actor.a, 401);
    assert.ok((await getGrant(actor.userId)).revokedAt instanceof Date);
  } finally {
    await tlsApp.stop();
    assertPrivateLogs(tlsApp.logs());
  }
});

test('Credentials returnerar generiskt 503 vid kontoläsning eller registrering och bevarar tidigare sessioner', async () => {
  const actor = await passwordFixture();
  const existing = new AuthClient(app.origin);
  await assertPasswordLogin(await existing.loginWithPassword(actor.credentials), existing);
  for (const command of ['find', 'insert'] as const) {
    const unauthenticated = new AuthClient(app.origin);
    for (const client of [unauthenticated, existing]) {
      const response = await withMongoFailure(command, () => client.loginWithPassword(actor.credentials));
      assert.equal(response.headers.getSetCookie().length, 0);
      await assertResponse(response, 503, { error: 'SESSION_UNAVAILABLE' });
    }
    await assertDenied(unauthenticated, actor.a, 401);
    await assertCompany(existing, actor.a, 'admin');
    assert.equal(await grants.countDocuments({ userId: actor.userId }), 1);
  }
  const fresh = new AuthClient(app.origin);
  await assertPasswordLogin(await fresh.loginWithPassword(actor.credentials), fresh);
  await assertCompany(fresh, actor.a, 'admin');
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 2);
});

// Only this suite simulates prior identification and completed mailbox verification.
async function issueFirstSignInProof(userId: Types.ObjectId, { email = fictitiousEmail(), sessionVersion = 0 } = {}) {
  const context = randomBytes(32).toString('base64url');
  const proof = randomBytes(32).toString('base64url');
  const password = ` ${randomBytes(24).toString('base64url')} å `;
  for (const value of [email, context, proof, password, password.trim()]) privateLogValues.add(value);
  const verifiedAt = new Date();
  const record: FirstSignInProof = {
    _id: new Types.ObjectId(),
    userId, sessionVersion, purpose: firstSignInPurpose, email,
    contextDigest: createHash('sha256').update(context).digest('hex'),
    proofDigest: createHash('sha256').update(proof).digest('hex'),
    verifiedAt, expiresAt: new Date(verifiedAt.getTime() + firstSignInProofLifetimeMs),
    revokedAt: null, consumedAt: null,
  };
  await firstSignInProofs.insertOne(record);
  return { context, input: { email, password, proof }, record };
}

type FirstSignInAttempt = Awaited<ReturnType<typeof issueFirstSignInProof>>;

async function captureAssignment(attempt: FirstSignInAttempt) {
  const account = await users.findOne({ _id: attempt.record.userId });
  const proof = await firstSignInProofs.findOne({ _id: attempt.record._id });
  assert.ok(proof, 'Beviset saknas i den isolerade databasen.');
  return { account, proof };
}

async function assertUnchanged(attempt: FirstSignInAttempt, before: Awaited<ReturnType<typeof captureAssignment>>) {
  assert.ok(isDeepStrictEqual(await captureAssignment(attempt), before), 'Ett nekat försök ändrade kontot eller beviset.');
}

async function assertAssigned(attempt: FirstSignInAttempt) {
  const { account, proof } = await captureAssignment(attempt);
  assert.ok(account && account._id.equals(attempt.record.userId));
  assert.equal(account.sessionVersion, attempt.record.sessionVersion + 1);
  const signIn = account.signIn as { email?: unknown; emailVerifiedAt?: unknown; passwordHash?: unknown } | undefined;
  assert.ok(signIn && typeof signIn.passwordHash === 'string', 'Tilldelningen saknar komplett inloggningsunderlag.');
  privateLogValues.add(signIn.passwordHash);
  assert.ok(isDeepStrictEqual(Object.keys(signIn).sort(), ['email', 'emailVerifiedAt', 'passwordHash']));
  assert.ok(signIn.email === attempt.record.email);
  assert.ok(signIn.emailVerifiedAt instanceof Date && signIn.emailVerifiedAt.getTime() === attempt.record.verifiedAt.getTime());
  assert.equal(await verifyLoginPassword(signIn.passwordHash, attempt.input.password), true);
  assert.equal(await verifyLoginPassword(signIn.passwordHash, attempt.input.password.trim()), false);
  assert.ok(proof.consumedAt instanceof Date, 'En lyckad tilldelning saknar beständig förbrukning.');
  assert.ok(isDeepStrictEqual({ ...proof, consumedAt: null }, attempt.record), 'Tilldelningen ändrade övriga bevisfält.');
}

test('första tilldelningen bevarar V2-kontot och medlemskapen och fungerar via befintlig Auth.js-inloggning', async () => {
  const actor = await fixture({ legacy: true });
  const other = await fixture();
  const { client: old } = await signIn(actor);
  const { client: otherClient } = await signIn(other);
  const attempt = await issueFirstSignInProof(actor.userId);
  const original = await users.findOne({ _id: actor.userId });
  const before = await memberships.find({ userId: actor.userId }).sort({ _id: 1 }).toArray();
  const companyCount = await organizations.countDocuments();
  const currentGrants = await grants.find({ userId: actor.userId }).toArray();
  const fresh = new AuthClient(app.origin);
  const { email, password } = attempt.input;
  await assertCredentialsDenied(await fresh.loginWithPassword({ email, password }), fresh);
  assert.equal(await assignFirstSignIn(attempt.context, { ...attempt.input, email: ` ${attempt.input.email.toUpperCase()} \n` }), 'assigned');
  await assertAssigned(attempt);
  const account = await users.findOne({ _id: actor.userId });
  assert.ok(account && isDeepStrictEqual({ _id: account._id, active: account.active }, original));
  assert.ok(isDeepStrictEqual(await memberships.find({ userId: actor.userId }).sort({ _id: 1 }).toArray(), before));
  assert.equal(await organizations.countDocuments(), companyCount);
  assert.ok(isDeepStrictEqual(await grants.find({ userId: actor.userId }).toArray(), currentGrants), 'Tilldelning utfärdade eller ändrade en session.');
  await assertDenied(old, actor.a, 401);
  await assertCompany(otherClient, other.a, 'admin');

  const User = getUserModel(await connectDatabase());
  assert.equal((await User.findById(actor.userId).lean().exec())?.signIn, undefined);
  const selected = await User.findById(actor.userId).select('+signIn').orFail().exec();
  assert.equal(selected.toJSON().signIn, undefined);
  assert.equal(selected.toObject().signIn, undefined);
  await assertCredentialsDenied(await fresh.loginWithPassword({ email, password: password.trim() }), fresh);
  const token = await assertPasswordLogin(await fresh.loginWithPassword({ email, password }), fresh);
  assert.equal(token.sub, actor.userId.toHexString());
  assert.equal(token.sessionVersion, 1);
  assert.equal(await grants.countDocuments({ userId: actor.userId, sessionVersion: 1 }), 1);
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 2);
  await assertCompany(fresh, actor.a, 'admin', 'admin:read');
  await assertCompany(fresh, actor.b, 'staff');
  await assertDenied(fresh, actor.b, 403, 'admin:read');
  await assertDenied(fresh, actor.c, 403);
});

test('första tilldelningen stoppar också en inloggning som redan verifierats i äldre generation', async () => {
  const actor = await fixture();
  const attempt = await issueFirstSignInProof(actor.userId);
  await latches.insertOne({ _id: actor.userId, state: 'armed' });
  const delayed = new AuthClient(app.origin);
  const login = delayed.login(actor.credentials);
  void login.catch(() => undefined);
  try {
    const deadline = Date.now() + 7000;
    while (Date.now() < deadline && !await latches.findOne({ _id: actor.userId, state: 'verified' })) await pause(25);
    assert.ok(await latches.findOne({ _id: actor.userId, state: 'verified' }), 'Den tidigare generationen lästes aldrig.');
    assert.equal(await assignFirstSignIn(attempt.context, attempt.input), 'assigned');
    assert.equal(await grants.countDocuments({ userId: actor.userId }), 0);
  } finally {
    await latches.updateOne({ _id: actor.userId }, { $set: { state: 'released' } });
  }
  assert.equal((await login).status, 200);
  assert.equal((await getGrant(actor.userId)).sessionVersion, 0);
  await assertDenied(delayed, actor.a, 401);
  const fresh = new AuthClient(app.origin);
  const { email, password } = attempt.input;
  const token = await assertPasswordLogin(await fresh.loginWithPassword({ email, password }), fresh);
  assert.equal(token.sessionVersion, 1);
  await assertCompany(fresh, actor.a, 'admin');
});

test('tilldelning kräver rätt serverkontext och ger ingen företagsrätt åt ett konto utan medlemskap', async () => {
  const accountOwner = await createActor();
  const administrator = await fixture();
  const { client: admin } = await signIn(administrator);
  await assertCompany(admin, administrator.a, 'admin', 'admin:read');
  const rightful = await issueFirstSignInProof(accountOwner.userId);
  const other = await issueFirstSignInProof(administrator.userId);
  const before = await captureAssignment(rightful);
  const otherBefore = await captureAssignment(other);
  const companyCount = await organizations.countDocuments();
  const membershipCount = await memberships.countDocuments();
  for (const [context, input] of [
    [undefined, rightful.input],
    [other.context, rightful.input],
    [rightful.input.proof, rightful.input],
    [rightful.context, { ...rightful.input, userId: administrator.userId.toHexString() }],
    [undefined, { ...rightful.input, role: 'admin', verified: true, serverContext: rightful.context }],
  ] as const) {
    assert.equal(await assignFirstSignIn(context, input), 'denied');
  }
  await assertUnchanged(rightful, before);
  await assertUnchanged(other, otherBefore);
  assert.equal(await assignFirstSignIn(rightful.context, rightful.input), 'assigned');
  await assertAssigned(rightful);
  assert.equal(await grants.countDocuments({ userId: accountOwner.userId }), 0);
  assert.equal(await memberships.countDocuments(), membershipCount);
  assert.equal(await organizations.countDocuments(), companyCount);
  const client = new AuthClient(app.origin);
  const { email, password } = rightful.input;
  await assertPasswordLogin(await client.loginWithPassword({ email, password }), client);
  await assertDenied(client, administrator.a, 403);
  await assertDenied(client, administrator.b, 403);
});

test('fel kod, adress, ändamål, utgångstid, återkallelse, tidigare förbrukning och äldre generation nekas', async () => {
  const actor = await createActor();
  const valid = await issueFirstSignInProof(actor.userId);
  const original = await captureAssignment(valid);
  for (const input of [
    { ...valid.input, proof: randomBytes(32).toString('base64url') },
    { ...valid.input, email: fictitiousEmail() },
  ]) {
    assert.equal(await assignFirstSignIn(valid.context, input), 'denied');
    await assertUnchanged(valid, original);
  }
  const elapsed = new Date(Date.now() - 60000);
  for (const patch of [
    { purpose: 'recover-password' },
    { verifiedAt: new Date(elapsed.getTime() - 60000), expiresAt: elapsed },
    { expiresAt: new Date(Date.now() + 2 * firstSignInProofLifetimeMs) },
    { revokedAt: new Date() },
    { consumedAt: new Date() },
    { sessionVersion: 1 },
  ]) {
    const attempt = await issueFirstSignInProof(actor.userId);
    await db.collection('first_sign_in_proofs').updateOne({ _id: attempt.record._id }, { $set: patch });
    const before = await captureAssignment(attempt);
    assert.equal(await assignFirstSignIn(attempt.context, attempt.input), 'denied');
    await assertUnchanged(attempt, before);
  }
  assert.equal(await grants.countDocuments({ userId: actor.userId }), 0);
});

test('ogiltiga indata, saknade och inaktiva konton, redan länkat underlag och ogiltig generation nekas', async () => {
  const actor = await createActor();
  const valid = await issueFirstSignInProof(actor.userId);
  const original = await captureAssignment(valid);
  for (const input of [
    null, [], 'verifierad', 5,
    { ...valid.input, email: { $ne: null } }, { ...valid.input, email: 'fel-adress' },
    { ...valid.input, proof: { $ne: null } }, { ...valid.input, password: false },
    { ...valid.input, password: '' }, { ...valid.input, password: 'a'.repeat(513) },
  ]) {
    assert.equal(await assignFirstSignIn(valid.context, input), 'denied');
  }
  await assertUnchanged(valid, original);
  const missing = await issueFirstSignInProof(new Types.ObjectId());
  const inactive = await issueFirstSignInProof((await createActor(false)).userId);
  const linked = await issueFirstSignInProof((await passwordFixture()).userId, { sessionVersion: 4 });
  for (const attempt of [missing, inactive, linked]) {
    const before = await captureAssignment(attempt);
    assert.equal(await assignFirstSignIn(attempt.context, attempt.input), 'denied');
    await assertUnchanged(attempt, before);
  }
  for (const invalid of [-1, null, [0], '0', 0.1, Number.MAX_SAFE_INTEGER + 1, Number.MAX_SAFE_INTEGER]) {
    await users.updateOne({ _id: actor.userId }, { $set: { sessionVersion: invalid } });
    const attempt = await issueFirstSignInProof(actor.userId, {
      sessionVersion: invalid === Number.MAX_SAFE_INTEGER ? invalid : 0,
    });
    const before = await captureAssignment(attempt);
    assert.equal(await assignFirstSignIn(attempt.context, attempt.input), 'denied');
    await assertUnchanged(attempt, before);
  }
  for (const signIn of [null, {}, { email: fictitiousEmail() }, [{ email: fictitiousEmail() }]]) {
    await users.updateOne({ _id: actor.userId }, { $set: { sessionVersion: 0, signIn } });
    const before = await captureAssignment(valid);
    assert.equal(await assignFirstSignIn(valid.context, valid.input), 'denied');
    await assertUnchanged(valid, before);
  }
});

test('den unika inloggningsadressen är reserverad för både aktiva och inaktiva ägare', async () => {
  for (const active of [true, false]) {
    const owner = await passwordFixture({ active });
    const actor = await createActor();
    const attempt = await issueFirstSignInProof(actor.userId, { email: owner.credentials.email });
    const before = await captureAssignment(attempt);
    const original = await users.findOne({ _id: owner.userId });
    assert.equal(await assignFirstSignIn(attempt.context, { ...attempt.input, email: ` ${owner.credentials.email.toUpperCase()} \t` }), 'address-taken');
    await assertUnchanged(attempt, before);
    assert.ok(isDeepStrictEqual(await users.findOne({ _id: owner.userId }), original), 'Adressens ägare ändrades.');
    assert.equal(await grants.countDocuments({ userId: actor.userId }), 0);
  }
});

async function afterAssignmentPreflight<T>(
  t: import('node:test').TestContext,
  attempts: FirstSignInAttempt[],
  duringPause: () => Promise<T>,
) {
  const accounts = getUserModel(await connectDatabase()).collection;
  const findOne = accounts.findOne.bind(accounts);
  const ready = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  let arrived = 0;
  const spy = t.mock.method(accounts, 'findOne', async (...args: Parameters<typeof findOne>) => {
    const snapshot = await findOne(...args);
    if (!args[1]?.session) {
      if (++arrived === attempts.length) ready.resolve();
      await resume.promise;
    }
    return snapshot;
  });
  const results = Promise.all(attempts.map(({ context, input }) => assignFirstSignIn(context, input)));
  const timeout = new Promise<boolean>((resolve) => {
    AbortSignal.timeout(6000).addEventListener('abort', () => resolve(false), { once: true });
  });
  try {
    const paused = await Promise.race([ready.promise.then(() => true), results.then(() => false), timeout]);
    assert.equal(paused, true, 'Alla förkontroller ska nå kontrollpunkten.');
    await duringPause();
  } finally {
    resume.resolve();
    spy.mock.restore();
  }
  return results;
}

for (const conflict of ['same-proof', 'same-account', 'same-address'] as const) {
  test(`samtidig första tilldelning har högst en effekt (${conflict})`, async (t) => {
    const actor = await createActor();
    const first = await issueFirstSignInProof(actor.userId);
    const second = conflict === 'same-proof' ? first : await issueFirstSignInProof(
      conflict === 'same-account' ? actor.userId : (await createActor()).userId,
      conflict === 'same-address' ? { email: first.record.email } : {},
    );
    if (conflict === 'same-address') second.input.email = ` ${second.input.email.toUpperCase()} \t`;
    const outcomes = await afterAssignmentPreflight(t, [first, second], async () => {});
    assert.deepEqual(outcomes.toSorted(), conflict === 'same-address' ? ['address-taken', 'assigned'] : ['assigned', 'denied']);
    const winner = outcomes[0] === 'assigned' ? first : second;
    const loser = outcomes[0] === 'assigned' ? second : first;
    await assertAssigned(winner);
    const saved = await captureAssignment(loser);
    if (conflict !== 'same-proof') assert.equal(saved.proof.consumedAt, null);
    if (conflict === 'same-address') {
      assert.equal(saved.account?.sessionVersion, 0);
      assert.equal(Object.hasOwn(saved.account!, 'signIn'), false);
    }
    assert.equal(await grants.countDocuments({ userId: { $in: [first.record.userId, second.record.userId] } }), 0);
  });
}

for (const change of ['inactive', 'generation', 'revoked-proof', 'expired-proof'] as const) {
  test(`ändring efter förkontroll stoppar tilldelningen vid skrivning (${change})`, async (t) => {
    const actor = await createActor();
    const attempt = await issueFirstSignInProof(actor.userId);
    const [outcome] = await afterAssignmentPreflight(t, [attempt], async () => {
      if (change === 'inactive') await users.updateOne({ _id: actor.userId }, { $set: { active: false } });
      if (change === 'generation') assert.equal(await revokeAllSessions(actor.userId.toHexString()), true);
      if (change === 'revoked-proof') await firstSignInProofs.updateOne({ _id: attempt.record._id }, { $set: { revokedAt: new Date() } });
      if (change === 'expired-proof') await firstSignInProofs.updateOne({ _id: attempt.record._id }, {
        $set: { expiresAt: new Date(Date.now() - 1000) },
      });
    });
    assert.equal(outcome, 'denied');
    const saved = await captureAssignment(attempt);
    assert.equal(saved.account?.sessionVersion, change === 'generation' ? 1 : 0);
    assert.equal(Object.hasOwn(saved.account!, 'signIn'), false);
    assert.equal(saved.proof.consumedAt, null);
  });
}

test('ett skrivfel rullar tillbaka beviset, lämnar ett minimalt fel och tillåter ett nytt försök', async (t) => {
  const attempt = await issueFirstSignInProof((await createActor()).userId);
  const before = await captureAssignment(attempt);
  const admin = mongo.db('admin');
  const logs = [t.mock.method(console, 'error'), t.mock.method(console, 'warn'), t.mock.method(console, 'log')];
  for (const errorCode of [2, 11000]) {
    // The proof write is findAndModify. Fail the subsequent account update inside the transaction.
    await admin.command({ configureFailPoint: 'failCommand', mode: { times: 1 },
      data: { failCommands: ['update'], errorCode } });
    try {
      assert.equal(await assignFirstSignIn(attempt.context, attempt.input), 'unavailable');
    } finally {
      await admin.command({ configureFailPoint: 'failCommand', mode: 'off' });
    }
    await assertUnchanged(attempt, before);
  }
  assert.equal(await assignFirstSignIn(attempt.context, attempt.input), 'assigned');
  await assertAssigned(attempt);
  assert.ok(logs.every((spy) => spy.mock.callCount() === 0), 'Tilldelningen loggade interna uppgifter.');
});

test('tappat svar efter lyckad commit är okänt och ett omförsök kan aldrig skriva över inloggningen', async (t) => {
  const attempt = await issueFirstSignInProof((await createActor()).userId);
  const commitTransaction = mongoose.mongo.ClientSession.prototype.commitTransaction;
  const spy = t.mock.method(mongoose.mongo.ClientSession.prototype, 'commitTransaction',
    async function (this: InstanceType<typeof mongoose.mongo.ClientSession>) {
      await commitTransaction.call(this);
      throw new mongoose.mongo.MongoNetworkError('Det lokala provet tappade commitsvaret.');
    });
  try {
    assert.equal(await assignFirstSignIn(attempt.context, attempt.input), 'unknown');
  } finally {
    spy.mock.restore();
  }
  await assertAssigned(attempt);
  const saved = await captureAssignment(attempt);
  const newPassword = randomBytes(24).toString('base64url');
  privateLogValues.add(newPassword);
  assert.equal(await assignFirstSignIn(attempt.context, { ...attempt.input, password: newPassword }), 'denied');
  await assertUnchanged(attempt, saved);
  assert.equal(await grants.countDocuments({ userId: attempt.record.userId }), 0);
});
