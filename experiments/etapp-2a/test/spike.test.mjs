import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { Balance, Membership, Movement, Operation, Organization, SessionGrant, User, createIndexes, databaseUri, disconnect } from '../lib/database.mjs';
import { moveStock, readBalance } from '../lib/stock.mjs';

before(createIndexes);
after(disconnect);

function client(initialCookies = new Map()) {
  const cookies = new Map(initialCookies);
  return {
    fork: () => client(cookies),
    async request(path, fields) {
      const response = await fetch(new URL(path, process.env.NEXTAUTH_URL), {
        method: fields ? 'POST' : 'GET',
        headers: { Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; ') },
        body: fields ? new URLSearchParams(fields) : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
      });
      for (const header of response.headers.getSetCookie()) {
        const [pair] = header.split(';', 1);
        const separator = pair.indexOf('=');
        const name = pair.slice(0, separator);
        const value = pair.slice(separator + 1);
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
      return response;
    },
  };
}

async function csrf(browser) {
  const response = await browser.request('/api/auth/csrf');
  assert.equal(response.status, 200);
  return (await response.json()).csrfToken;
}

async function signIn(user) {
  const browser = client();
  const response = await browser.request('/api/auth/callback/credentials', {
    csrfToken: await csrf(browser), email: user.email, password: process.env.STORAGEVIEWR_SPIKE_PASSWORD, json: 'true',
  });
  const header = response.headers.getSetCookie().find((cookie) => cookie.startsWith('next-auth.session-token='));
  assert.ok(Boolean(header), 'Auth.js ska sätta en sessionscookie');
  const attributes = header.split(';').slice(1).join(';');
  assert.match(attributes, /HttpOnly/i);
  assert.match(attributes, /SameSite=Lax/i);
  return browser;
}

async function assertAuthTokenValid(browser) {
  // Auth.js's own session endpoint tests the JWT without the application access check.
  const response = await browser.request('/api/auth/session');
  assert.equal(response.status, 200);
  assert.ok(Boolean((await response.json()).expires));
}

function organizationPath(organization, finance = false) {
  return `/api/organizations/${organization._id}${finance ? '?view=finance' : ''}`;
}

async function fixture() {
  const [a, b, outsider] = await Organization.create([{ name: 'Företag A' }, { name: 'Företag B' }, { name: 'Företag C' }]);
  const user = await User.create({ email: `test-${randomUUID()}@example.invalid` });
  const [admin, staff] = await Membership.create([
    { organizationId: a._id, userId: user._id, role: 'admin' },
    { organizationId: b._id, userId: user._id, role: 'staff' },
  ]);
  const [from, to, foreign] = await Balance.create([
    { organizationId: a._id, code: 'A-01', quantity: 24, unitValueSek: '15.6084' },
    { organizationId: a._id, code: 'A-02', quantity: 40, unitValueSek: '0.2000' },
    { organizationId: b._id, code: 'A-01', quantity: 72, unitValueSek: '11.2500' },
  ]);
  const scope = { organizationId: a._id, userId: user._id };
  const command = { operationId: randomUUID(), fromId: String(from._id), toId: String(to._id), fromRevision: 1, toRevision: 1, quantity: 6 };
  return { a, b, outsider, user, admin, staff, scope, command, foreign };
}

async function quantities({ scope, command }) {
  return Promise.all([command.fromId, command.toId].map(async (id) => (await readBalance(scope, id)).quantity));
}

test('unika företagsindex, korsreferenser och olika roller för samma inloggade användare', async () => {
  const { a, b, outsider, user, scope, command, foreign } = await fixture();
  await assert.rejects(Balance.create({ organizationId: a._id, code: foreign.code, quantity: 1, unitValueSek: '0.0000' }), { code: 11000 });
  await assert.rejects(Membership.create({ organizationId: a._id, userId: user._id, role: 'staff' }), { code: 11000 });
  assert.equal(await readBalance(scope, foreign._id), null);
  await assert.rejects(moveStock(scope, { ...command, toId: String(foreign._id) }), /balance-not-found/);
  assert.equal((await readBalance({ organizationId: b._id }, foreign._id)).quantity, 72);
  assert.deepEqual(await quantities({ scope, command }), [24, 40]);

  const browser = await signIn(user);
  assert.equal((await browser.request(organizationPath(outsider))).status, 403);
  const admin = await browser.request(organizationPath(a, true));
  assert.equal(admin.status, 200);
  const [adminRow] = await admin.json();
  assert.deepEqual(adminRow, { code: 'A-01', quantity: 24, unitValueSek: '15.6084' });
  assert.equal((await browser.request(organizationPath(b, true))).status, 403);
  const staff = await browser.request(organizationPath(b));
  assert.equal(staff.status, 200);
  assert.deepEqual(await staff.json(), [{ code: 'A-01', quantity: 72 }]);
});

test('en enskild och alla sessioner kan återkallas trots fortsatt giltig Auth.js-token', async () => {
  const { a, user } = await fixture();
  const firstBrowser = await signIn(user);
  const firstGrant = await SessionGrant.findOne({ userId: user._id }).select('_id').lean();
  const secondBrowser = await signIn(user);
  const path = organizationPath(a);
  assert.equal((await firstBrowser.request(path)).status, 200);
  assert.equal((await secondBrowser.request(path)).status, 200);

  await SessionGrant.updateOne({ _id: firstGrant._id }, { revokedAt: new Date() });
  await assertAuthTokenValid(firstBrowser);
  assert.equal((await firstBrowser.request(path)).status, 401);
  assert.equal((await secondBrowser.request(path)).status, 200);

  await SessionGrant.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });
  await assertAuthTokenValid(secondBrowser);
  assert.equal((await secondBrowser.request(path)).status, 401);
});

