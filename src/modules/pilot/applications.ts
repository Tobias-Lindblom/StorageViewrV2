import 'server-only';

import { createHash } from 'node:crypto';
import { mongo, Types } from 'mongoose';
import type { NextRequest } from 'next/server';
import { connectDatabase } from '../../infrastructure/database/connection.ts';
import { verifyRequestSession } from '../identity/auth.ts';
import { normalizeLoginEmail } from '../identity/login-email.ts';
import { getPilotCollections, pilotApplicantContextMs, pilotApplicantPurpose, pilotOperationIndex } from './storage.ts';
import type { PilotApplication } from './storage.ts';

type ApplicationInput = Pick<PilotApplication, 'operationId' | 'name' | 'companyName' | 'email'>;
const operationPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function readName(value: unknown, limit: number) {
  if (typeof value !== 'string' || value.length > limit || /[\p{Cc}\p{Cs}]/u.test(value)) return null;
  return value.trim() || null;
}

function readInput(input: unknown): ApplicationInput | null {
  if (!input || typeof input !== 'object' || Reflect.ownKeys(input).length !== 4 ||
      !['operationId', 'name', 'companyName', 'email'].every((key) => Object.hasOwn(input, key))) return null;
  const { operationId, name, companyName, email } = input as Record<string, unknown>;
  const applicant = readName(name, 100);
  const company = readName(companyName, 120);
  const address = normalizeLoginEmail(email);
  if (typeof operationId !== 'string' || !operationPattern.test(operationId) || !applicant || !company || !address) return null;
  return { operationId: operationId.toLowerCase(), name: applicant, companyName: company, email: address };
}

// Only the trusted identity service supplies this opaque context. The fixture creates it in tests.
async function applicantScope(context: unknown, request: NextRequest | undefined) {
  if (typeof context !== 'string' || !/^[\w-]{43}$/u.test(context)) return null;
  const { identities, applications } = getPilotCollections(await connectDatabase());
  const contextDigest = createHash('sha256').update(context).digest('hex');
  const identity = await identities.findOne({ contextDigest, purpose: pilotApplicantPurpose });
  if (!identity || identity.contextDigest !== contextDigest || identity.purpose !== pilotApplicantPurpose ||
      identity.revokedAt !== null || !(identity._id instanceof Types.ObjectId) ||
      !(identity.verifiedAt instanceof Date) || !(identity.expiresAt instanceof Date) ||
      typeof identity.email !== 'string' || normalizeLoginEmail(identity.email) !== identity.email) return null;
  const now = Date.now();
  const verifiedAt = identity.verifiedAt.getTime();
  const expiresAt = identity.expiresAt.getTime();
  if (!(verifiedAt <= now && expiresAt > now && expiresAt - verifiedAt <= pilotApplicantContextMs)) return null;
  if (identity.accountId !== null) {
    if (!(identity.accountId instanceof Types.ObjectId) || !request) return null;
    const session = await verifyRequestSession(request);
    if (session?.userId !== identity.accountId.toHexString()) return null;
  }
  return { applications, owner: { identityId: identity._id, applicantAccountId: identity.accountId, email: identity.email } };
}

function applicationStatus(application: Pick<PilotApplication, '_id' | 'status'>) {
  return { outcome: 'ok', applicationId: application._id.toHexString(), status: application.status } as const;
}

export async function submitPilotApplication(context: unknown, input: unknown, request?: NextRequest) {
  const fields = readInput(input);
  if (!fields) return { outcome: 'invalid' } as const;
  try {
    const scope = await applicantScope(context, request);
    if (!scope) return { outcome: 'denied' } as const;
    const { applications, owner } = scope;
    const operation = { ...owner, operationId: fields.operationId };
    if (owner.email !== fields.email) {
      const saved = await applications.findOne(operation, { projection: { _id: 1 } });
      return { outcome: saved ? 'conflict' : 'denied' } as const;
    }
    const application: PilotApplication = {
      ...fields, ...owner, _id: new Types.ObjectId(), status: 'pending', version: 0, submittedAt: new Date(), usedAt: null,
    };
    try {
      await applications.insertOne(application);
      return applicationStatus(application);
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000 &&
          error.message.includes(` index: ${pilotOperationIndex.options.name} dup key:`)) {
        const saved = await applications.findOne(operation);
        if (!saved || saved.name !== fields.name || saved.companyName !== fields.companyName) {
          return { outcome: 'conflict' } as const;
        }
        return applicationStatus(saved);
      }
      if (error instanceof mongo.MongoServerError && !(error instanceof mongo.MongoWriteConcernError) &&
          !error.hasErrorLabel('RetryableWriteError')) return { outcome: 'unavailable' } as const;
      return { outcome: 'unknown' } as const;
    }
  } catch {
    return { outcome: 'unavailable' } as const;
  }
}

export async function readOwnPilotApplication(context: unknown, operationId: unknown, request?: NextRequest) {
  if (typeof operationId !== 'string' || !operationPattern.test(operationId)) return { outcome: 'denied' } as const;
  try {
    const scope = await applicantScope(context, request);
    const application = await scope?.applications.findOne({ ...scope.owner, operationId: operationId.toLowerCase() }, {
      projection: { _id: 1, status: 1 },
    });
    return application ? applicationStatus(application) : { outcome: 'denied' } as const;
  } catch {
    return { outcome: 'unavailable' } as const;
  }
}

export async function checkPilotApproval(context: unknown, applicationId: unknown, request?: NextRequest) {
  if (typeof applicationId !== 'string' || !/^[0-9a-f]{24}$/iu.test(applicationId)) return { outcome: 'denied' } as const;
  try {
    const scope = await applicantScope(context, request);
    const application = await scope?.applications.findOne({
      ...scope.owner, _id: new Types.ObjectId(applicationId), status: 'approved', 'decision.action': 'approve',
      $expr: { $eq: [{ $type: '$usedAt' }, 'null'] },
    }, { projection: { _id: 1 } });
    return application ? { outcome: 'approved', approvalId: application._id.toHexString() } as const : { outcome: 'denied' } as const;
  } catch {
    return { outcome: 'unavailable' } as const;
  }
}
