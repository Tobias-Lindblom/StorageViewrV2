import { Balance, connect, Movement, Operation } from './database.mjs';

export function readBalance({ organizationId }, balanceId) {
  return Balance.findOne({ organizationId, _id: balanceId }).select('code quantity revision').lean();
}

function existingReceipt(operation, userId, request) {
  if (String(operation.userId) !== String(userId) ||
    Object.keys(request).some((field) => operation.command[field] !== request[field])) {
    throw new Error('operation-mismatch');
  }
  return operation.receipt;
}

async function updateBalance(organizationId, balance, quantity, session) {
  const updated = await Balance.updateOne({ organizationId, _id: balance._id, revision: balance.revision }, {
    $inc: { quantity, revision: 1 },
  }, { session });
  if (updated.modifiedCount !== 1) throw new Error('stale-revision');
  return { code: balance.code, before: balance.quantity, after: balance.quantity + quantity, revision: balance.revision + 1 };
}

export async function moveStock({ organizationId, userId }, command, hooks = {}) {
  const { operationId, fromId, toId, fromRevision, toRevision, quantity } = command;
  if (!Number.isSafeInteger(quantity) || quantity <= 0 || fromId === toId) throw new Error('invalid-move');
  const request = { fromId, toId, fromRevision, toRevision, quantity };
  const operationKey = { organizationId, operationId };
  const connection = await connect();

  try {
    return await connection.transaction(async (session) => {
      const previous = await Operation.findOne(operationKey).session(session).lean();
      if (previous) return existingReceipt(previous, userId, request);

      const balances = await Balance.find({ organizationId, _id: { $in: [fromId, toId] } }).session(session).lean();
      const from = balances.find(({ _id }) => String(_id) === fromId);
      const to = balances.find(({ _id }) => String(_id) === toId);
      if (!from || !to) throw new Error('balance-not-found');
      if (from.revision !== fromRevision || to.revision !== toRevision) throw new Error('stale-revision');
      if (from.quantity < quantity || !Number.isSafeInteger(to.quantity + quantity)) throw new Error('invalid-quantity');
      await hooks.afterRead?.();

      const source = await updateBalance(organizationId, from, -quantity, session);
      await hooks.afterDebit?.();
      const destination = await updateBalance(organizationId, to, quantity, session);
      const receipt = { operationId, quantity, source, destination };
      await Movement.create([{ ...operationKey, userId, receipt }], { session });
      await Operation.create([{ ...operationKey, userId, command: request, receipt }], { session });
      return receipt;
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const winner = await Operation.findOne(operationKey).lean();
    if (!winner) throw error;
    return existingReceipt(winner, userId, request);
  }
}
