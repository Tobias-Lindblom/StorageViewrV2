import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';
import mongoose, { Types } from 'mongoose';
import type { UpdateQuery } from 'mongoose';
import { DatabaseConfigurationError } from '../../src/infrastructure/database/config.ts';
import { closeDatabase, connectDatabase, DatabaseError } from '../../src/infrastructure/database/connection.ts';
import { getFirstSignInProofs } from '../../src/modules/identity/first-sign-in.ts';
import { hashLoginPassword } from '../../src/modules/identity/password.ts';
import { getUserModel, signInEmailIndex } from '../../src/modules/identity/user.ts';
import { getPilotCollections, pilotOperationIndex } from '../../src/modules/pilot/storage.ts';
import { lookupActiveMembership } from '../../src/modules/organizations/lookup-membership.ts';
import { getOrganizationModels, membershipIndex } from '../../src/modules/organizations/models.ts';
import type { MembershipRole } from '../../src/modules/organizations/models.ts';

const runFile = promisify(execFile);
const indexScript = fileURLToPath(new URL('../../scripts/db-indexes.ts', import.meta.url));
const uri = process.env.MONGODB_URI;
const database = process.env.MONGODB_DB;
if (database !== 'storageviewr_2b_membership' ||
    !uri || !/^mongodb:\/\/127\.0\.0\.1:\d+\/\?directConnection=true&replicaSet=storageviewr_2b$/u.test(uri)) {
  throw new Error('Starta integrationstesterna via npm run test:db.');
}
const client = new mongoose.mongo.MongoClient(uri);

function runIndexes(name: string, target = name) {
  return runFile(process.execPath, ['--conditions=react-server', indexScript, '--database', target], {
    env: { ...process.env, MONGODB_DB: name },
    windowsHide: true,
  });
}

before(async () => {
  await client.connect();
  const connection = await connectDatabase();
  getUserModel(connection);
  getOrganizationModels(connection);
  const missing = await lookupActiveMembership({ userId: new Types.ObjectId().toHexString() }, new Types.ObjectId().toHexString());
  assert.equal(missing, null);
  assert.deepEqual(await client.db(database).listCollections().toArray(), []);
  await runIndexes(database);
});

after(async () => {
  await closeDatabase();
  await client.close();
});

async function fixture(roleInCompanyB: MembershipRole = 'staff') {
  const connection = await connectDatabase();
  const User = getUserModel(connection);
  const { Organization, Membership } = getOrganizationModels(connection);
  const person = await User.create({ active: true });
  const [a, b, c] = await Organization.create(['Företag A', 'Företag B', 'Företag C']
    .map((name) => ({ name, active: true })));
  const pairA = { userId: person._id, organizationId: a._id };
  const pairB = { userId: person._id, organizationId: b._id };
  await Membership.create([
    { ...pairA, active: true, role: 'admin' },
    { ...pairB, active: true, role: roleInCompanyB },
  ]);
  const actor = { userId: person._id.toHexString() };
  return { User, Organization, Membership, person, a, b, c, pairA, pairB, actor };
}

test('admin i A och staff i B, utan automatiskt medlemskap i C', async () => {
  const { actor, a, b, c } = await fixture();
  assert.deepEqual(await lookupActiveMembership(actor, a.id), { userId: actor.userId, organizationId: a.id, role: 'admin' });
  assert.deepEqual(await lookupActiveMembership(actor, b.id), { userId: actor.userId, organizationId: b.id, role: 'staff' });
  assert.equal(await lookupActiveMembership(actor, c.id), null);
});

test('uppslag väljer rätt användare i företaget och ignorerar klientangiven roll', async () => {
  const { User, Membership, actor, a, b } = await fixture();
  const second = await User.create({ active: true });
  const foreign = await User.create({ active: true });
  await Membership.create([
    { userId: second._id, organizationId: a._id, active: true, role: 'staff' },
    { userId: foreign._id, organizationId: b._id, active: true, role: 'admin' },
  ]);
  const spoofedRole = { userId: second.id, role: 'admin' };
  assert.equal((await lookupActiveMembership(spoofedRole, a.id))?.role, 'staff');
  assert.equal((await lookupActiveMembership(actor, a.id))?.role, 'admin');
  assert.equal(await lookupActiveMembership({ userId: foreign.id }, a.id), null);
  assert.equal(await lookupActiveMembership(spoofedRole, b.id), null);
});

