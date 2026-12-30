import CredentialsProvider from 'next-auth/providers/credentials';
import { connect, User } from './database.mjs';
import { revokeGrant, sessionSeconds, startGrant } from './access.mjs';

export const authOptions = {
  session: { strategy: 'jwt', maxAge: sessionSeconds },
  providers: [CredentialsProvider({
    credentials: { email: { type: 'email' }, password: { type: 'password' } },
    async authorize(credentials) {
      // The runner generates this credential for the lifetime of the local test.
      const fixturePassword = process.env.STORAGEVIEWR_SPIKE_PASSWORD;
      if (!fixturePassword || credentials?.password !== fixturePassword || typeof credentials.email !== 'string') return null;
      await connect();
      const user = await User.findOne({ email: credentials.email, active: true }).select('_id').lean();
      return user ? { id: String(user._id) } : null;
    },
  })],
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.sessionId = await startGrant(user.id);
      return token;
    },
  },
  events: {
    async signOut({ token }) {
      if (!token?.sub || !token.sessionId) return;
      await connect();
      await revokeGrant(token.sub, token.sessionId);
    },
  },
};
