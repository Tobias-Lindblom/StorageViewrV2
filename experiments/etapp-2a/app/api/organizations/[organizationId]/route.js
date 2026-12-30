import { getToken } from 'next-auth/jwt';
import { checkAccess } from '../../../../lib/access.mjs';
import { Balance } from '../../../../lib/database.mjs';

export const runtime = 'nodejs';

export async function GET(request, { params }) {
  const { organizationId } = await params;
  const finance = request.nextUrl.searchParams.get('view') === 'finance';
  const identity = await getToken({ req: request });
  const access = await checkAccess(identity, organizationId, finance ? 'readFinance' : 'readStock');
  const headers = { 'Cache-Control': 'private, no-store' };
  if (access.status !== 200) return Response.json({ error: 'Access denied' }, { status: access.status, headers });

  const fields = finance ? 'code quantity unitValueSek -_id' : 'code quantity -_id';
  const rows = await Balance.find({ organizationId: access.organizationId }).select(fields).sort({ code: 1 }).lean();
  return Response.json(rows.map(({ code, quantity, unitValueSek }) => finance
    ? { code, quantity, unitValueSek: unitValueSek.toString() }
    : { code, quantity }), { headers });
}
