import 'server-only';

import { Schema } from 'mongoose';
import type { Connection, Model } from 'mongoose';

export const initialSessionVersion = 0;

export function isSessionVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= initialSessionVersion;
}

type User = { active: boolean; sessionVersion: number };
const userSchema = new Schema<User>({
  active: { type: Boolean, required: true },
  sessionVersion: { type: Number, required: true, default: initialSessionVersion, validate: isSessionVersion },
}, { collection: 'users', strict: 'throw' });

export function getUserModel(connection: Connection): Model<User> {
  return (connection.models.User as Model<User> | undefined) ?? connection.model<User>('User', userSchema);
}
