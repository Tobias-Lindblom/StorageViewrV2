import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';
import mongoose, { Types } from 'mongoose';
import { NextRequest } from 'next/server.js';
import { closeDatabase, connectDatabase } from '../../src/infrastructure/database/connection.ts';
import { firstSignInPurpose, getFirstSignInProofs } from '../../src/modules/identity/first-sign-in.ts';
import { hashLoginPassword } from '../../src/modules/identity/password.ts';
import { revokeAllSessions } from '../../src/modules/identity/sessions.ts';
import { getUserModel } from '../../src/modules/identity/user.ts';
import { checkPilotApproval, readOwnPilotApplication, submitPilotApplication } from '../../src/modules/pilot/applications.ts';
import { decidePilotApplication } from '../../src/modules/pilot/review.ts';
import { getPilotCollections, pilotApplicantContextMs, pilotApplicantPurpose } from '../../src/modules/pilot/storage.ts';
import type { PilotApplication, PilotAssignment, PilotIdentity } from '../../src/modules/pilot/storage.ts';
import { AuthClient, startApp } from './auth-http.ts';

const { MONGODB_URI: uri, MONGODB_DB: database, STORAGEVIEWR_AUTH_TEST_PROJECT: project } = process.env;
if (database !== 'storageviewr_2b_auth' || !project ||
    !uri || !/^mongodb:\/\/127\.0\.0\.1:\d+\/\?directConnection=true&replicaSet=storageviewr_2b$/u.test(uri)) {
  throw new Error('Starta pilotproven via npm run test:auth.');
}
const runFile = promisify(execFile);
const indexScript = fileURLToPath(new URL('../../scripts/db-indexes.ts', import.meta.url));
const secret = randomBytes(32).toString('base64url');
const mongo = new mongoose.mongo.MongoClient(uri);
const db = mongo.db(database);
const users = db.collection('users');
const organizations = db.collection('organizations');
const memberships = db.collection('memberships');
const grants = db.collection('session_grants');
const applications = db.collection<PilotApplication>('pilot_applications');
const identities = db.collection<PilotIdentity>('pilot_identities');
const assignments = db.collection<PilotAssignment>('pilot_assignments');
const privateValues = new Set([secret]);
let app: Awaited<ReturnType<typeof startApp>>;

before(async () => {
  await mongo.connect();
  await runFile(process.execPath, ['--conditions=react-server', indexScript, '--database', database], { windowsHide: true });
  app = await startApp({ project, uri, database, secret });
  process.env.NEXTAUTH_SECRET = secret;
  process.env.NEXTAUTH_URL = app.origin;
});

after(async () => {
  try {
    if (app) {
      await app.stop();
      const log = app.logs();
      assert.ok(![...privateValues].some((value) => log.includes(value)), 'Testappen loggade privata uppgifter.');
      assert.ok(!/contextDigest|proofDigest|passwordHash|session-token=/u.test(log), 'Testappen loggade interna uppgifter.');
    }
  } finally {
    await closeDatabase();
    await mongo.close();
  }
});

const code = () => randomBytes(32).toString('base64url');
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
function emailAddress() { return `pilot-${randomBytes(8).toString('hex')}@example.test`; }

async function actor() {
  const email = emailAddress();
  const password = code();
  const hash = await hashLoginPassword(password);
  for (const value of [email, password, hash]) privateValues.add(value);
  const account = await getUserModel(await connectDatabase()).create({
    active: true, signIn: { email, emailVerifiedAt: new Date(), passwordHash: hash },
  });
  const client = new AuthClient(app.origin);
  const response = await client.loginWithPassword({ email, password });
  assert.equal(response.status, 200);
  assert.equal(client.hasSession, true);
  for (const value of client.cookies.values()) privateValues.add(value);
  return { id: account._id.toHexString(), userId: account._id, email, client };
}

async function reviewer() {
  const person = await actor();
  const { insertedId: assignmentId } = await assignments.insertOne({
    _id: new Types.ObjectId(), userId: person.userId, revokedAt: null,
  });
  return { ...person, assignmentId };
}

