import type { CountCommand } from './model';

export type Draft = {
  revision: number;
  values: Record<string, string>;
  pending?: CountCommand;
  conflict?: boolean;
};

export type Drafts = {
  active: string | null;
  byCode: Record<string, Draft>;
};

function key(scope: string) {
  return `storageviewr:drafts:nordverk:zon-a:${scope}`;
}

export function emptyDrafts(): Drafts {
  return { active: null, byCode: {} };
}

export function readDemoDrafts(scope: string): Drafts {
  const raw = sessionStorage.getItem(key(scope));
  if (!raw) return emptyDrafts();
  const stored = JSON.parse(raw) as Drafts | null;
  if (!stored?.byCode || typeof stored.byCode !== 'object' ||
    (stored.active !== null && typeof stored.active !== 'string')) return emptyDrafts();
  return stored;
}

export function writeDemoDrafts(scope: string, value: Drafts) {
  sessionStorage.setItem(key(scope), JSON.stringify(value));
}

export function removeDemoDrafts(scope: string) {
  try { sessionStorage.removeItem(key(scope)); } catch { /* Storage may be disabled. */ }
}
