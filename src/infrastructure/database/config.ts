import 'server-only';

export type DatabaseConfig = { uri: string; name: string };

export class DatabaseConfigurationError extends Error {}

export function readDatabaseConfig(): DatabaseConfig {
  const uri = process.env.MONGODB_URI;
  const name = process.env.MONGODB_DB;
  if (!uri || !/^mongodb(?:\+srv)?:\/\/[^\s]+$/u.test(uri)) {
    throw new DatabaseConfigurationError('Ange en giltig MongoDB-adress i MONGODB_URI.');
  }
  if (!name || Buffer.byteLength(name) > 63 || /[\s/\\."$*<>:|?\u0000]/u.test(name) ||
    ['admin', 'config', 'local'].includes(name.toLowerCase())) {
    throw new DatabaseConfigurationError('Ange namnet på applikationens databas i MONGODB_DB.');
  }
  return { uri, name };
}
