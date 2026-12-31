import 'server-only';

import { Schema } from 'mongoose';
import type { Connection, Model, Types } from 'mongoose';
import { isSessionVersion } from './user.ts';

type SessionGrant = {
  userId: Types.ObjectId;
  sessionDigest: string;
  sessionVersion: number;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
};

const grantSchema = new Schema<SessionGrant>({
  userId: { type: Schema.Types.ObjectId, required: true },
  sessionDigest: { type: String, required: true, match: /^[a-f0-9]{64}$/u },
  sessionVersion: { type: Number, required: true, validate: isSessionVersion },
  createdAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
}, { collection: 'session_grants', strict: 'throw' });

export const sessionGrantIndexes = [
  { keys: { sessionDigest: 1 }, options: { name: 'unique_session_digest', unique: true } },
  { keys: { userId: 1 }, options: { name: 'session_grants_by_user' } },
  { keys: { expiresAt: 1 }, options: { name: 'session_grants_expiry', expireAfterSeconds: 0 } },
] as const;

for (const { keys, options } of sessionGrantIndexes) grantSchema.index(keys, options);

export function getSessionGrantModel(connection: Connection): Model<SessionGrant> {
  return (connection.models.SessionGrant as Model<SessionGrant> | undefined) ??
    connection.model<SessionGrant>('SessionGrant', grantSchema);
}
