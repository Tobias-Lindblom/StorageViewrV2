import 'server-only';

import { createHash } from 'node:crypto';
import { mongo, Types } from 'mongoose';
import type { Connection } from 'mongoose';
import { connectDatabase } from '../../infrastructure/database/connection.ts';
import { normalizeLoginEmail } from './login-email.ts';
import { hashLoginPassword, isLoginPassword } from './password.ts';
import { getUserModel, isSessionVersion, readActiveAccountVersion, signInEmailIndex } from './user.ts';

export const firstSignInPurpose = 'first-sign-in';
export const firstSignInProofLifetimeMs = 10 * 60 * 1000;

export type FirstSignInProof = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  sessionVersion: number;
  purpose: typeof firstSignInPurpose;
  email: string;
  contextDigest: string;
  proofDigest: string;
  verifiedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  consumedAt: Date | null;
};

export const firstSignInProofIndexes = [
  { keys: { proofDigest: 1 }, options: { name: 'unique_first_sign_in_proof_digest', unique: true } },
  { keys: { expiresAt: 1 }, options: { name: 'first_sign_in_proofs_expiry', expireAfterSeconds: 0 } },
] as const;

export function getFirstSignInProofs(connection: Connection) {
  return connection.collection<FirstSignInProof>('first_sign_in_proofs');
}

type AssignmentResult = 'assigned' | 'denied' | 'address-taken' | 'unavailable' | 'unknown';
type ProofBinding = Pick<FirstSignInProof, 'purpose' | 'email' | 'contextDigest' | 'proofDigest'>;
class InvalidAssignment extends Error {}

function isSecret(value: unknown): value is string {
  return typeof value === 'string' && value.length === 43 && /^[A-Za-z0-9_-]+$/u.test(value);
}

function digest(secret: string) {
  return createHash('sha256').update(secret).digest('hex');
}

function isUsableProof(proof: FirstSignInProof | null, binding: ProofBinding): proof is FirstSignInProof {
  if (!proof || !(proof._id instanceof Types.ObjectId) || !(proof.userId instanceof Types.ObjectId) ||
      !isSessionVersion(proof.sessionVersion) || proof.sessionVersion === Number.MAX_SAFE_INTEGER ||
      proof.purpose !== binding.purpose || proof.email !== binding.email ||
      proof.contextDigest !== binding.contextDigest || proof.proofDigest !== binding.proofDigest ||
      proof.consumedAt !== null || proof.revokedAt !== null ||
      !(proof.verifiedAt instanceof Date) || !(proof.expiresAt instanceof Date)) return false;
  const now = Date.now();
  const verifiedAt = proof.verifiedAt.getTime();
  const expiresAt = proof.expiresAt.getTime();
  return verifiedAt <= now && expiresAt > now && expiresAt - verifiedAt <= firstSignInProofLifetimeMs;
}

// The caller obtains the context from the identity service, separately from submitted form data.
// The database record ties it to the account and to the one address proof it can authorize.
export async function assignFirstSignIn(
  serverContext: unknown,
  input: unknown,
): Promise<AssignmentResult> {
  if (!input || typeof input !== 'object' || Reflect.ownKeys(input).length !== 3 ||
      !Object.hasOwn(input, 'email') || !Object.hasOwn(input, 'password') || !Object.hasOwn(input, 'proof')) return 'denied';
  const { email: submittedEmail, password, proof: proofCode } = input as Record<string, unknown>;
  const email = normalizeLoginEmail(submittedEmail);
  if (!email || !isLoginPassword(password) || !isSecret(serverContext) ||
      !isSecret(proofCode) || serverContext === proofCode) return 'denied';

  const binding: ProofBinding = {
    purpose: firstSignInPurpose, email, contextDigest: digest(serverContext), proofDigest: digest(proofCode),
  };
  let committing = false;
  try {
    const connection = await connectDatabase();
    const proofs = getFirstSignInProofs(connection);
    const User = getUserModel(connection);
    const proof = await proofs.findOne(binding);
    if (!isUsableProof(proof, binding)) return 'denied';

    const availableAccount = { _id: proof.userId, signIn: { $exists: false } };
    const projection = { active: 1, sessionVersion: 1 };
    const account = await User.findOne(availableAccount, projection).lean().exec();
    if (readActiveAccountVersion(account) !== proof.sessionVersion) return 'denied';
    const passwordHash = await hashLoginPassword(password);

    const session = await connection.startSession();
    try {
      return await session.withTransaction<AssignmentResult>(async () => {
        committing = false;
        const current = await User.findOne(availableAccount, projection).session(session).lean().exec();
        if (readActiveAccountVersion(current) !== proof.sessionVersion) return 'denied';

        const consumed = await proofs.findOneAndUpdate({
          ...binding, _id: proof._id, userId: proof.userId, sessionVersion: proof.sessionVersion,
          verifiedAt: proof.verifiedAt, expiresAt: proof.expiresAt, revokedAt: null, consumedAt: null,
          $expr: { $gt: ['$expiresAt', '$$NOW'] },
        }, { $currentDate: { consumedAt: true } }, { returnDocument: 'before', session });
        if (!consumed) return 'denied';
        if (!isUsableProof(consumed, binding)) throw new InvalidAssignment();

        const result = await User.updateOne(availableAccount, {
          $set: { sessionVersion: proof.sessionVersion + 1, signIn: { email, emailVerifiedAt: proof.verifiedAt, passwordHash } },
        }, { session, runValidators: true }).exec();
        if (result.modifiedCount !== 1) throw new InvalidAssignment();
        committing = true;
        return 'assigned';
      }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    } finally {
      await session.endSession().catch(() => undefined);
    }
  } catch (error) {
    if (committing) return 'unknown';
    if (error instanceof InvalidAssignment) return 'denied';
    if (error instanceof mongo.MongoServerError && error.code === 11000 &&
        error.message.includes(` index: ${signInEmailIndex.options.name} dup key:`)) return 'address-taken';
    return 'unavailable';
  }
}
