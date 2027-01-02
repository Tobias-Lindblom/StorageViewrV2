import 'server-only';

import NextAuth from 'next-auth';
import type { NextAuthOptions } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import { NextRequest } from 'next/server.js';
import { isObjectIdOrHexString } from 'mongoose';
import { DatabaseConfigurationError } from '../../infrastructure/database/config.ts';
import { DatabaseError } from '../../infrastructure/database/connection.ts';
import { hasSessionIdentity, readActiveSession, registerSession, revokeSession, sessionLifetimeSeconds } from './sessions.ts';
import { isSessionVersion } from './user.ts';

export const privateNoStore = { 'Cache-Control': 'private, no-store' };

export class AuthConfigurationError extends Error {}

function readAuthConfig() {
  const secret = process.env.NEXTAUTH_SECRET;
  const url = URL.parse(process.env.NEXTAUTH_URL ?? '');
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new AuthConfigurationError('Ange en Auth.js-hemlighet i NEXTAUTH_SECRET.');
  }
  const localHttp = url?.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (!url || (!localHttp && url.protocol !== 'https:') || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new AuthConfigurationError('Ange en betrodd basadress i NEXTAUTH_URL.');
  }
  return { secret, secureCookie: url.protocol === 'https:' };
}

export function isAuthUnavailable(error: unknown): boolean {
  return error instanceof AuthConfigurationError || error instanceof DatabaseConfigurationError || error instanceof DatabaseError;
}

export function createAuthOptions(providers: NextAuthOptions['providers']): NextAuthOptions {
  const { secret, secureCookie } = readAuthConfig();
  return {
    secret,
    useSecureCookies: secureCookie,
    providers,
    session: { strategy: 'jwt', maxAge: sessionLifetimeSeconds },
    logger: {
      error() { console.error('Auth.js kunde inte slutföra begäran.'); },
      warn() {},
      debug() {},
    },
    callbacks: {
      async jwt({ token, user, trigger }) {
        if (trigger !== 'signIn' && trigger !== 'signUp') return token;
        if (!user || typeof user.id !== 'string' || !isObjectIdOrHexString(user.id) ||
            !('sessionVersion' in user) || !isSessionVersion(user.sessionVersion)) {
          throw new Error('Verifierad inloggningsidentitet saknas.');
        }
        return registerSession({ id: user.id, sessionVersion: user.sessionVersion });
      },
      async session({ token }) {
        const active = hasSessionIdentity(token) && await readActiveSession(token);
        if (!active) throw new Error('Sessionen är inte giltig.');
        return { expires: active.expiresAt.toISOString() };
      },
    },
  };
}

// Withhold the Auth.js response when a credential or session operation is unavailable.
export async function handleAuthRequest(
  request: NextRequest,
  context: { params: Promise<{ nextauth: string[] }> },
  options: NextAuthOptions,
): Promise<Response> {
  const failure = () => Response.json({ error: 'SESSION_UNAVAILABLE' }, { status: 503, headers: privateNoStore });
  let unavailable = false;
  try {
    const response: Response = await NextAuth(request, context, {
      ...options,
      providers: options.providers.map((provider) => {
        if (provider.type !== 'credentials') return provider;
        const authorize: typeof provider.authorize = provider.options?.authorize ?? provider.authorize;
        return {
          ...provider,
          options: {
            ...provider.options,
            async authorize(...args: Parameters<typeof authorize>) {
              try {
                return await authorize(...args);
              } catch {
                // Auth.js v4 otherwise puts the exception message in the redirect URL.
                unavailable = true;
                return null;
              }
            },
          },
        };
      }),
      callbacks: {
        ...options.callbacks,
        async session(args) {
          try {
            return await (options.callbacks?.session?.(args) ?? args.session);
          } catch (error) {
            // Auth.js catches session callback errors and prepares a cookie deletion.
            if (isAuthUnavailable(error)) unavailable = true;
            throw error;
          }
        },
      },
      events: {
        ...options.events,
        async signOut({ token }) {
          if (!hasSessionIdentity(token)) return;
          try {
            await revokeSession(token);
          } catch {
            unavailable = true;
          }
        },
      },
    });
    if (unavailable) return failure();
    response.headers.set('Cache-Control', privateNoStore['Cache-Control']);
    return response;
  } catch (error) {
    if (isAuthUnavailable(error)) return failure();
    return Response.json({ error: 'AUTH_REQUEST_FAILED' }, { status: 500, headers: privateNoStore });
  }
}

export async function verifyRequestSession(request: NextRequest) {
  const { secret, secureCookie } = readAuthConfig();
  const cookieRequest = new NextRequest(request.url, { headers: { cookie: request.headers.get('cookie') ?? '' } });
  const token = await getToken({ req: cookieRequest, secret, secureCookie });
  return hasSessionIdentity(token) ? readActiveSession(token) : null;
}
