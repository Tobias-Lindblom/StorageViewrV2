import 'server-only';

import { createHash, randomBytes } from 'node:crypto';
import { isObjectIdOrHexString, Types } from 'mongoose';
import { connectDatabase, DatabaseError } from '../../infrastructure/database/connection.ts';
import { getSessionGrantModel } from './session-grant.ts';
import { getUserModel, initialSessionVersion, isSessionVersion } from './user.ts';

export const sessionLifetimeSeconds = 15 * 60;
export type VerifiedSignIn = { readonly id: string; readonly sessionVersion: number };
export type SessionIdentity = { sub: string; sessionId: string; sessionVersion: number };

function validUserId(id: unknown): id is string {
  return typeof id === 'string' && isObjectIdOrHexString(id);
}

export function hasSessionIdentity(token: Record<string, unknown> | null | undefined): token is SessionIdentity {
  return validUserId(token?.sub) && typeof token.sessionId === 'string' &&
    /^[\w-]{43}$/u.test(token.sessionId) && isSessionVersion(token.sessionVersion);
}

function digest(sessionId: string): string {
  return createHash('sha256').update(sessionId).digest('hex');
}

function currentVersion(user: { active: boolean; sessionVersion?: unknown } | null): number | null {
  if (user?.active !== true) return null;
  if (!Object.hasOwn(user, 'sessionVersion')) return initialSessionVersion;
  return isSessionVersion(user.sessionVersion) ? user.sessionVersion : null;
}

// Capture the generation at identity verification, before any delayed JWT callback.
export async function readSignInIdentity(userId: string): Promise<VerifiedSignIn | null> {
  if (!validUserId(userId)) return null;
  const connection = await connectDatabase();
  try {
    const user = await getUserModel(connection).findById(userId).select('active sessionVersion').lean().exec();
    const sessionVersion = currentVersion(user);
    return sessionVersion === null ? null : { id: userId, sessionVersion };
  } catch {
    throw new DatabaseError('Inloggningen kunde inte slutföras.');
  }
}

export async function registerSession(identity: VerifiedSignIn): Promise<SessionIdentity> {
  const connection = await connectDatabase();
  const sessionId = randomBytes(32).toString('base64url');
  const createdAt = new Date();
  try {
    await getSessionGrantModel(connection).create({
      userId: new Types.ObjectId(identity.id),
      sessionDigest: digest(sessionId),
      sessionVersion: identity.sessionVersion,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + sessionLifetimeSeconds * 1000),
    });
    return { sub: identity.id, sessionId, sessionVersion: identity.sessionVersion };
  } catch {
    throw new DatabaseError('Sessionen kunde inte registreras.');
  }
}

export async function readActiveSession(identity: SessionIdentity): Promise<{ userId: string; expiresAt: Date } | null> {
  const connection = await connectDatabase();
  const userId = new Types.ObjectId(identity.sub);
  const sessionDigest = digest(identity.sessionId);
  try {
    const [user, grants] = await Promise.all([
      getUserModel(connection).findById(userId).select('active sessionVersion').lean().exec(),
      getSessionGrantModel(connection).find({ userId, sessionDigest }).limit(2).lean().exec(),
    ]);
    const [grant] = grants;
    const now = Date.now();
    if (currentVersion(user) !== identity.sessionVersion || grants.length !== 1 ||
        !(grant.userId instanceof Types.ObjectId) || !grant.userId.equals(userId) || grant.sessionDigest !== sessionDigest ||
        grant.sessionVersion !== identity.sessionVersion || grant.revokedAt !== null ||
        !(grant.createdAt instanceof Date) || !(grant.expiresAt instanceof Date) ||
        !(grant.createdAt.getTime() <= now && grant.expiresAt.getTime() > now)) return null;

    return { userId: userId.toHexString(), expiresAt: grant.expiresAt };
  } catch {
    throw new DatabaseError('Sessionsregistret kunde inte läsas.');
  }
}

export async function revokeSession(identity: SessionIdentity): Promise<void> {
  const connection = await connectDatabase();
  try {
    await getSessionGrantModel(connection).updateOne({
      userId: new Types.ObjectId(identity.sub),
      sessionDigest: digest(identity.sessionId),
      sessionVersion: identity.sessionVersion,
      revokedAt: null,
    }, { $set: { revokedAt: new Date() } }).exec();
  } catch {
    throw new DatabaseError('Utloggningen kunde inte bekräftas.');
  }
}

export async function revokeAllSessions(userId: string): Promise<boolean> {
  if (!validUserId(userId)) return false;
  const connection = await connectDatabase();
  try {
    // $inc creates a missing legacy generation at 1. Reject invalid or exhausted values atomically.
    const result = await getUserModel(connection).collection.updateOne({
      _id: new Types.ObjectId(userId),
      $expr: {
        $switch: {
          branches: [
            { case: { $eq: [{ $type: '$sessionVersion' }, 'missing'] }, then: true },
            {
              case: { $in: [{ $type: '$sessionVersion' }, ['int', 'long', 'double']] },
              then: {
                $and: [
                  { $gte: ['$sessionVersion', initialSessionVersion] },
                  { $lt: ['$sessionVersion', Number.MAX_SAFE_INTEGER] },
                  { $eq: ['$sessionVersion', { $trunc: '$sessionVersion' }] },
                ],
              },
            },
          ],
          default: false,
        },
      },
    }, { $inc: { sessionVersion: 1 } });
    return result.modifiedCount === 1;
  } catch {
    throw new DatabaseError('Användarens sessioner kunde inte återkallas.');
  }
}