test('inaktivering och borttagning gäller enbart berört företag och består i en ny klient', async () => {
  const { Membership, actor, a, b, pairA, pairB } = await fixture();
  const original = await connectDatabase();
  await Membership.updateOne(pairA, { active: false });
  assert.equal(await lookupActiveMembership(actor, a.id), null);
  assert.equal((await lookupActiveMembership(actor, b.id))?.role, 'staff');

  await closeDatabase();
  const fresh = await connectDatabase();
  assert.notEqual(fresh.getClient(), original.getClient());
  assert.equal(await lookupActiveMembership(actor, a.id), null);
  assert.equal((await lookupActiveMembership(actor, b.id))?.role, 'staff');

  await getOrganizationModels(fresh).Membership.updateOne(pairA, { active: true });
  await getOrganizationModels(fresh).Membership.deleteOne(pairB);
  assert.equal((await lookupActiveMembership(actor, a.id))?.role, 'admin');
  assert.equal(await lookupActiveMembership(actor, b.id), null);
});

test('nästa uppslag läser en ändrad roll från samma anslutning', async () => {
  const { Membership, actor, a, pairA, pairB } = await fixture('admin');
  const connection = await connectDatabase();
  const otherMembership = await Membership.findOne(pairB).lean().orFail().exec();
  assert.equal((await lookupActiveMembership(actor, a.id))?.role, 'admin');
  await Membership.updateOne(pairA, { role: 'staff' });
  assert.equal((await lookupActiveMembership(actor, a.id))?.role, 'staff');
  assert.deepEqual(await Membership.findOne(pairB).lean().exec(), otherMembership);
  assert.equal(await connectDatabase(), connection);
});

test('ogiltig roll vid uppdatering ska avvisas och tidigare roll bevaras', async () => {
  const { Membership, actor, a, pairA } = await fixture();
  const invalid = 'owner' as MembershipRole;
  await assert.rejects(Membership.updateOne(pairA, { $set: { role: invalid } }).exec(), { name: 'ValidationError' });
  assert.equal((await lookupActiveMembership(actor, a.id))?.role, 'admin');
});

test('en uppdatering ska inte kunna radera obligatorisk medlemsstatus', async () => {
  const { Membership, actor, a, pairA } = await fixture();
  await assert.rejects(Membership.updateOne(pairA, { $unset: { active: 1 } }).exec(), { name: 'ValidationError' });
  assert.equal((await lookupActiveMembership(actor, a.id))?.role, 'admin');
});

for (const method of ['findOneAndUpdate', 'updateMany'] as const) {
  test(`${method} avvisar ogiltiga ändringar och sparar en giltig roll för rätt företag`, async () => {
    const { Membership, actor, a, pairA, pairB } = await fixture('admin');
    const updateMembership = (update: UpdateQuery<{ role: MembershipRole; active: boolean }>) => {
      if (method === 'findOneAndUpdate') return Membership.findOneAndUpdate(pairA, update).exec();
      return Membership.updateMany(pairA, update).exec();
    };
    const otherMembership = await Membership.findOne(pairB).lean().orFail().exec();
    const invalid = 'owner' as MembershipRole;
    await assert.rejects(updateMembership({ $set: { role: invalid } }), { name: 'ValidationError' });
    await assert.rejects(updateMembership({ $unset: { active: 1 } }), { name: 'ValidationError' });
    assert.equal((await lookupActiveMembership(actor, a.id))?.role, 'admin');

    await updateMembership({ $set: { role: 'staff' } });
    assert.equal((await lookupActiveMembership(actor, a.id))?.role, 'staff');
    assert.deepEqual(await Membership.findOne(pairB).lean().exec(), otherMembership);
  });
}

test('inaktiv eller borttagen användare och organisation nekas trots kvarvarande medlemskap', async () => {
  const { User, Organization, Membership, person, actor, a, b, pairA, pairB } = await fixture();
  await Organization.updateOne({ _id: a._id }, { active: false });
  assert.equal(await lookupActiveMembership(actor, a.id), null);
  assert.equal((await lookupActiveMembership(actor, b.id))?.role, 'staff');
  await Organization.deleteOne({ _id: a._id });
  assert.ok(await Membership.exists(pairA));
  assert.equal(await lookupActiveMembership(actor, a.id), null);

  await User.updateOne({ _id: person._id }, { active: false });
  assert.equal(await lookupActiveMembership(actor, b.id), null);
  await User.deleteOne({ _id: person._id });
  assert.ok(await Membership.exists(pairB));
  assert.equal(await lookupActiveMembership(actor, b.id), null);
});

