import 'server-only';

import { isObjectIdOrHexString } from 'mongoose';
import type { NextRequest } from 'next/server';
import { isAuthUnavailable, verifyRequestSession } from '../identity/auth.ts';
import { lookupActiveMembership } from './lookup-membership.ts';
import type { MembershipRole } from './models.ts';

type Authorization =
  | { status: 200; organizationId: string; userId: string; role: MembershipRole }
  | { status: 400 | 401 | 403 | 503; error: 'INVALID_ORGANIZATION' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'SESSION_UNAVAILABLE' };

export async function authorizeOrganization(request: NextRequest, organizationId: unknown, action: unknown): Promise<Authorization> {
  try {
    const session = await verifyRequestSession(request);
    if (!session) return { status: 401, error: 'UNAUTHENTICATED' };
    if (typeof organizationId !== 'string' || !isObjectIdOrHexString(organizationId)) {
      return { status: 400, error: 'INVALID_ORGANIZATION' };
    }
    if (action !== 'member:read' && action !== 'admin:read') return { status: 403, error: 'FORBIDDEN' };

    const membership = await lookupActiveMembership({ userId: session.userId }, organizationId);
    if (!membership || (action === 'admin:read' && membership.role !== 'admin')) {
      return { status: 403, error: 'FORBIDDEN' };
    }
    return { status: 200, ...membership };
  } catch (error) {
    if (isAuthUnavailable(error)) return { status: 503, error: 'SESSION_UNAVAILABLE' };
    throw error;
  }
}
