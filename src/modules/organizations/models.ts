import 'server-only';

import { Schema } from 'mongoose';
import type { Connection, Model, Types } from 'mongoose';

const roles = ['staff', 'admin'] as const;
export type MembershipRole = typeof roles[number];

type Organization = { name: string; active: boolean };
type Membership = { organizationId: Types.ObjectId; userId: Types.ObjectId; active: boolean; role: MembershipRole };

const organizationSchema = new Schema<Organization>({
  name: { type: String, trim: true, required: true },
  active: { type: Boolean, required: true },
}, { collection: 'organizations', strict: 'throw' });

const membershipSchema = new Schema<Membership>({
  organizationId: { type: Schema.Types.ObjectId, required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  active: { type: Boolean, required: true },
  role: { type: String, enum: roles, required: true },
}, { collection: 'memberships', strict: 'throw' });

membershipSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate'], { query: true, document: false }, function () {
  this.setOptions({ runValidators: true });
});

export const membershipIndex = {
  keys: { organizationId: 1, userId: 1 },
  options: { name: 'unique_organization_user', unique: true },
} as const;
membershipSchema.index(membershipIndex.keys, membershipIndex.options);

export function getOrganizationModels(connection: Connection): { Organization: Model<Organization>; Membership: Model<Membership> } {
  return {
    Organization: (connection.models.Organization as Model<Organization> | undefined) ?? connection.model<Organization>('Organization', organizationSchema),
    Membership: (connection.models.Membership as Model<Membership> | undefined) ?? connection.model<Membership>('Membership', membershipSchema),
  };
}