function request(client: AuthClient) {
  const cookie = [...client.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  return new NextRequest(`${client.origin}/api/pilot`, { headers: { cookie } });
}

// Only this fixture simulates a verified applicant and supplies a private server context.
async function applicant(person?: Awaited<ReturnType<typeof actor>>, email = person?.email ?? emailAddress()) {
  const context = code();
  const verifiedAt = new Date();
  const input = {
    operationId: randomUUID(), email, name: 'Sara Testperson', companyName: `Pilot B ${randomBytes(6).toString('hex')}`,
  };
  for (const value of [context, email, input.name, input.companyName]) privateValues.add(value);
  const { insertedId: identityId } = await identities.insertOne({
    _id: new Types.ObjectId(), accountId: person?.userId ?? null, purpose: pilotApplicantPurpose,
    email, contextDigest: digest(context), verifiedAt, expiresAt: new Date(verifiedAt.getTime() + pilotApplicantContextMs), revokedAt: null,
  });
  return { input, context, identityId, request: person && request(person.client) };
}

async function submit(subject: Awaited<ReturnType<typeof applicant>>) {
  const result = await submitPilotApplication(subject.context, subject.input, subject.request);
  assert.equal(result.outcome, 'ok');
  if (result.outcome !== 'ok') throw new Error('Ansökan saknas.');
  return result.applicationId;
}

async function stored(id: string) {
  const application = await applications.findOne({ _id: new Types.ObjectId(id) });
  assert.ok(application, 'Ansökan saknas i den lokala replikan.');
  return application;
}

async function postDecision(client: AuthClient, input: unknown, guard = {}) {
  const headers = { origin: client.origin, 'content-type': 'application/json', 'x-csrf-token': await client.csrf(), ...guard };
  return client.send('/api/pilot', { method: 'POST', headers, body: JSON.stringify(input) });
}

async function http(response: Response, status: number, outcome: string) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const value = await response.json();
  assert.equal(value.outcome, outcome);
  if (status !== 200) assert.ok(isDeepStrictEqual(value, { outcome }), 'Svaret innehöll extra uppgifter.');
  return value;
}

async function businessState() {
  return Promise.all([users, organizations, memberships, grants].map((collection) => collection.find().sort({ _id: 1 }).toArray()));
}

test('provtur Sara är Personal i A, ansöker om B och förlorar sitt godkännande direkt vid återkallelse', async (t) => {
  const sara = await actor();
  const administrator = await actor();
  const official = await reviewer();
  const { insertedId: company } = await organizations.insertOne({ name: 'Företag A', active: true });
  await memberships.insertMany([
    { userId: sara.userId, organizationId: company, active: true, role: 'staff' },
    { userId: administrator.userId, organizationId: company, active: true, role: 'admin' },
  ]);
  const subject = await applicant(sara);
  const before = await businessState(); // Login and fixture provisioning are deliberately outside the comparison.
  const id = await submit(subject);
  assert.deepEqual(await readOwnPilotApplication(subject.context, subject.input.operationId, subject.request),
    { outcome: 'ok', applicationId: id, status: 'pending' });
  assert.deepEqual(await checkPilotApproval(subject.context, id, subject.request), { outcome: 'denied' });
  await http(await administrator.client.send('/api/pilot'), 403, 'forbidden');
  await http(await postDecision(administrator.client, { applicationId: id, action: 'approve', version: 0 }), 403, 'forbidden');
  const pending = await http(await official.client.send('/api/pilot'), 200, 'ok');
  const review = pending.applications.find((row: { id: string }) => row.id === id);
  assert.ok(review && isDeepStrictEqual(Object.keys(review).sort(),
    ['companyName', 'email', 'id', 'name', 'status', 'submittedAt', 'version']));
  assert.ok(review.name === subject.input.name && review.email === subject.input.email && review.companyName === subject.input.companyName);

  await http(await postDecision(official.client, { applicationId: id, action: 'approve', version: 0 }), 200, 'ok');
  const approval = await checkPilotApproval(subject.context, id, subject.request);
  assert.deepEqual(approval, { outcome: 'approved', approvalId: id });
  const approved = await stored(id);
  assert.ok(approved.applicantAccountId?.equals(sara.userId) && approved.decision?.by.equals(official.userId));
  assert.equal(approved.decision?.action, 'approve');
  assert.equal(approved.version, 1);
  assert.equal(approved.usedAt, null);
  await http(await postDecision(official.client, { applicationId: id, action: 'revoke', version: 1 }), 200, 'ok');
  assert.deepEqual(await checkPilotApproval(subject.context, id, subject.request), { outcome: 'denied' });
  const revoked = await stored(id);
  assert.equal(revoked.status, 'revoked');
  assert.equal(revoked.version, 2);
  assert.ok(isDeepStrictEqual(revoked.decision, approved.decision));
  assert.ok(revoked.revocation?.by.equals(official.userId) && revoked.revocation.at >= approved.decision!.at);
  await http(await postDecision(official.client, { applicationId: id, action: 'approve', version: 0 }), 409, 'conflict');
  assert.equal((await stored(id)).version, 2);
  assert.ok(isDeepStrictEqual(await businessState(), before), 'Pilotåtgärderna ändrade konto, företag, medlemskap eller session.');
  const companyResponse = await sara.client.company(company.toHexString());
  assert.equal(companyResponse.status, 200);
  assert.deepEqual(await companyResponse.json(), { organizationId: company.toHexString(), role: 'staff' });
  t.diagnostic('Sara förblev Personal i A. B skapades aldrig. Samma verifierade sammanhang gav avslag direkt efter återkallelsen.');
});

