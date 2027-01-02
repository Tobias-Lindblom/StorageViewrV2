import { isDeepStrictEqual } from 'node:util';
import type { Collection } from 'mongoose';
import { readDatabaseConfig, DatabaseConfigurationError } from '../src/infrastructure/database/config.ts';
import { connectDatabase, closeDatabase, DatabaseError } from '../src/infrastructure/database/connection.ts';
import { firstSignInProofIndexes, getFirstSignInProofs } from '../src/modules/identity/first-sign-in.ts';
import { getUserModel, signInEmailIndex } from '../src/modules/identity/user.ts';
import { getSessionGrantModel, sessionGrantIndexes } from '../src/modules/identity/session-grant.ts';
import { getOrganizationModels, membershipIndex } from '../src/modules/organizations/models.ts';
import { getPilotCollections, pilotAssignmentIndex, pilotIdentityIndex, pilotOperationIndex, pilotQueueIndex } from '../src/modules/pilot/storage.ts';

async function ensureIndex(
  collection: Pick<Collection, 'createIndex' | 'indexes'>,
  keys: Record<string, 1>,
  options: { name: string; unique?: boolean; expireAfterSeconds?: number; partialFilterExpression?: Record<string, unknown> },
) {
  await collection.createIndex(keys, options);
  const index = (await collection.indexes()).find(({ name }) => name === options.name);
  if (!index || (index.unique === true) !== (options.unique === true) || index.sparse || index.collation ||
      !isDeepStrictEqual(index.partialFilterExpression, options.partialFilterExpression) ||
      index.expireAfterSeconds !== options.expireAfterSeconds ||
      JSON.stringify(Object.entries(index.key)) !== JSON.stringify(Object.entries(keys))) {
    throw new Error('incompatible-index');
  }
}

async function main() {
  const [flag, target, ...rest] = process.argv.slice(2);
  if (flag !== '--database' || !target || rest.length > 0) {
    throw new DatabaseConfigurationError('Ange mål med npm run db:indexes -- --database <testdatabas>.');
  }
  const config = readDatabaseConfig();
  const localUri = /^mongodb:\/\/127\.0\.0\.1:\d+\/\?directConnection=true(?:&replicaSet=[\w-]+)?$/u;
  if (target !== config.name || !target.startsWith('storageviewr_2b_') || !localUri.test(config.uri)) {
    throw new DatabaseConfigurationError('Ange samma lokala testdatabas i --database och MONGODB_DB. Se README för tillåtna testmål.');
  }

  const connection = await connectDatabase();
  const User = getUserModel(connection);
  const SessionGrant = getSessionGrantModel(connection);
  const firstSignInProofs = getFirstSignInProofs(connection);
  const pilot = getPilotCollections(connection);
  const { Organization, Membership } = getOrganizationModels(connection);
  try {
    await ensureIndex(Membership.collection, membershipIndex.keys, membershipIndex.options);
    for (const { keys, options } of sessionGrantIndexes) await ensureIndex(SessionGrant.collection, keys, options);
    await ensureIndex(User.collection, signInEmailIndex.keys, signInEmailIndex.options);
    for (const { keys, options } of firstSignInProofIndexes) await ensureIndex(firstSignInProofs, keys, options);
    await ensureIndex(pilot.identities, pilotIdentityIndex.keys, pilotIdentityIndex.options);
    await ensureIndex(pilot.assignments, pilotAssignmentIndex.keys, pilotAssignmentIndex.options);
    for (const { keys, options } of [pilotOperationIndex, pilotQueueIndex]) await ensureIndex(pilot.applications, keys, options);
    await Organization.createCollection();
    console.log('Samlingar och det unika medlemsindexet är verifierade. Sessions-, inloggnings-, bevis- och pilotindex är verifierade.');
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined;
    if (code === 11000) {
      throw new DatabaseError('Befintliga dubbletter hindrar medlemsindexet, sessionsindexen, inloggningsindexet, bevisindexen eller pilotindexen. Granska dubbletterna innan du kör kommandot igen.');
    }
    if (code === 85 || code === 86 || (error instanceof Error && error.message === 'incompatible-index')) {
      throw new DatabaseError('En oförenlig indexdefinition hindrar medlemsindexet, sessionsindexen, inloggningsindexet, bevisindexen eller pilotindexen. Granska befintliga index innan du kör kommandot igen.');
    }
    throw new DatabaseError('Det gick inte att skapa eller verifiera databasens index. Kontrollera databasens behörigheter och tillgänglighet.');
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof DatabaseConfigurationError || error instanceof DatabaseError
    ? error.message : 'Indexkommandot misslyckades.');
  process.exitCode = 1;
} finally {
  try {
    await closeDatabase();
  } catch {
    console.error('Det gick inte att stänga databasanslutningen.');
    process.exitCode = 1;
  }
}
