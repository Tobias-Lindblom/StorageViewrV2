import 'server-only';

import { Types } from 'mongoose';
import CredentialsProvider from 'next-auth/providers/credentials';
import { connectDatabase, DatabaseError } from '../../infrastructure/database/connection.ts';
import { normalizeLoginEmail } from './login-email.ts';
import { isLoginPassword, isSupportedPasswordHash, verifyLoginPassword } from './password.ts';
import type { VerifiedSignIn } from './sessions.ts';
import { getUserModel, readActiveAccountVersion } from './user.ts';

// Generated once from random input unrelated to any account, then the input was discarded.
const dummyHash = '$argon2id$v=19$m=19456,t=2,p=1$JHY6GOE9z9uhoVnnw51F1A$tXAy9G2V6AzjrxtB7OvK/YfrcuYANEgNZXdNPe+o/Jg';

export async function verifyExistingCredentials(
  input: Record<string, unknown> | undefined,
  verify = verifyLoginPassword,
): Promise<VerifiedSignIn | null> {
  const email = normalizeLoginEmail(input?.email);
  const password = input?.password;
  if (!email || !isLoginPassword(password)) return null;

  try {
    const accounts = await getUserModel(await connectDatabase()).find({ 'signIn.email': email })
      .select('_id active sessionVersion signIn').limit(2).lean().exec();
    const account = accounts.length === 1 ? accounts[0] : null;
    const sessionVersion = readActiveAccountVersion(account);
    const signIn = account?.signIn;
    const verifiedAt = signIn?.emailVerifiedAt;
    const usable = account?._id instanceof Types.ObjectId && sessionVersion !== null &&
      signIn?.email === email && verifiedAt instanceof Date && verifiedAt.getTime() <= Date.now() &&
      isSupportedPasswordHash(signIn.passwordHash);
    // Keep the generation observed with the hash, even if it changes while Argon2 runs.
    const identity = usable ? { id: account._id.toHexString(), sessionVersion } : null;
    const matches = await verify(usable ? signIn.passwordHash : dummyHash, password);
    return matches ? identity : null;
  } catch {
    throw new DatabaseError('Inloggningen kunde inte slutföras.');
  }
}

export function createExistingAccountProvider(verify = verifyExistingCredentials) {
  return CredentialsProvider({
    id: 'existing-account',
    name: 'E-post och lösenord',
    credentials: {
      email: { type: 'email', label: 'E-post' },
      password: { type: 'password', label: 'Lösenord' },
    },
    authorize: (credentials) => verify(credentials),
  });
}
