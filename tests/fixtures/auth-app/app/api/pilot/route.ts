import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { privateNoStore } from '@/modules/identity/auth';
import { decidePilotApplication, readPilotReview } from '@/modules/pilot/review';

export const runtime = 'nodejs';

const httpStatus = {
  ok: 200, unauthenticated: 401, forbidden: 403, invalid: 400, missing: 404,
  conflict: 409, unavailable: 503, unknown: 503,
};

function reply(result: { outcome: keyof typeof httpStatus }) {
  return Response.json(result, { status: httpStatus[result.outcome], headers: privateNoStore });
}

function validPost(request: NextRequest) {
  const url = URL.parse(process.env.NEXTAUTH_URL ?? '');
  const secret = process.env.NEXTAUTH_SECRET;
  if (!url || !secret || request.headers.get('origin') !== url.origin ||
      request.headers.get('sec-fetch-site') === 'cross-site' ||
      request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return false;

  // This test route reuses the CSRF cookie issued by the project's pinned Auth.js v4.
  const name = `${url.protocol === 'https:' ? '__Host-' : ''}next-auth.csrf-token`;
  const cookie = request.cookies.get(name)?.value;
  if (!cookie || !/^[0-9a-f]{64}\|[0-9a-f]{64}$/u.test(cookie)) return false;
  const [token, hash] = cookie.split('|');
  if (token !== request.headers.get('x-csrf-token')) return false;
  const expected = createHash('sha256').update(token + secret).digest();
  return timingSafeEqual(Buffer.from(hash, 'hex'), expected);
}

export async function GET(request: NextRequest) {
  const applicationId = request.nextUrl.searchParams.get('applicationId') ?? undefined;
  return reply(await readPilotReview(request, applicationId));
}

export async function POST(request: NextRequest) {
  if (!validPost(request)) return reply({ outcome: 'forbidden' });
  return reply(await decidePilotApplication(request, await request.json().catch(() => null)));
}
