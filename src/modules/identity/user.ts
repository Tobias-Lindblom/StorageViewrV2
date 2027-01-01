import 'server-only';

import { Schema } from 'mongoose';
import type { Connection, Model } from 'mongoose';
import { normalizeLoginEmail } from './login-email.ts';
import { isSupportedPasswordHash } from './password.ts';

export const initialSessionVersion = 0;

export function isSessionVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= initialSessionVersion;
}

export function readActiveAccountVersion(user: { active: unknown; sessionVersion?: unknown } | null): number | null {
  if (user?.active !== true) return null;
  if (!Object.hasOwn(user, 'sessionVersion')) return initialSessionVersion;
  return isSessionVersion(user.sessionVersion) ? user.sessionVersion : null;
}

type SignIn = { email: string; emailVerifiedAt: Date; passwordHash: string };
const signInSchema = new Schema<SignIn>({
  email: { type: String, required: true, set: normalizeLoginEmail },
  emailVerifiedAt: { type: Date, required: true },
  passwordHash: { type: String, required: true, validate: isSupportedPasswordHash },
}, { _id: false, strict: 'throw' });

type User = { active: boolean; sessionVersion: number; signIn?: SignIn };
const publicUser = {
  transform(_doc: unknown, result: { signIn?: unknown }) {
    delete result.signIn;
    return result;
  },
};
const userSchema = new Schema<User>({
  active: { type: Boolean, required: true },
  sessionVersion: { type: Number, required: true, default: initialSessionVersion, validate: isSessionVersion },
  signIn: { type: signInSchema, select: false },
}, { collection: 'users', strict: 'throw', toJSON: publicUser, toObject: publicUser });

export const signInEmailIndex = {
  keys: { 'signIn.email': 1 },
  options: {
    name: 'unique_sign_in_email', unique: true, partialFilterExpression: { 'signIn.email': { $type: 'string' } },
  },
} as const;
userSchema.index(signInEmailIndex.keys, signInEmailIndex.options);

export function getUserModel(connection: Connection): Model<User> {
  return (connection.models.User as Model<User> | undefined) ?? connection.model<User>('User', userSchema);
}
