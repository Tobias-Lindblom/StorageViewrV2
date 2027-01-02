import 'server-only';

import type { Connection, Types } from 'mongoose';

export const pilotApplicantPurpose = 'pilot-application';
export const pilotApplicantContextMs = 15 * 60 * 1000;

export type PilotIdentity = {
  _id: Types.ObjectId;
  accountId: Types.ObjectId | null;
  email: string;
  contextDigest: string;
  purpose: typeof pilotApplicantPurpose;
  verifiedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
};

export type PilotAssignment = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  revokedAt: Date | null;
  decisionFence?: Types.ObjectId;
};

export type PilotStatus = 'pending' | 'approved' | 'rejected' | 'revoked';
export type PilotApplication = {
  _id: Types.ObjectId;
  identityId: Types.ObjectId;
  applicantAccountId: Types.ObjectId | null;
  operationId: string;
  name: string;
  companyName: string;
  email: string;
  status: PilotStatus;
  version: number;
  submittedAt: Date;
  usedAt: Date | null;
  decision?: { action: 'approve' | 'reject'; by: Types.ObjectId; at: Date };
  revocation?: { by: Types.ObjectId; at: Date };
};

export const pilotIdentityIndex = {
  keys: { contextDigest: 1 }, options: { name: 'unique_pilot_context_digest', unique: true },
} as const;
export const pilotAssignmentIndex = {
  keys: { userId: 1 }, options: { name: 'unique_pilot_assignment_user', unique: true },
} as const;
export const pilotOperationIndex = {
  keys: { identityId: 1, operationId: 1 }, options: { name: 'unique_pilot_identity_operation', unique: true },
} as const;
export const pilotQueueIndex = {
  keys: { status: 1, submittedAt: 1, _id: 1 }, options: { name: 'pilot_pending_queue' },
} as const;

export function getPilotCollections(connection: Connection) {
  return {
    identities: connection.collection<PilotIdentity>('pilot_identities'),
    assignments: connection.collection<PilotAssignment>('pilot_assignments'),
    applications: connection.collection<PilotApplication>('pilot_applications'),
  };
}
