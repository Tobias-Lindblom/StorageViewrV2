import { cookies } from 'next/headers';
import { activeSession, beginSession, demoCookie, demoEnabled, demoLifetime, endSession } from '@/modules/inventory/demo-server';

export async function POST(request: Request) {
  if (!demoEnabled()) return new Response(null, { status: 404 });
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 });
  const form = await request.formData().catch(() => null);
  const session = await activeSession();
  const jar = await cookies();
  const role = form?.get('role');
  if (form?.get('intent') === 'end') {
    const scope = form.get('scope');
    if (!session || scope === null || scope === session.draftScope) {
      if (session) endSession(session.id);
      jar.set(demoCookie, '', { path: '/', maxAge: 0 });
    }
    return new Response(null, { status: 303, headers: { Location: '/' } });
  }
  if (session) return new Response(null, { status: 303, headers: { Location: '/demo' } });
  if (role !== 'admin' && role !== 'staff') return new Response(null, { status: 400 });
  jar.set(demoCookie, beginSession(role), {
    path: '/', httpOnly: true, sameSite: 'strict', maxAge: demoLifetime,
  });
  return new Response(null, { status: 303, headers: { Location: '/demo' } });
}
