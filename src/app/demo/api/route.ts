import { activeSession, adminSummary, demoEnabled } from '@/modules/inventory/demo-server';
import { demoScopeHeader } from '@/modules/inventory/model';
import type { CountCommand, ReceiptResponse, Simulation } from '@/modules/inventory/model';

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

function readCommand(value: unknown): CountCommand | null {
  if (!value || typeof value !== 'object') return null;
  const { operationId, code, revision, quantities } = value as Partial<CountCommand>;
  if (typeof operationId !== 'string' || !/^[\da-f-]{36}$/i.test(operationId) || typeof code !== 'string' ||
    typeof revision !== 'number' || !Number.isSafeInteger(revision) ||
    !quantities || typeof quantities !== 'object' || Array.isArray(quantities)) return null;
  return { operationId, code, revision, quantities };
}

export async function GET(request: Request) {
  if (!demoEnabled()) return reply({ kind: 'disabled' }, 404);
  const session = await activeSession();
  if (!session) return reply({ kind: 'expired' }, 401);
  if (new URL(request.url).searchParams.get('view') === 'admin') {
    const summary = adminSummary(session);
    return summary ? reply(summary) : reply({ kind: 'forbidden' }, 403);
  }
  return reply(session.inventory.progress());
}

export async function POST(request: Request) {
  if (!demoEnabled()) return reply({ kind: 'disabled' }, 404);
  const session = await activeSession();
  const scope = request.headers.get(demoScopeHeader);
  if (!session || (scope !== null && scope !== session.draftScope)) return reply({ kind: 'expired' }, 401);
  if (request.headers.get('sec-fetch-site') === 'cross-site' ||
    !request.headers.get('content-type')?.startsWith('application/json')) return reply({ kind: 'invalid' }, 400);

  const body: { action?: string; code?: string; operationId?: string; command?: unknown; simulation?: Simulation } | null =
    await request.json().catch(() => null);
  if (body?.action === 'verify' && typeof body.code === 'string') {
    return reply(session.inventory.verify(body.code));
  }
  if (body?.action === 'receipt' && typeof body.operationId === 'string') {
    const result = session.inventory.receipt(body.operationId);
    const response: ReceiptResponse = result.kind === 'saved' ? { ...result, progress: session.inventory.progress() } : result;
    return reply(response);
  }
  if (body?.action === 'save') {
    const command = readCommand(body.command);
    if (!command) return reply({ kind: 'invalid' });
    const result = session.inventory.save(command, body.simulation === 'conflict');
    if (body.simulation === 'lost' && result.kind === 'saved') return reply({ kind: 'unknown' }, 503);
    if (body.simulation === 'late') await new Promise((resolve) => setTimeout(resolve, 1800));
    return reply(result);
  }
  return reply({ kind: 'invalid' }, 400);
}
