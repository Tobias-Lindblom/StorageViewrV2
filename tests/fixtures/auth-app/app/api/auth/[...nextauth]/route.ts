import type { NextRequest } from 'next/server';
import { createAuthOptions, handleAuthRequest, privateNoStore } from '@/modules/identity/auth';
import { fixtureProvider } from '../../../../provider.ts';
import { existingAccountFixtureProvider } from '../../../../existing-account-provider.ts';

export const runtime = 'nodejs';

function handle(request: NextRequest, context: { params: Promise<{ nextauth: string[] }> }) {
  try {
    const options = createAuthOptions([fixtureProvider, existingAccountFixtureProvider]);
    // Let Auth.js issue a truly expired JWT without waiting for wall-clock expiry.
    if (process.env.STORAGEVIEWR_AUTH_TEST_EXPIRED_JWT === '1') options.jwt = { maxAge: -60 };
    return handleAuthRequest(request, context, options);
  } catch {
    return Response.json({ error: 'SESSION_UNAVAILABLE' }, { status: 503, headers: privateNoStore });
  }
}

export { handle as GET, handle as POST };