test('ny sökande utan konto kan ansöka och använda sin egen statuskontroll', async () => {
  const official = await reviewer();
  const subject = await applicant();
  const impostor = await applicant(undefined, subject.input.email);
  const before = await businessState();
  const id = await submit(subject);
  assert.deepEqual(await readOwnPilotApplication(subject.context, subject.input.operationId), { outcome: 'ok', applicationId: id, status: 'pending' });
  await http(await postDecision(official.client, { applicationId: id, action: 'approve', version: 0 }), 200, 'ok');
  assert.deepEqual(await checkPilotApproval(subject.context, id), { outcome: 'approved', approvalId: id });
  assert.deepEqual(await checkPilotApproval(impostor.context, id), { outcome: 'denied' });
  assert.deepEqual(await readOwnPilotApplication(impostor.context, subject.input.operationId), { outcome: 'denied' });
  assert.equal((await stored(id)).applicantAccountId, null);
  assert.ok(isDeepStrictEqual(await businessState(), before));
});

test('avslag är slutligt och ett redan använt godkännande kan varken ge start eller återkallas', async () => {
  const official = await reviewer();
  const subject = await applicant();
  const id = await submit(subject);
  await http(await postDecision(official.client, { applicationId: id, action: 'reject', version: 0 }), 200, 'ok');
  assert.deepEqual(await readOwnPilotApplication(subject.context, subject.input.operationId), { outcome: 'ok', applicationId: id, status: 'rejected' });
  assert.deepEqual(await checkPilotApproval(subject.context, id), { outcome: 'denied' });
  assert.deepEqual(await checkPilotApproval(subject.context, new Types.ObjectId().toHexString()), { outcome: 'denied' });
  const rejected = await stored(id);
  for (const action of ['approve', 'reject', 'revoke']) {
    await http(await postDecision(official.client, { applicationId: id, action, version: 1 }), 409, 'conflict');
  }
  assert.ok(isDeepStrictEqual(await stored(id), rejected));

  const other = await applicant();
  const used = await submit(other);
  await http(await postDecision(official.client, { applicationId: used, action: 'approve', version: 0 }), 200, 'ok');
  // Only test data represents a future, already used approval. There is no consumption service in 2F.
  await applications.updateOne({ _id: new Types.ObjectId(used) }, { $set: { usedAt: new Date() } });
  const saved = await stored(used);
  assert.deepEqual(await checkPilotApproval(other.context, used), { outcome: 'denied' });
  await http(await postDecision(official.client, { applicationId: used, action: 'revoke', version: 1 }), 409, 'conflict');
  assert.ok(isDeepStrictEqual(await stored(used), saved));
});

