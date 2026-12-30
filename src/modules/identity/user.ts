import 'server-only';

import { Schema } from 'mongoose';
import type { Connection, Model } from 'mongoose';

type User = { active: boolean };
const userSchema = new Schema<User>({
  active: { type: Boolean, required: true },
}, { collection: 'users', strict: 'throw' });

export function getUserModel(connection: Connection): Model<User> {
  return (connection.models.User as Model<User> | undefined) ?? connection.model<User>('User', userSchema);
}
