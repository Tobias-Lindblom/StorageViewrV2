import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DemoInventory } from '../../src/modules/inventory/demo-inventory.ts';
import { parseQuantity } from '../../src/modules/inventory/model.ts';
import type { CountCommand } from '../../src/modules/inventory/model.ts';

const command: CountCommand = {
  operationId: '00000000-0000-4000-8000-000000000001', code: 'A-01-03', revision: 1,
  quantities: { 'M8-40': 24, 'M8-01': 0, 'BR-08': 12 },
};

test('noll och gränsen för säkra heltal är giltiga antal', () => {
  assert.equal(parseQuantity('0'), 0);
  assert.equal(parseQuantity('9007199254740991'), Number.MAX_SAFE_INTEGER);
  for (const invalid of ['', ' ', '-1', '+1', '1.0', '1,5', '1e3', '9007199254740992']) {
    assert.equal(parseQuantity(invalid), null, invalid);
  }
});

test('verifiering skiljer på fel plats, klar plats och en plats som går att räkna', () => {
  const inventory = new DemoInventory();
  assert.deepEqual(inventory.verify('B-01-03'), { kind: 'invalid' });
  assert.deepEqual(inventory.verify('A-01-01'), { kind: 'completed' });
  assert.equal(inventory.verify(' a-01-03 ').kind, 'verified');
  assert.equal(inventory.verify('A-01-04').kind, 'verified');
});

test('hela underlaget krävs även vid direkt sparförsök', () => {
  const inventory = new DemoInventory();
  assert.equal(inventory.save(command).kind, 'conflict');
  inventory.verify(command.code);
  const invalidCounts: Record<string, number>[] = [{ 'M8-40': 24 }, { ...command.quantities, 'BR-08': -1 }, { ...command.quantities, 'BR-08': 1.5 },
    { ...command.quantities, 'BR-08': Number.MAX_SAFE_INTEGER + 1 }, { ...command.quantities, extra: 7 }];
  for (const quantities of invalidCounts) {
    assert.equal(inventory.save({ ...command, quantities }).kind, 'invalid');
  }
  assert.equal(inventory.progress().completed, 12);
  assert.equal(inventory.receipt(command.operationId).kind, 'missing');
});

test('omförsök får samma kvitto och en annan operation kan inte räkna samma plats igen', () => {
  const inventory = new DemoInventory();
  inventory.verify(command.code);
  const saved = inventory.save(command);
  assert.equal(saved.kind, 'saved');
  assert.deepEqual(inventory.save(command), saved);
  assert.deepEqual(inventory.receipt(command.operationId), saved);
  assert.deepEqual(inventory.progress(), { completed: 13, total: 20, nextCode: 'A-01-04' });
  assert.equal(inventory.save({ ...command, quantities: { ...command.quantities, 'BR-08': 13 } }).kind, 'changed-operation');
  assert.equal(inventory.save({ ...command, operationId: 'another-id' }).kind, 'conflict');
  assert.equal(new DemoInventory().receipt(command.operationId).kind, 'missing');
});

test('ändrad revision kräver ny kontroll och bevarar progressen', () => {
  const inventory = new DemoInventory();
  inventory.verify(command.code);
  assert.equal(inventory.save(command, true).kind, 'conflict');
  assert.equal(inventory.save(command).kind, 'conflict');
  assert.equal(inventory.progress().completed, 12);
  const checked = inventory.verify(command.code);
  assert.equal(checked.kind, 'verified');
  if (checked.kind !== 'verified') return;
  assert.equal(checked.location.revision, 2);
  assert.equal(inventory.save({ ...command, revision: checked.location.revision }).kind, 'saved');
});
