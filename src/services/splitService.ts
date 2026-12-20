import { db } from '@/db/database';
import type { Transaction, TransactionType } from '@/types';

export interface SplitPartInput {
  amount: number;
  type: TransactionType;
  categoryId?: string;
  note?: string;
}

const SPLIT_HASH_SUFFIX_RE = /__split_\d+$/;

export function getBaseTransactionHash(hash: string): string {
  return hash.replace(SPLIT_HASH_SUFFIX_RE, '');
}

/**
 * Pure builder that constructs split Transaction records from a base transaction.
 * Part 0 preserves the original transaction's `id` and `hash` so future overlapping
 * PDF imports still deduplicate cleanly without re-adding the original transaction.
 */
export function buildSplitTransactions(
  baseTx: Transaction,
  parts: SplitPartInput[],
  totalAmountOverride?: number
): Transaction[] {
  if (parts.length < 2) {
    throw new Error('Для разделения нужно минимум 2 части.');
  }

  const totalAmount = totalAmountOverride ?? baseTx.originalAmount ?? baseTx.amount;
  const totalCents = Math.round(totalAmount * 100);

  let sumCents = 0;
  for (const part of parts) {
    const partCents = Math.round(part.amount * 100);
    if (!Number.isFinite(part.amount) || partCents <= 0) {
      throw new Error('Сумма каждой части должна быть больше нуля.');
    }
    sumCents += partCents;
  }

  if (Math.abs(sumCents - totalCents) > 0) {
    throw new Error(
      `Сумма частей (${(sumCents / 100).toFixed(2)}) не совпадает с исходной суммой (${(totalCents / 100).toFixed(2)}).`
    );
  }

  const baseHash = getBaseTransactionHash(baseTx.hash);
  const splitGroupId = baseTx.splitGroupId ?? baseTx.id;
  const roundedTotal = totalCents / 100;

  return parts.map((part, idx) => {
    const partAmount = Math.round(part.amount * 100) / 100;
    const isPrimary = idx === 0;
    return {
      ...baseTx,
      id: isPrimary ? splitGroupId : crypto.randomUUID(),
      hash: isPrimary ? baseHash : `${baseHash}__split_${idx}`,
      amount: partAmount,
      type: part.type,
      categoryId: part.categoryId || undefined,
      ruleId: undefined,
      isManualCategory: true,
      needsReview: !part.categoryId,
      note: part.note?.trim() || undefined,
      splitGroupId,
      originalAmount: roundedTotal,
    };
  });
}

/**
 * Splits a transaction (or re-splits an existing split group) atomically in IndexedDB.
 */
export async function splitTransaction(
  txId: string,
  parts: SplitPartInput[]
): Promise<Transaction[]> {
  const target = await db.transactions.get(txId);
  if (!target) {
    throw new Error('Операция не найдена.');
  }

  const existingGroup = target.splitGroupId
    ? await db.transactions
        .where('splitGroupId')
        .equals(target.splitGroupId)
        .toArray()
    : [target];

  // Primary row holds the original base hash & id
  const primary =
    existingGroup.find((t) => t.id === (target.splitGroupId ?? target.id)) ??
    existingGroup[0];

  const totalAmount =
    primary.originalAmount ??
    existingGroup.reduce((sum, t) => sum + Math.round(t.amount * 100), 0) / 100;

  const built = buildSplitTransactions(primary, parts, totalAmount);

  await db.transaction('rw', db.transactions, async () => {
    const oldIds = existingGroup.map((t) => t.id);
    if (oldIds.length > 0) {
      await db.transactions.bulkDelete(oldIds);
    }
    await db.transactions.bulkAdd(built);
  });

  return built;
}

/**
 * Merges a split group back into a single original transaction atomically.
 */
export async function unsplitTransaction(
  splitGroupId: string
): Promise<Transaction | null> {
  const group = await db.transactions
    .where('splitGroupId')
    .equals(splitGroupId)
    .toArray();

  if (group.length === 0) return null;

  const primary =
    group.find((t) => t.id === splitGroupId) ??
    group.find((t) => !SPLIT_HASH_SUFFIX_RE.test(t.hash)) ??
    group[0];

  const restoredAmount =
    primary.originalAmount ??
    group.reduce((sum, t) => sum + Math.round(t.amount * 100), 0) / 100;

  const restored: Transaction = {
    ...primary,
    id: splitGroupId,
    hash: getBaseTransactionHash(primary.hash),
    amount: Math.round(restoredAmount * 100) / 100,
    type: primary.rawDirection === 'in' ? 'income' : 'expense',
    categoryId: undefined,
    ruleId: undefined,
    isManualCategory: false,
    needsReview: true,
    note: undefined,
    splitGroupId: undefined,
    originalAmount: undefined,
  };

  await db.transaction('rw', db.transactions, async () => {
    await db.transactions.bulkDelete(group.map((t) => t.id));
    await db.transactions.add(restored);
  });

  return restored;
}