test('handläggning kräver aktuell session och separat uppdrag samt samma ursprung och giltig CSRF vid skrivning', async () => {
  const official = await reviewer();
  const staff = await actor();
  const { insertedId: company } = await organizations.insertOne({ name: 'Provföretag', active: true });
  await memberships.insertOne({ userId: staff.userId, organizationId: company, active: true, role: 'staff' });
  const subject = await applicant();
  const id = await submit(subject);
  const decision = { applicationId: id, action: 'approve', version: 0 };
  const initial = await stored(id);
  const anonymous = new AuthClient(app.origin);
  const demo = new AuthClient(app.origin);
  assert.equal((await demo.send('/demo/session', { method: 'POST', body: new URLSearchParams({ role: 'admin' }) })).status, 303);
  for (const [client, status] of [[anonymous, 401], [demo, 401], [staff.client, 403]] as const) {
    const outcome = status === 401 ? 'unauthenticated' : 'forbidden';
    await http(await client.send('/api/pilot?role=admin&mode=admin'), status, outcome);
    await http(await postDecision(client, { ...decision, role: 'admin', userId: official.id, verified: true }), status, outcome);
  }
  await http(await postDecision(official.client, decision, { origin: 'https://other.example.test' }), 403, 'forbidden');
  await http(await postDecision(official.client, decision, { 'x-csrf-token': '' }), 403, 'forbidden');
  await http(await postDecision(official.client, decision, { 'x-csrf-token': code() }), 403, 'forbidden');
  await http(await postDecision(official.client, decision, { 'sec-fetch-site': 'cross-site' }), 403, 'forbidden');
  const csrf = await official.client.csrf();
  const forged = new AuthClient(app.origin, official.client.cookies);
  forged.cookies.set('next-auth.csrf-token', encodeURIComponent(`${csrf}|${'0'.repeat(64)}`));
  await http(await forged.send('/api/pilot', {
    method: 'POST', headers: { origin: app.origin, 'content-type': 'application/json', 'x-csrf-token': csrf },
    body: JSON.stringify(decision),
  }), 403, 'forbidden');
  await http(await official.client.send(`/api/pilot?applicationId=${id}&action=approve`), 200, 'ok');
  await http(await postDecision(official.client, { ...decision, userId: staff.id }), 400, 'invalid');
  const self = await applicant(official);
  const ownId = await submit(self);
  await http(await postDecision(official.client, { ...decision, applicationId: ownId }), 403, 'forbidden');
  assert.equal((await stored(ownId)).status, 'pending');

  await assignments.updateOne({ _id: official.assignmentId }, { $set: { revokedAt: new Date() } });
  await http(await official.client.send('/api/pilot'), 403, 'forbidden');
  await http(await postDecision(official.client, decision), 403, 'forbidden');
  assert.equal(official.client.hasSession, true);
  const inactive = await reviewer();
  await users.updateOne({ _id: inactive.userId }, { $set: { active: false } });
  await http(await inactive.client.send('/api/pilot'), 401, 'unauthenticated');
  await http(await postDecision(inactive.client, decision), 401, 'unauthenticated');
  const revokedSession = await reviewer();
  assert.equal(await revokeAllSessions(revokedSession.id), true);
  await http(await revokedSession.client.send('/api/pilot'), 401, 'unauthenticated');
  await http(await postDecision(revokedSession.client, decision), 401, 'unauthenticated');
  assert.ok(isDeepStrictEqual(await stored(id), initial));
});

