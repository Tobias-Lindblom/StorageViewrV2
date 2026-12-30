import 'server-only';

import { isObjectIdOrHexString, Types } from 'mongoose';
import { connectDatabase, DatabaseError } from '../../infrastructure/database/connection.ts';
import { getUserModel } from '../identity/user.ts';
import { getOrganizationModels } from './models.ts';
import type { MembershipRole } from './models.ts';

type Actor = { readonly userId: string };
type ActiveMembership = { userId: string; organizationId: string; role: MembershipRole };

// The caller must supply the user ID from verified identity, never from request data.
export async function lookupActiveMembership(actor: Actor, organizationId: string): Promise<ActiveMembership | null> {
  if (typeof actor?.userId !== 'string' || !isObjectIdOrHexString(actor.userId) ||
      typeof organizationId !== 'string' || !isObjectIdOrHexString(organizationId)) return null;

  const user = new Types.ObjectId(actor.userId);
  const organization = new Types.ObjectId(organizationId);
  const connection = await connectDatabase();
  const User = getUserModel(connection);
  const { Organization, Membership } = getOrganizationModels(connection);
  try {
    const [account, company, memberships] = await Promise.all([
      User.findById(user).select('active').lean().exec(),
      Organization.findById(organization).select('active').lean().exec(),
      Membership.find({ organizationId: organization, userId: user })
        .limit(2).select('active organizationId userId role').lean().exec(),
    ]);
    if (memberships.length !== 1) return null;
    const [membership] = memberships;
    if (account?.active !== true || company?.active !== true || membership?.active !== true ||
        !(membership.userId instanceof Types.ObjectId) || !(membership.organizationId instanceof Types.ObjectId)) return null;
    const role = membership.role;
    if (role !== 'admin' && role !== 'staff') return null;
    return { userId: user.toHexString(), organizationId: organization.toHexString(), role };
  } catch {
    throw new DatabaseError('Det gick inte att slå upp ett aktivt medlemskap i MongoDB.');
  }
}