test('indexet släpper igenom en samtidig insättning och gäller även inaktiva rader', async () => {
  const { Membership, person, c, b } = await fixture();
  const pair = { userId: person._id, organizationId: c._id };
  const membership = { ...pair, active: true, role: 'staff' as const };
  const results = await Promise.allSettled([Membership.create(membership), Membership.create(membership)]);
  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
  const rejected = results.find(({ status }) => status === 'rejected');
  assert.ok(rejected && rejected.status === 'rejected');
  assert.equal(rejected.reason.code, 11000);
  assert.equal(await Membership.countDocuments(pair), 1);
  assert.equal(await Membership.countDocuments({ userId: person._id, organizationId: b._id }), 1);

  await Membership.updateOne(pair, { active: false });
  await assert.rejects(Membership.create(membership), { code: 11000 });
  assert.equal(await Membership.countDocuments({ ...pair, active: false }), 1);
});

test('modellerna avvisar saknade obligatoriska fält, felaktiga id:n och okänd roll', async () => {
  const connection = await connectDatabase();
  const User = getUserModel(connection);
  const { Organization, Membership } = getOrganizationModels(connection);
  const id = new Types.ObjectId();
  await assert.rejects(User.create({}), { name: 'ValidationError' });
  await assert.rejects(Organization.create({ name: '  ', active: true }), { name: 'ValidationError' });
  await assert.rejects(Organization.create({ name: 'Företag' }), { name: 'ValidationError' });
  await assert.rejects(Membership.create({ userId: id, role: 'admin', active: true }), { name: 'ValidationError' });
  await assert.rejects(Membership.create({ organizationId: id, role: 'admin', active: true }), { name: 'ValidationError' });
  await assert.rejects(Membership.create({ organizationId: id, userId: id, role: 'admin' }), { name: 'ValidationError' });
  await assert.rejects(Membership.create({ organizationId: id, userId: id, active: true }), { name: 'ValidationError' });
  await assert.rejects(Membership.create({ organizationId: 'fel', userId: id, role: 'admin', active: true }), { name: 'ValidationError' });
  await assert.rejects(Membership.create({ organizationId: id, userId: id, role: 'owner' as MembershipRole, active: true }), { name: 'ValidationError' });
  assert.equal(await Membership.countDocuments({ $or: [{ userId: id }, { organizationId: id }] }), 0);
});

test('uppslaget nekar ogiltiga id:n före databasåtkomst och okänd sparad roll', async () => {
  const { actor, a, pairA, pairB, b } = await fixture();
  await client.db(database).collection('memberships').updateOne(pairA, { $set: { role: 'owner' } });
  await client.db(database).collection('memberships').updateOne(pairB, { $set: { active: [true] } });
  assert.equal(await lookupActiveMembership(actor, a.id), null);
  assert.equal(await lookupActiveMembership(actor, b.id), null);

  await closeDatabase();
  delete process.env.MONGODB_URI;
  try {
    assert.equal(await lookupActiveMembership(actor, 'ogiltigt'), null);
    assert.equal(await lookupActiveMembership({ userId: 'ogiltigt' }, a.id), null);
    await assert.rejects(lookupActiveMembership(actor, a.id), DatabaseConfigurationError);
  } finally {
    process.env.MONGODB_URI = uri;
  }
});

test('ogiltig databasadress och saknat databasnamn ger konfigurationsfel utan anslutningsuppgifter', async () => {
  await closeDatabase();
  const actor = { userId: new Types.ObjectId().toHexString() };
  const organizationId = new Types.ObjectId().toHexString();
  process.env.MONGODB_URI = 'mongodb://fixture_private:fixture_private@';
  try {
    await assert.rejects(lookupActiveMembership(actor, organizationId), (error) =>
      error instanceof DatabaseConfigurationError && !error.message.includes('fixture_private'));
    process.env.MONGODB_URI = uri;
    delete process.env.MONGODB_DB;
    await assert.rejects(lookupActiveMembership(actor, organizationId), /MONGODB_DB/);
  } finally {
    process.env.MONGODB_URI = uri;
    process.env.MONGODB_DB = database;
  }
});

