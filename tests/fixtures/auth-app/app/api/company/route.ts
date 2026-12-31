import type { NextRequest } from 'next/server';
import { privateNoStore } from '@/modules/identity/auth';
import { authorizeOrganization } from '@/modules/organizations/authorize';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const result = await authorizeOrganization(request, searchParams.get('organizationId'), searchParams.get('action'));
  const body = result.status === 200
    ? { organizationId: result.organizationId, role: result.role }
    : { error: result.error };
  return Response.json(body, { status: result.status, headers: privateNoStore });
}
