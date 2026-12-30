import 'server-only';

import mongoose from 'mongoose';
import type { Connection } from 'mongoose';
import { DatabaseConfigurationError, readDatabaseConfig } from './config.ts';
import type { DatabaseConfig } from './config.ts';

export class DatabaseError extends Error {}

type Entry = { config: DatabaseConfig; connection: Connection; ready: Promise<Connection> };
const runtime = globalThis as typeof globalThis & { storageViewrDatabase?: Entry };

export function connectDatabase(): Promise<Connection> {
  const config = readDatabaseConfig();
  const existing = runtime.storageViewrDatabase;
  if (existing) {
    if (existing.config.uri !== config.uri || existing.config.name !== config.name) {
      throw new DatabaseConfigurationError('Stäng databasanslutningen innan databasens inställningar ändras.');
    }
    return existing.ready;
  }

  const connection = mongoose.createConnection(config.uri, {
    dbName: config.name,
    autoCreate: false,
    autoIndex: false,
    bufferCommands: false,
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 3000,
    waitQueueTimeoutMS: 3000,
  });
  const ready = connection.asPromise().catch(async (error: unknown) => {
    if (runtime.storageViewrDatabase?.connection === connection) runtime.storageViewrDatabase = undefined;
    await connection.destroy().catch(() => undefined);
    if (error instanceof Error && (error.name === 'MongoParseError' || error.name === 'MongoInvalidArgumentError')) {
      throw new DatabaseConfigurationError('Kontrollera formatet på MONGODB_URI och MONGODB_DB.');
    }
    throw new DatabaseError('Det gick inte att ansluta till MongoDB. Kontrollera adress, åtkomst och nätverk.');
  });
  runtime.storageViewrDatabase = { config, connection, ready };
  return ready;
}

export async function closeDatabase() {
  const entry = runtime.storageViewrDatabase;
  if (!entry) return;
  await entry.connection.destroy();
  if (runtime.storageViewrDatabase === entry) runtime.storageViewrDatabase = undefined;
}
