import 'server-only';

import { setTimeout as pause } from 'node:timers/promises';
import { connectDatabase } from '@/infrastructure/database/connection';
import { createExistingAccountProvider, verifyExistingCredentials } from '@/modules/identity/credentials';
import { normalizeLoginEmail } from '@/modules/identity/login-email';
import { verifyLoginPassword } from '@/modules/identity/password';

type Checkpoint = 'before-password' | 'before-registration';

async function waitAtCheckpoint(email: string, checkpoint: Checkpoint) {
  const { db } = await connectDatabase();
  if (!db) throw new Error('Testdatabasen saknas.');
  const latches = db.collection('auth_test_credential_latches');
  const { matchedCount } = await latches.updateOne({ email, checkpoint, state: 'armed' }, { $set: { state: 'paused' } });
  if (matchedCount === 0) return;
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (await latches.findOne({ email, checkpoint, state: 'released' })) return;
    await pause(25);
  }
  throw new Error('Inloggningstestet släppte aldrig pausen.');
}

export const existingAccountFixtureProvider = createExistingAccountProvider(async (input) => {
  const email = normalizeLoginEmail(input?.email);
  const identity = await verifyExistingCredentials(input, async (hash, password) => {
    if (email) await waitAtCheckpoint(email, 'before-password');
    return verifyLoginPassword(hash, password);
  });
  if (email && identity) await waitAtCheckpoint(email, 'before-registration');
  return identity;
});
