import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { activeSession } from '@/modules/inventory/demo-server';

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const session = await activeSession();
  const { file } = await params;
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!session?.inventory.canViewPhoto(file)) return new Response(null, { status: 404, headers });
  const bytes = await readFile(join(process.cwd(), 'src/modules/inventory/photos', file));
  return new Response(new Uint8Array(bytes), { headers: { ...headers, 'Content-Type': 'image/jpeg' } });
}
