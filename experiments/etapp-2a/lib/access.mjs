import { createHash, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { connect, Membership, Organization, SessionGrant, User } from './database.mjs';

export const sessionSeconds = 15 * 60;

function digest(sessionId) {
  return createHash('sha256').update(sessionId).digest('hex');
}

export async function startGrant(userId) {
  const sessionId = randomUUID();
  await SessionGrant.create({ userId, sessionDigest: digest(sessionId), expiresAt: new Date(Date.now() + sessionSeconds * 1000) });
  return sessionId;
}

export async function revokeGrant(userId, sessionId) {
  await SessionGrant.updateOne({ userId, sessionDigest: digest(sessionId), revokedAt: null }, { revokedAt: new Date() });
}

export async function checkAccess(identity, organizationId, action) {
  const userId = identity?.sub;
  const sessionId = identity?.sessionId;
  if (!mongoose.isObjectIdOrHexString(userId) || typeof sessionId !== 'string') return { status: 401 };
  if (!mongoose.isObjectIdOrHexString(organizationId)) return { status: 400 };
  await connect();

  const [user, grant, organization, membership] = await Promise.all([
    User.exists({ _id: userId, active: true }),
    SessionGrant.exists({ userId, sessionDigest: digest(sessionId), revokedAt: null, expiresAt: { $gt: new Date() } }),
    Organization.exists({ _id: organizationId, active: true }),
    Membership.findOne({ organizationId, userId, active: true }).select('role').lean(),
  ]);
  if (!user || !grant) return { status: 401 };
  if (!organization || !membership) return { status: 403 };
  const allowed = action === 'readStock' || (action === 'readFinance' && membership.role === 'admin');
  return allowed ? { status: 200, organizationId, userId } : { status: 403 };
}
