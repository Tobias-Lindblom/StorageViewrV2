import 'server-only';

import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import CredentialsProvider from 'next-auth/providers/credentials';
import type { Types } from 'mongoose';
import { connectDatabase } from '@/infrastructure/database/connection';
import { readSignInIdentity } from '@/modules/identity/sessions';

type TestAccount = { login: string; passwordDigest: string; userId: Types.ObjectId };
type SignInLatch = { _id: Types.ObjectId; state: 'armed' | 'verified' | 'released' };

export const fixtureProvider = CredentialsProvider({
  id: 'local-fixture',
  credentials: { login: { type: 'text' }, password: { type: 'password' } },
  async authorize(credentials) {
    if (!credentials?.login || !credentials.password) return null;
    try {
      const { db } = await connectDatabase();
      if (!db) return null;
      const passwordDigest = createHash('sha256').update(credentials.password).digest('hex');
      const account = await db.collection<TestAccount>('auth_test_accounts').findOne({ login: credentials.login, passwordDigest });
      if (!account) return null;
      const identity = await readSignInIdentity(account.userId.toHexString());
      if (!identity) return null;

      const latch = db.collection<SignInLatch>('auth_test_latches');
      const paused = await latch.updateOne({ _id: account.userId, state: 'armed' }, { $set: { state: 'verified' } });
      if (paused.matchedCount === 1) {
        const deadline = Date.now() + 10000;
        while (Date.now() < deadline) {
          if (await latch.findOne({ _id: account.userId, state: 'released' })) return identity;
          await pause(25);
        }
        return null;
      }
      return identity;
    } catch {
      throw new Error('Testinloggningen kunde inte slutföras.');
    }
  },
});