test('ansökan och godkännande kräver eget konto eller egen pilotkontext och strikt underlag', async () => {
  const owner = await actor();
  const other = await actor();
  const subject = await applicant(owner);
  const id = await submit(subject);
  const particular = await stored(id);
  const count = await applications.countDocuments();
  const reused = code();
  const now = new Date();
  await getFirstSignInProofs(await connectDatabase()).insertOne({
    _id: new Types.ObjectId(), userId: owner.userId, sessionVersion: 0, purpose: firstSignInPurpose,
    email: owner.email, contextDigest: digest(reused), proofDigest: digest(code()), verifiedAt: now,
    expiresAt: new Date(now.getTime() + 600000), consumedAt: null, revokedAt: null,
  });
  const wrongPurpose = await applicant();
  await db.collection('pilot_identities').updateOne({ _id: wrongPurpose.identityId }, { $set: { purpose: 'different-purpose' } });
  const expired = await applicant();
  await identities.updateOne({ _id: expired.identityId }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.deepEqual(await submitPilotApplication(wrongPurpose.context, wrongPurpose.input), { outcome: 'denied' });
  assert.deepEqual(await submitPilotApplication(expired.context, expired.input), { outcome: 'denied' });
  for (const [context, credentials] of [
    [undefined, subject.request], [owner.email, subject.request], [id, subject.request], [reused, subject.request],
    [subject.context, undefined], [subject.context, request(other.client)], [wrongPurpose.context, undefined], [expired.context, undefined],
  ] as const) {
    assert.deepEqual(await submitPilotApplication(context, subject.input, credentials), { outcome: 'denied' });
    assert.deepEqual(await checkPilotApproval(context, id, credentials), { outcome: 'denied' });
    assert.deepEqual(await readOwnPilotApplication(context, subject.input.operationId, credentials), { outcome: 'denied' });
  }
  for (const malformed of [
    [], { ...subject.input, userId: other.id }, { ...subject.input, status: 'approved' }, { ...subject.input, name: '' },
    { ...subject.input, name: 'a'.repeat(101) }, { ...subject.input, companyName: 'a'.repeat(121) },
    { ...subject.input, companyName: false }, { ...subject.input, email: { $ne: null } }, { ...subject.input, email: 'bad' },
    { ...subject.input, operationId: id },
  ]) {
    assert.deepEqual(await submitPilotApplication(subject.context, malformed, subject.request), { outcome: 'invalid' });
  }
  assert.deepEqual(await submitPilotApplication(subject.context, { ...subject.input, email: other.email }, subject.request), { outcome: 'conflict' });
  assert.deepEqual(await submitPilotApplication(subject.context, {
    ...subject.input, email: other.email, operationId: randomUUID(),
  }, subject.request), { outcome: 'denied' });
  assert.equal(await applications.countDocuments(), count);
  assert.ok(isDeepStrictEqual(await stored(id), particular));
});

test('dubbelt inskick och tappat inskickssvar hittar samma ansökan utan insyn via någon annans nyckel', async (t) => {
  const subject = await applicant();
  const other = await applicant();
  const { applications: writes } = getPilotCollections(await connectDatabase());
  const insertOne = writes.insertOne.bind(writes);
  const spy = t.mock.method(writes, 'insertOne', async (...args: Parameters<typeof insertOne>) => {
    await insertOne(...args);
    throw new mongoose.mongo.MongoNetworkError('Det fiktiva inskickssvaret tappades.');
  });
  try {
    assert.deepEqual(await submitPilotApplication(subject.context, subject.input), { outcome: 'unknown' });
  } finally {
    spy.mock.restore();
  }
  const status = await readOwnPilotApplication(subject.context, subject.input.operationId);
  assert.equal(status.outcome, 'ok');
  const variant = { ...subject.input, email: ` ${subject.input.email.toUpperCase()} ` };
  assert.deepEqual(await submitPilotApplication(subject.context, variant), status);
  assert.deepEqual(await submitPilotApplication(subject.context, { ...subject.input, companyName: 'Ändrat namn' }), { outcome: 'conflict' });
  assert.deepEqual(await readOwnPilotApplication(other.context, subject.input.operationId), { outcome: 'denied' });
  assert.equal(await applications.countDocuments({ identityId: subject.identityId, operationId: subject.input.operationId }), 1);

  const simultaneous = { ...subject.input, operationId: randomUUID() };
  const results = await Promise.all([
    submitPilotApplication(subject.context, simultaneous), submitPilotApplication(subject.context, simultaneous),
  ]);
  assert.equal(results[0].outcome, 'ok');
  assert.deepEqual(results[0], results[1]);
  assert.equal(await applications.countDocuments({ identityId: subject.identityId, operationId: simultaneous.operationId }), 1);
  const ownUse = await submitPilotApplication(other.context, { ...other.input, operationId: simultaneous.operationId });
  assert.equal(ownUse.outcome, 'ok');
  assert.ok(!isDeepStrictEqual(ownUse, results[0]));
});

async function atDecisionFence<T>(
  t: TestContext,
  actions: Array<() => Promise<T>>,
  during: () => Promise<void>,
  readOldSnapshot = false,
) {
  const { assignments: writes } = getPilotCollections(await connectDatabase());
  const updateOne = writes.updateOne.bind(writes);
  const ready = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let arrived = 0;
  const spy = t.mock.method(writes, 'updateOne', async (...args: Parameters<typeof updateOne>) => {
    if (arrived < actions.length) {
      if (readOldSnapshot) assert.ok(await writes.findOne(args[0], { session: args[2]?.session }));
      if (++arrived === actions.length) ready.resolve();
      await release.promise;
    }
    return updateOne(...args);
  });
  const results = Promise.all(actions.map((action) => action()));
  const timeout = new Promise<boolean>((resolve) => {
    AbortSignal.timeout(6000).addEventListener('abort', () => resolve(false), { once: true });
  });
  try {
    assert.equal(await Promise.race([ready.promise.then(() => true), results.then(() => false), timeout]), true,
      'Besluten nådde aldrig skrivkontrollpunkten.');
    await during();
  } finally {
    release.resolve();
    spy.mock.restore();
  }
  return results;
}

for (const competing of ['approve', 'reject', 'revoke'] as const) {
  test(`samtidiga pilotbeslut ger en övergång (${competing})`, async (t) => {
    const first = await reviewer();
    const second = await reviewer();
    const subject = await applicant();
    const id = await submit(subject);
    const action = competing === 'revoke' ? 'revoke' : 'approve';
    const version = competing === 'revoke' ? 1 : 0;
    if (version === 1) await http(await postDecision(first.client, { applicationId: id, action: 'approve', version: 0 }), 200, 'ok');
    const before = await stored(id);
    const outcomes = await atDecisionFence(t, [
      () => decidePilotApplication(request(first.client), { applicationId: id, action, version }),
      () => decidePilotApplication(request(second.client), { applicationId: id, action: competing, version }),
    ], async () => {});
    assert.deepEqual(outcomes.map(({ outcome }) => outcome).sort(), ['conflict', 'ok']);
    const saved = await stored(id);
    const winningPerson = outcomes[0].outcome === 'ok' ? first : second;
    assert.equal(saved.version, version + 1);
    if (version === 1) {
      assert.equal(saved.status, 'revoked');
      assert.ok(saved.revocation?.by.equals(winningPerson.userId) && isDeepStrictEqual(saved.decision, before.decision));
    } else {
      assert.equal(saved.status, outcomes[0].outcome === 'ok' || competing === 'approve' ? 'approved' : 'rejected');
      assert.ok(saved.decision?.by.equals(winningPerson.userId) && !saved.revocation);
    }
  });
}

test('återkallat pilotuppdrag stoppar ett pausat beslut även när transaktionen läst det gamla uppdraget', async (t) => {
  const official = await reviewer();
  const subject = await applicant();
  const id = await submit(subject);
  const before = await stored(id);
  const [outcome] = await atDecisionFence(t, [
    () => decidePilotApplication(request(official.client), { applicationId: id, action: 'approve', version: 0 }),
  ], async () => {
    const result = await assignments.updateOne({ _id: official.assignmentId }, { $set: { revokedAt: new Date() } });
    assert.equal(result.modifiedCount, 1);
  }, true);
  assert.deepEqual(outcome, { outcome: 'forbidden' });
  assert.ok(isDeepStrictEqual(await stored(id), before), 'Det återkallade uppdraget ändrade ansökan.');
  assert.deepEqual(await checkPilotApproval(subject.context, id), { outcome: 'denied' });
});

test('en handläggarsession som återkallas vid skrivkontrollpunkten stoppar beslutet', async (t) => {
  const official = await reviewer();
  const subject = await applicant();
  const id = await submit(subject);
  const before = await stored(id);
  const assignment = await assignments.findOne({ _id: official.assignmentId });
  const [outcome] = await atDecisionFence(t, [
    () => decidePilotApplication(request(official.client), { applicationId: id, action: 'approve', version: 0 }),
  ], async () => {
    assert.equal(await revokeAllSessions(official.id), true);
  });
  assert.deepEqual(outcome, { outcome: 'unauthenticated' });
  assert.ok(isDeepStrictEqual(await stored(id), before));
  assert.ok(isDeepStrictEqual(await assignments.findOne({ _id: official.assignmentId }), assignment));
});

test('skrivfel rullar tillbaka beslutet och tappat commitsvar kräver kontroll före omförsök', async (t) => {
  const portal = await reviewer();
  const subject = await applicant();
  const id = await submit(subject);
  const payload = { applicationId: id, action: 'approve', version: 0 };
  const initial = await stored(id);
  const originalAssignment = await assignments.findOne({ _id: portal.assignmentId });
  const admin = mongo.db('admin');
  await admin.command({ configureFailPoint: 'failCommand', mode: { times: 1 }, data: { failCommands: ['findAndModify'], errorCode: 2 } });
  try {
    assert.deepEqual(await decidePilotApplication(request(portal.client), payload), { outcome: 'unavailable' });
  } finally {
    await admin.command({ configureFailPoint: 'failCommand', mode: 'off' });
  }
  assert.ok(isDeepStrictEqual(await stored(id), initial));
  assert.ok(isDeepStrictEqual(await assignments.findOne({ _id: portal.assignmentId }), originalAssignment));

  const commit = mongoose.mongo.ClientSession.prototype.commitTransaction;
  const spy = t.mock.method(mongoose.mongo.ClientSession.prototype, 'commitTransaction',
    async function (this: InstanceType<typeof mongoose.mongo.ClientSession>) {
      await commit.call(this);
      throw new mongoose.mongo.MongoNetworkError('Det fiktiva commitsvaret tappades.');
    });
  try {
    assert.deepEqual(await decidePilotApplication(request(portal.client), payload), { outcome: 'unknown' });
  } finally {
    spy.mock.restore();
  }
  const readBack = await http(await portal.client.send(`/api/pilot?applicationId=${id}`), 200, 'ok');
  assert.equal(readBack.application.status, 'approved');
  assert.deepEqual(await checkPilotApproval(subject.context, id), { outcome: 'approved', approvalId: id });
  const saved = await stored(id);
  assert.equal(saved.version, 1);
  assert.ok(saved.decision?.by.equals(portal.userId));
  await http(await postDecision(portal.client, payload), 409, 'conflict');
  assert.ok(isDeepStrictEqual(await stored(id), saved));
});

test('pilotkön är begränsad, stabilt sorterad och lämnar endast ut beslutsfält', async () => {
  const official = await reviewer();
  const subject = await applicant();
  const ids = [];
  for (let index = 0; index < 52; index++) {
    const operationId = randomUUID();
    ids.push(await submit({ ...subject, input: { ...subject.input, operationId } }));
  }
  await applications.updateMany({ _id: { $in: ids.map((id) => new Types.ObjectId(id)) } }, {
    $set: { submittedAt: new Date('2026-01-01T00:00:00Z') },
  });
  const first = await http(await official.client.send('/api/pilot'), 200, 'ok');
  const second = await http(await official.client.send('/api/pilot'), 200, 'ok');
  assert.ok(isDeepStrictEqual(first, second));
  assert.equal(first.applications.length, 50);
  assert.deepEqual(first.applications.map(({ id }: { id: string }) => id), ids.toSorted().slice(0, 50));
  assert.ok(first.applications.every((row: { status: string }) => row.status === 'pending' &&
    isDeepStrictEqual(Object.keys(row).sort(), ['companyName', 'email', 'id', 'name', 'status', 'submittedAt', 'version'])));
});
