import mongoose from 'mongoose';

export const databaseName = 'storageviewr_2a_spike';
export const replicaName = 'storageviewr_2a';

export function databaseUri() {
  const port = Number(process.env.STORAGEVIEWR_SPIKE_DB_PORT);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Starta prövningen via npm test.');
  return `mongodb://127.0.0.1:${port}/${databaseName}?replicaSet=${replicaName}`;
}

const cache = globalThis.storageViewrSpikeDatabase ??= { promise: undefined };

export function connect() {
  cache.promise ??= mongoose.connect(databaseUri(), {
    autoCreate: false,
    autoIndex: false,
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 3000,
  }).then(({ connection }) => connection).catch((error) => {
    cache.promise = undefined;
    throw error;
  });
  return cache.promise;
}

export async function disconnect() {
  cache.promise = undefined;
  await mongoose.disconnect();
}

const { Schema } = mongoose;
const objectId = { type: Schema.Types.ObjectId, required: true };
const active = { type: Boolean, default: true, required: true };
const model = (name, schema) => mongoose.models[name] ?? mongoose.model(name, schema);

export const User = model('User', new Schema({
  email: { type: String, required: true, unique: true },
  active,
}));

export const Organization = model('Organization', new Schema({
  name: { type: String, required: true },
  active,
}));

const membershipSchema = new Schema({
  organizationId: objectId,
  userId: objectId,
  active,
  role: { type: String, enum: ['staff', 'admin'], required: true },
});
membershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });
export const Membership = model('Membership', membershipSchema);

const grantSchema = new Schema({
  userId: { ...objectId, index: true },
  sessionDigest: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
});
grantSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const SessionGrant = model('SessionGrant', grantSchema);

const balanceSchema = new Schema({
  organizationId: objectId,
  code: { type: String, required: true },
  quantity: { type: Number, required: true },
  revision: { type: Number, required: true, default: 1 },
  unitValueSek: { type: Schema.Types.Decimal128, required: true },
});
balanceSchema.index({ organizationId: 1, code: 1 }, { unique: true });
export const Balance = model('Balance', balanceSchema);

export const Movement = model('Movement', new Schema({
  organizationId: objectId,
  userId: objectId,
  operationId: { type: String, required: true },
  receipt: { type: Schema.Types.Mixed, required: true },
}));

const operationSchema = new Schema({
  organizationId: objectId,
  userId: objectId,
  operationId: { type: String, required: true },
  command: { type: Schema.Types.Mixed, required: true },
  receipt: { type: Schema.Types.Mixed, required: true },
});
operationSchema.index({ organizationId: 1, operationId: 1 }, { unique: true });
export const Operation = model('Operation', operationSchema);

export async function createIndexes() {
  await connect();
  await Promise.all([User, Organization, Membership, SessionGrant, Balance, Movement, Operation].map(async (collection) => {
    await collection.createCollection();
    await collection.createIndexes();
  }));
}