test('indexkommandot skapar samlingar och verifierar unikt index i rätt fältordning', async () => {
  const name = 'storageviewr_2b_indexes';
  const db = client.db(name);
  const first = await runIndexes(name);
  assert.match(first.stdout, /medlemsindexet är verifierade/);
  const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map(({ name }) => name).sort();
  assert.deepEqual(names, [
    'first_sign_in_proofs', 'memberships', 'organizations', 'pilot_applications',
    'pilot_assignments', 'pilot_identities', 'session_grants', 'users',
  ]);
  const memberships = db.collection('memberships');
  const found = (await memberships.indexes()).find(({ name }) => name === membershipIndex.options.name);
  assert.deepEqual(Object.entries(found?.key ?? {}), [['organizationId', 1], ['userId', 1]]);
  assert.equal(found?.unique, true);

  await memberships.createIndex({ role: 1 }, { name: 'fixture_role' });
  await memberships.insertOne({ organizationId: new Types.ObjectId(), userId: new Types.ObjectId(), role: 'staff', active: true });
  const before = await memberships.find().toArray();
  const indexes = await memberships.indexes();
  await runIndexes(name);
  assert.deepEqual(await memberships.find().toArray(), before);
  assert.deepEqual(await memberships.indexes(), indexes);
});

test('bevisindex skyddar unik digest och bevarar bevis och index vid omkörning', async () => {
  const proofs = getFirstSignInProofs(await connectDatabase());
  const indexes = await proofs.indexes();
  const digest = indexes.find(({ name }) => name === 'unique_first_sign_in_proof_digest');
  const expiry = indexes.find(({ name }) => name === 'first_sign_in_proofs_expiry');
  assert.deepEqual(digest?.key, { proofDigest: 1 });
  assert.equal(digest?.unique, true);
  assert.deepEqual(expiry?.key, { expiresAt: 1 });
  assert.equal(expiry?.expireAfterSeconds, 0);

  const verifiedAt = new Date();
  const proof = {
    _id: new Types.ObjectId(), userId: new Types.ObjectId(), sessionVersion: 0,
    purpose: 'first-sign-in' as const, email: 'lager@example.test', verifiedAt,
    expiresAt: new Date(verifiedAt.getTime() + 600000), revokedAt: null, consumedAt: null,
    contextDigest: randomBytes(32).toString('hex'), proofDigest: randomBytes(32).toString('hex'),
  };
  await proofs.insertOne(proof);
  await assert.rejects(proofs.insertOne({ ...proof, _id: new Types.ObjectId() }), { code: 11000 });
  await runIndexes(database);
  await runIndexes(database);
  assert.deepEqual(await proofs.indexes(), indexes);
  assert.ok(isDeepStrictEqual(await proofs.findOne({ _id: proof._id }), proof), 'Indexsteget ändrade beviset.');
});

test('pilotindex stödjer bunden inskickning och kö och omkörning bevarar data och index', async () => {
  const { identities, assignments, applications } = getPilotCollections(await connectDatabase());
  const identityIndexes = await identities.indexes();
  const identity = identityIndexes.find(({ name }) => name === 'unique_pilot_context_digest');
  const assignmentIndexes = await assignments.indexes();
  const assignment = assignmentIndexes.find(({ name }) => name === 'unique_pilot_assignment_user');
  const indexes = await applications.indexes();
  const operation = indexes.find(({ name }) => name === 'unique_pilot_identity_operation');
  const queue = indexes.find(({ name }) => name === 'pilot_pending_queue');
  assert.deepEqual(identity?.key, { contextDigest: 1 });
  assert.equal(identity?.unique, true);
  assert.deepEqual(assignment?.key, { userId: 1 });
  assert.equal(assignment?.unique, true);
  assert.deepEqual(Object.entries(operation?.key ?? {}), [['identityId', 1], ['operationId', 1]]);
  assert.equal(operation?.unique, true);
  assert.deepEqual(Object.entries(queue?.key ?? {}), [['status', 1], ['submittedAt', 1], ['_id', 1]]);
  assert.ok(queue && queue.unique !== true);
  const sample = {
    _id: new Types.ObjectId(), identityId: new Types.ObjectId(), applicantAccountId: null,
    operationId: randomBytes(16).toString('hex'), name: 'Fiktiv person', companyName: 'Fiktivt bolag', email: 'pilot@example.test',
    status: 'pending' as const, submittedAt: new Date(), version: 0, usedAt: null,
  };
  await applications.insertOne(sample);
  await assert.rejects(applications.insertOne({ ...sample, _id: new Types.ObjectId() }), { code: 11000 });
  await applications.insertOne({ ...sample, _id: new Types.ObjectId(), identityId: new Types.ObjectId() });
  await runIndexes(database);
  await runIndexes(database);
  assert.deepEqual(await applications.indexes(), indexes);
  assert.deepEqual(await identities.indexes(), identityIndexes);
  assert.deepEqual(await assignments.indexes(), assignmentIndexes);
  assert.ok(isDeepStrictEqual(await applications.findOne({ _id: sample._id }), sample));
});