test('ändrad roll, borttaget medlemskap och inaktiva konton kontrolleras för varje anrop', async () => {
  const { a, b, user, admin } = await fixture();
  const browser = await signIn(user);
  const financePath = organizationPath(a, true);
  assert.equal((await browser.request(financePath)).status, 200);

  await Membership.updateOne({ _id: admin._id }, { role: 'staff' });
  assert.equal((await browser.request(financePath)).status, 403);
  assert.equal((await browser.request(organizationPath(a))).status, 200);
  await Membership.deleteOne({ _id: admin._id });
  assert.equal((await browser.request(organizationPath(a))).status, 403);
  assert.equal((await browser.request(organizationPath(b))).status, 200);

  await Organization.updateOne({ _id: b._id }, { active: false });
  assert.equal((await browser.request(organizationPath(b))).status, 403);
  await Organization.updateOne({ _id: b._id }, { active: true });
  await User.updateOne({ _id: user._id }, { active: false });
  await assertAuthTokenValid(browser);
  assert.equal((await browser.request(organizationPath(b))).status, 401);
});

test('utgången session stoppas före TTL-städning och utloggning återkallar samma session', async () => {
  const { a, user } = await fixture();
  const expired = await signIn(user);
  const grant = await SessionGrant.findOne({ userId: user._id }).select('_id').lean();
  await SessionGrant.updateOne({ _id: grant._id }, { expiresAt: new Date(Date.now() - 1000) });
  await assertAuthTokenValid(expired);
  assert.equal((await expired.request(organizationPath(a))).status, 401);
  assert.ok(Boolean(await SessionGrant.exists({ _id: grant._id })));

  const signedIn = await signIn(user);
  const otherSession = await signIn(user);
  const originalCookie = signedIn.fork();
  const result = await signedIn.request('/api/auth/signout', { csrfToken: await csrf(signedIn), json: 'true' });
  assert.ok(result.ok || result.status === 302);
  await assertAuthTokenValid(originalCookie);
  assert.equal((await originalCookie.request(organizationPath(a))).status, 401);
  assert.equal((await otherSession.request(organizationPath(a))).status, 200);
});

test('fel efter första skrivningen återställer båda saldona, historiken och kvittot', async () => {
  const data = await fixture();
  const { scope, command } = data;
  const operationKey = { organizationId: scope.organizationId, operationId: command.operationId };
  let debited = false;
  await assert.rejects(moveStock(scope, command, { afterDebit() {
    debited = true;
    throw new Error('injected-after-debit');
  } }), /injected-after-debit/);
  assert.ok(debited);
  assert.deepEqual(await quantities(data), [24, 40]);
  assert.equal(await Movement.countDocuments(operationKey), 0);
  assert.equal(await Operation.countDocuments(operationKey), 0);
  assert.equal((await readBalance(scope, command.fromId)).revision, 1);
  assert.equal((await readBalance(scope, command.toId)).revision, 1);

  const receipt = await moveStock(scope, command);
  assert.equal(receipt.source.after, 18);
  assert.equal(receipt.destination.after, 46);
  assert.deepEqual(await quantities(data), [18, 46]);
  assert.equal(await Movement.countDocuments(operationKey), 1);
  assert.equal(await Operation.countDocuments(operationKey), 1);
});

function synchronizeTwoReads() {
  let reads = 0;
  let release;
  const barrier = new Promise((resolve) => { release = resolve; });
  return async () => {
    if (++reads === 2) release();
    await barrier;
  };
}

test('samtidiga omförsök ger samma beständiga kvitto och ändrat innehåll avvisas', async () => {
  const data = await fixture();
  const { scope, command } = data;
  const hooks = { afterRead: synchronizeTwoReads() };
  const [first, second] = await Promise.all([moveStock(scope, command, hooks), moveStock(scope, command, hooks)]);
  assert.deepEqual(first, second);
  await assert.rejects(moveStock(scope, { ...command, quantity: 7 }), /operation-mismatch/);
  assert.deepEqual(await quantities(data), [18, 46]);
  assert.equal(await Movement.countDocuments({ organizationId: scope.organizationId }), 1);

  const independentClient = new mongoose.mongo.MongoClient(databaseUri());
  try {
    const records = independentClient.db().collection(Operation.collection.name);
    const key = { organizationId: scope.organizationId, operationId: command.operationId };
    assert.equal(await records.countDocuments(key), 1);
    const record = await records.findOne(key);
    assert.deepEqual(record.receipt, first);
  } finally {
    await independentClient.close();
  }
});

test('en separat konkurrerande operation med gammal revision kan inte skriva över flytten', async () => {
  const data = await fixture();
  const { scope, command } = data;
  const contender = { ...command, operationId: randomUUID() };
  const hooks = { afterRead: synchronizeTwoReads() };
  const outcomes = await Promise.allSettled([moveStock(scope, command, hooks), moveStock(scope, contender, hooks)]);
  assert.equal(outcomes.filter(({ status }) => status === 'fulfilled').length, 1);
  const loser = outcomes.find(({ status }) => status === 'rejected');
  assert.match(loser.reason.message, /stale-revision/);
  assert.deepEqual(await quantities(data), [18, 46]);
  assert.equal(await Movement.countDocuments({ organizationId: scope.organizationId }), 1);
  assert.equal(await Operation.countDocuments({ organizationId: scope.organizationId }), 1);
});
