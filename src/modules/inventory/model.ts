export type Role = 'staff' | 'admin';
export type Simulation = 'normal' | 'lost' | 'conflict' | 'late';
export const demoScopeHeader = 'x-storageviewr-demo-scope';

export type Product = { id: string; name: string; image: string };
export type Location = { code: string; revision: number; products: Product[] };
export type Progress = { completed: number; total: number; nextCode: string | null };
export type Receipt = {
  operationId: string;
  code: string;
  revision: number;
  progress: Progress;
};

export type CountCommand = {
  operationId: string;
  code: string;
  revision: number;
  quantities: Record<string, number>;
};

export type VerifyResult =
  | { kind: 'verified'; location: Location; progress: Progress }
  | { kind: 'invalid' | 'completed' };

export type SaveResult =
  | { kind: 'saved'; receipt: Receipt }
  | { kind: 'conflict' | 'invalid' | 'changed-operation' };

export type ReceiptResult = { kind: 'saved'; receipt: Receipt } | { kind: 'missing' };
export type ReceiptResponse = { kind: 'saved'; receipt: Receipt; progress: Progress } | { kind: 'missing' };

export function parseQuantity(value: string) {
  if (!/^\d+$/.test(value)) return null;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) ? quantity : null;
}