test('oförenligt pilotindex lämnas orört tillsammans med sina poster', async () => {
  const name = 'storageviewr_2b_pilot_index_conflict';
  const applications = client.db(name).collection('pilot_applications');
  await applications.createIndex(pilotOperationIndex.keys, { name: pilotOperationIndex.options.name });
  await applications.insertOne({ identityId: new Types.ObjectId(), operationId: randomBytes(16).toString('hex') });
  const indexes = await applications.indexes();
  const data = await applications.find().toArray();
  await assert.rejects(runIndexes(name), /oförenlig indexdefinition hindrar .*pilotindexen/);
  assert.deepEqual(await applications.indexes(), indexes);
  assert.ok(isDeepStrictEqual(await applications.find().toArray(), data));
});

test('indexkommandot avvisar fel mål och bevarar dubbletter som hindrar indexet', async () => {
  const name = 'storageviewr_2b_duplicates';
  const db = client.db(name);
  await assert.rejects(runIndexes(name, 'storageviewr_2b_wrong_target'), /Ange samma lokala testdatabas/);
  assert.deepEqual(await db.listCollections().toArray(), []);

  const collection = db.collection('memberships');
  const pair = { organizationId: new Types.ObjectId(), userId: new Types.ObjectId() };
  await collection.insertMany([{ ...pair, active: true, role: 'admin' }, { ...pair, active: false, role: 'staff' }]);
  const original = await collection.find().sort({ _id: 1 }).toArray();
  await assert.rejects(runIndexes(name), /dubbletter hindrar medlemsindexet/);
  assert.deepEqual(await collection.find().sort({ _id: 1 }).toArray(), original);
  assert.equal((await collection.indexes()).length, 1);
});

test('oförenlig indexdefinition lämnas orörd och ger felstatus', async () => {
  const name = 'storageviewr_2b_indexconflict';
  const membership = client.db(name).collection('memberships');
  await membership.createIndex({ userId: 1, organizationId: 1 }, { name: membershipIndex.options.name });
  await membership.insertOne({ organizationId: new Types.ObjectId(), userId: new Types.ObjectId(), active: true, role: 'staff' });
  const before = await membership.indexes();
  const data = await membership.find().toArray();
  await assert.rejects(runIndexes(name), /oförenlig indexdefinition hindrar medlemsindexet/);
  assert.deepEqual(await membership.indexes(), before);
  assert.deepEqual(await membership.find().toArray(), data);
});

