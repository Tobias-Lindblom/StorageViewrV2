import 'server-only';

import { Types } from 'mongoose';
import type { NextRequest } from 'next/server';
import { connectDatabase } from '../../infrastructure/database/connection.ts';
import { verifyRequestSession } from '../identity/auth.ts';
import { getPilotCollections } from './storage.ts';
import type { PilotApplication } from './storage.ts';

const objectIdPattern = /^[0-9a-f]{24}$/iu;
const queueLimit = 50;
const reviewProjection = { _id: 1, name: 1, companyName: 1, email: 1, submittedAt: 1, status: 1, version: 1 };
const activeAssignment = { $expr: { $eq: [{ $type: '$revokedAt' }, 'null'] } };

type ReviewFailure = 'unauthenticated' | 'forbidden' | 'invalid' | 'conflict' | 'unavailable' | 'unknown';
type Reviewer = { outcome: 'unauthenticated' | 'forbidden' } | (
  ReturnType<typeof getPilotCollections> & {
    connection: Awaited<ReturnType<typeof connectDatabase>>;
    userId: Types.ObjectId;
    assignmentId: Types.ObjectId;
  }
);

class DecisionRefused extends Error {
  readonly outcome: 'unauthenticated' | 'forbidden' | 'conflict';

  constructor(outcome: DecisionRefused['outcome']) {
    super('Pilot decision refused');
    this.outcome = outcome;
  }
}

async function getReviewer(request: NextRequest): Promise<Reviewer> {
  const identity = await verifyRequestSession(request);
  if (!identity) return { outcome: 'unauthenticated' } as const;
  const connection = await connectDatabase();
  const collections = getPilotCollections(connection);
  const userId = new Types.ObjectId(identity.userId);
  const assignment = await collections.assignments.findOne({ userId, ...activeAssignment }, { projection: { _id: 1, userId: 1 } });
  if (!(assignment?._id instanceof Types.ObjectId) || !(assignment.userId instanceof Types.ObjectId) || !assignment.userId.equals(userId)) {
    return { outcome: 'forbidden' } as const;
  }
  return { connection, ...collections, userId, assignmentId: assignment._id };
}

function reviewView(application: PilotApplication) {
  return {
    id: application._id.toHexString(), name: application.name, companyName: application.companyName,
    email: application.email, submittedAt: application.submittedAt.toISOString(), status: application.status, version: application.version,
  };
}

export async function readPilotReview(request: NextRequest, applicationId?: unknown) {
  try {
    const reviewer = await getReviewer(request);
    if ('outcome' in reviewer) return { outcome: reviewer.outcome } as const;
    if (applicationId !== undefined) {
      if (typeof applicationId !== 'string' || !objectIdPattern.test(applicationId)) return { outcome: 'invalid' } as const;
      const application = await reviewer.applications.findOne({ _id: new Types.ObjectId(applicationId) }, { projection: reviewProjection });
      return application ? { outcome: 'ok', application: reviewView(application) } as const : { outcome: 'missing' } as const;
    }
    const pending = await reviewer.applications.find({ status: 'pending' }, { projection: reviewProjection })
      .sort({ submittedAt: 1, _id: 1 }).limit(queueLimit).toArray();
    return { outcome: 'ok', applications: pending.map(reviewView) } as const;
  } catch {
    return { outcome: 'unavailable' } as const;
  }
}

function readDecision(input: unknown) {
  if (!input || typeof input !== 'object' || Reflect.ownKeys(input).length !== 3 ||
      !['applicationId', 'action', 'version'].every((key) => Object.hasOwn(input, key))) return null;
  const { applicationId, action, version } = input as Record<string, unknown>;
  if (typeof applicationId !== 'string' || !objectIdPattern.test(applicationId) ||
      (action !== 'approve' && action !== 'reject' && action !== 'revoke') ||
      typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0 || version >= Number.MAX_SAFE_INTEGER) return null;
  return { applicationId: new Types.ObjectId(applicationId), action, version } as const;
}

export async function decidePilotApplication(
  request: NextRequest,
  input: unknown,
): Promise<{ outcome: 'ok'; application: ReturnType<typeof reviewView> } | { outcome: ReviewFailure }> {
  let committing = false;
  try {
    const reviewer = await getReviewer(request);
    if ('outcome' in reviewer) return { outcome: reviewer.outcome };
    const decision = readDecision(input);
    if (!decision) return { outcome: 'invalid' };
    const session = await reviewer.connection.startSession();
    try {
      return await session.withTransaction(async () => {
        committing = false;
        // A real write serializes this decision with revocation on the same assignment document.
        const fenced = await reviewer.assignments.updateOne({
          _id: reviewer.assignmentId, userId: reviewer.userId, ...activeAssignment,
        }, { $set: { decisionFence: new Types.ObjectId() } }, { session });
        if (fenced.modifiedCount !== 1) return { outcome: 'forbidden' } as const;
        const identity = await verifyRequestSession(request);
        if (identity?.userId !== reviewer.userId.toHexString()) throw new DecisionRefused('unauthenticated');

        const { applicationId, action, version } = decision;
        const application = await reviewer.applications.findOne({ _id: applicationId }, {
          projection: { applicantAccountId: 1 }, session,
        });
        if (!application) throw new DecisionRefused('conflict');
        if (application.applicantAccountId !== null &&
            (!(application.applicantAccountId instanceof Types.ObjectId) ||
              application.applicantAccountId.equals(reviewer.userId))) throw new DecisionRefused('forbidden');

        const actor = { by: reviewer.userId, at: new Date() };
        const change: Pick<PilotApplication, 'status' | 'revocation' | 'decision'> = action === 'revoke' ? {
          status: 'revoked', revocation: actor,
        } : {
          status: action === 'approve' ? 'approved' : 'rejected', decision: { action, ...actor },
        };
        const updated = await reviewer.applications.findOneAndUpdate({
          _id: applicationId, version, status: action === 'revoke' ? 'approved' : 'pending',
          $expr: { $eq: [{ $type: '$usedAt' }, 'null'] },
        }, { $set: change, $inc: { version: 1 } }, { session, returnDocument: 'after', projection: reviewProjection });
        if (!updated) throw new DecisionRefused('conflict');
        const view = reviewView(updated);
        committing = true;
        return { outcome: 'ok', application: view } as const;
      }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    } finally {
      await session.endSession().catch(() => undefined);
    }
  } catch (error) {
    if (committing) return { outcome: 'unknown' };
    return { outcome: error instanceof DecisionRefused ? error.outcome : 'unavailable' };
  }
}
