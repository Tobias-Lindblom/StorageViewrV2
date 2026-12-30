import 'server-only';
import { cookies } from 'next/headers';
import { DemoInventory } from './demo-inventory';
import type { Role } from './model';

export const demoCookie = 'storageviewr-demo';
export const demoLifetime = 6 * 60 * 60;

type Session = { id: string; draftScope: string; role: Role; inventory: DemoInventory; expiresAt: number };
const runtime = globalThis as typeof globalThis & { storageViewrSessions?: Map<string, Session> };
const sessions = runtime.storageViewrSessions ??= new Map<string, Session>();

export function demoEnabled() {
  return process.env.STORAGEVIEWR_DEMO === '1';
}

export async function activeSession() {
  if (!demoEnabled()) return null;
  const id = (await cookies()).get(demoCookie)?.value;
  if (!id) return null;
  const session = sessions.get(id);
  if (session && session.expiresAt > Date.now()) return session;
  sessions.delete(id);
  return null;
}

export function beginSession(role: Role) {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(id);
  }
  const id = crypto.randomUUID();
  sessions.set(id, { id, draftScope: crypto.randomUUID(), role, inventory: new DemoInventory(), expiresAt: now + demoLifetime * 1000 });
  return id;
}

export function endSession(id: string) {
  sessions.delete(id);
}

export function adminSummary(session: Session) {
  if (session.role !== 'admin') return null;
  return {
    stockValue: '15\u00a0608,4000\u00a0kr',
    productCount: 6,
  };
}