test('partiellt inloggningsindex tillåter äldre konton men reserverar en normaliserad adress även för inaktiva konton', async () => {
  const User = getUserModel(await connectDatabase());
  const email = 'lager.vast+prov@example.test';
  const signIn = { email, emailVerifiedAt: new Date(), passwordHash: await hashLoginPassword(randomBytes(24).toString('base64url')) };
  const collection = client.db(database).collection('users');
  const legacyIds = [new Types.ObjectId(), new Types.ObjectId()];
  await collection.insertMany(legacyIds.map((_id) => ({ _id, active: true })));
  assert.equal(await User.countDocuments({ _id: { $in: legacyIds }, signIn: { $exists: false } }), 2);

  const created = await Promise.allSettled([
    User.create({ active: true, signIn }),
    User.create({ active: false, signIn: { ...signIn, email: `  ${email.toUpperCase()} \n` } }),
  ]);
  const winner = created.find((result) => result.status === 'fulfilled');
  const rejected = created.find((result) => result.status === 'rejected');
  assert.ok(winner && rejected && rejected.reason?.code === 11000, 'Exakt en samtidig skrivning ska nekas av MongoDB.');
  const { _id } = winner.value;
  assert.equal(await collection.countDocuments({ 'signIn.email': email }), 1);
  assert.equal(winner.value.toJSON().signIn, undefined);
  assert.equal(winner.value.toObject().signIn, undefined);
  assert.equal((await User.findById(_id).lean().exec())?.signIn, undefined);
  assert.equal((await User.findById(_id).exec())?.signIn, undefined);
  const explicitlySelected = await User.findById(_id).select('+signIn').orFail().exec();
  assert.ok(explicitlySelected.signIn?.passwordHash === signIn.passwordHash, 'Verifieringsunderlaget gick inte att läsa explicit.');
  assert.equal(explicitlySelected.toJSON().signIn, undefined);
  assert.equal(explicitlySelected.toObject().signIn, undefined);
  await User.updateOne({ _id }, { $set: { active: false } }).exec();
  await assert.rejects(User.create({ active: true, signIn }), { code: 11000 });

  const indexes = await collection.indexes();
  const found = indexes.find(({ name }) => name === signInEmailIndex.options.name);
  assert.deepEqual(found?.key, { 'signIn.email': 1 });
  assert.equal(found?.unique, true);
  assert.deepEqual(found?.partialFilterExpression, { 'signIn.email': { $type: 'string' } });
  const saved = await collection.find().sort({ _id: 1 }).toArray();
  await runIndexes(database);
  await runIndexes(database);
  assert.deepEqual(await collection.indexes(), indexes);
  assert.ok(isDeepStrictEqual(await collection.find().sort({ _id: 1 }).toArray(), saved), 'Indexsteget ändrade kontona.');
});

for (const conflict of ['duplicates', 'filter'] as const) {
  test(`indexkommandot bevarar inloggningsuppgifter vid konflikt (${conflict === 'duplicates' ? 'dubbletter' : 'annat filter'})`, async () => {
    const name = `storageviewr_2b_email_${conflict}`;
    const collection = client.db(name).collection('users');
    const signIn = { email: 'lager@example.test', emailVerifiedAt: new Date(), passwordHash: await hashLoginPassword(randomBytes(24).toString('base64url')) };
    if (conflict === 'filter') {
      await collection.createIndex(signInEmailIndex.keys, {
        ...signInEmailIndex.options, partialFilterExpression: { 'signIn.email': { $exists: true } },
      });
    }
    await collection.insertOne({ active: true, signIn });
    if (conflict === 'duplicates') await collection.insertOne({ active: false, signIn });
    const indexes = await collection.indexes();
    const saved = await collection.find().sort({ _id: 1 }).toArray();
    await assert.rejects(runIndexes(name), conflict === 'duplicates'
      ? /dubbletter hindrar .*inloggningsindexet/ : /oförenlig indexdefinition hindrar .*inloggningsindexet/);
    assert.deepEqual(await collection.indexes(), indexes);
    assert.ok(isDeepStrictEqual(await collection.find().sort({ _id: 1 }).toArray(), saved), 'Konflikten ändrade kontona.');
  });
}

test('samtidig och upprepad initiering återanvänder anslutningslöfte, anslutning och modeller', async () => {
  await closeDatabase();
  const first = connectDatabase();
  const second = connectDatabase();
  assert.equal(first, second);
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, b);
  assert.equal(await connectDatabase(), a);
  assert.equal(getUserModel(a), getUserModel(b));
  assert.equal(getOrganizationModels(a).Membership, getOrganizationModels(b).Membership);
});

test('kontrollerat anslutningsfel skiljs från nekad åtkomst och ett nytt försök fungerar', async () => {
  const { actor, a, c } = await fixture();
  await closeDatabase();
  process.env.MONGODB_URI = uri.replace('mongodb://', 'mongodb://fixture_invalid:fixture_invalid@');
  try {
    await assert.rejects(lookupActiveMembership(actor, a.id), (error) =>
      error instanceof DatabaseError && !error.message.includes('fixture_invalid'));
  } finally {
    process.env.MONGODB_URI = uri;
  }
  assert.equal((await lookupActiveMembership(actor, a.id))?.role, 'admin');
  assert.equal(await lookupActiveMembership(actor, c.id), null);
});
