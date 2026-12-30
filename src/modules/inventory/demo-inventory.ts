import type { CountCommand, Product, Progress, Receipt, ReceiptResult, SaveResult, VerifyResult } from './model.ts';

export const demoContext = { company: 'Nordverk AB', warehouse: 'Huvudlagret', zone: 'Zon A' };

const products: Product[] = [
  { id: 'M8-40', name: 'Sexkantsbult', image: 'bolt.jpg' },
  { id: 'M8-01', name: 'Mutter', image: 'nut.jpg' },
  { id: 'BR-08', name: 'Bricka', image: 'washer.jpg' },
  { id: 'FJ-12', name: 'Tryckfjäder', image: 'spring.jpg' },
  { id: 'KL-04', name: 'Kullager', image: 'bearing.jpg' },
  { id: 'KN-16', name: 'Koppling', image: 'fitting.jpg' },
];

const locations = new Map(Array.from({ length: 20 }, (_, index) => {
  const code = `A-01-${String(index + 1).padStart(2, '0')}`;
  const offset = index % 2 === 0 ? 0 : 3;
  return [code, products.slice(offset, offset + 3)] as const;
}));

const initialCodes = [...locations.keys()].filter((_, index) => index < 2 || index >= 10);

export class DemoInventory {
  private readonly revisions = new Map<string, number>();
  private readonly verified = new Map<string, number>();
  private readonly operations = new Map<string, { command: CountCommand; receipt: Receipt }>();
  private readonly counted = new Set(initialCodes);

  progress(): Progress {
    return {
      completed: this.counted.size,
      total: locations.size,
      nextCode: [...locations.keys()].find((code) => !this.counted.has(code)) ?? null,
    };
  }

  activity() {
    return [...this.operations.values()].reverse().slice(0, 3).map(({ receipt }) => receipt.code);
  }

  verify(rawCode: string): VerifyResult {
    const code = rawCode.trim().toUpperCase();
    const items = locations.get(code);
    if (!items) return { kind: 'invalid' };
    if (this.counted.has(code)) return { kind: 'completed' };
    const revision = this.revisions.get(code) ?? 1;
    this.verified.set(code, revision);
    return {
      kind: 'verified',
      location: { code, revision, products: items },
      progress: this.progress(),
    };
  }

  canViewPhoto(file: string) {
    return [...this.verified.keys()].some((code) => locations.get(code)?.some(({ image }) => image === file));
  }

  save(command: CountCommand, simulateConflict = false): SaveResult {
    const { code, operationId, quantities, revision } = command;
    const items = locations.get(code);
    if (!items || Object.keys(quantities).length !== items.length || items.some(({ id }) => {
      const quantity = quantities[id];
      return !Number.isSafeInteger(quantity) || quantity < 0;
    })) return { kind: 'invalid' };

    const previous = this.operations.get(operationId);
    if (previous) {
      const same = previous.command.code === code && previous.command.revision === revision &&
        items.every(({ id }) => previous.command.quantities[id] === quantities[id]);
      return same ? { kind: 'saved', receipt: previous.receipt } : { kind: 'changed-operation' };
    }

    const currentRevision = this.revisions.get(code) ?? 1;
    if (this.counted.has(code) || revision !== currentRevision || this.verified.get(code) !== revision) return { kind: 'conflict' };
    const newRevision = currentRevision + 1;
    this.revisions.set(code, newRevision);
    if (simulateConflict) return { kind: 'conflict' };

    this.counted.add(code);
    const receipt = { operationId, code, revision: newRevision, progress: this.progress() };
    this.operations.set(operationId, { command, receipt });
    return { kind: 'saved', receipt };
  }

  receipt(operationId: string): ReceiptResult {
    const operation = this.operations.get(operationId);
    return operation ? { kind: 'saved', receipt: operation.receipt } : { kind: 'missing' };
  }
}
