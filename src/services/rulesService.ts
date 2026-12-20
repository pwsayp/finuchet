import { db } from '@/db/database';
import { classifyTransaction } from '@/rules/matcher';
import type { CategorizationRule, Transaction } from '@/types';

export interface ReapplyOptions {
  /** If true, also overwrite manually categorized transactions */
  includeManual?: boolean;
  /** If true, only touch transactions that currently have no category */
  onlyUncategorized?: boolean;
}

export async function applyRulesToTransactions(
  options: ReapplyOptions = {}
): Promise<{ updatedCount: number }> {
  const [rules, transactions] = await Promise.all([
    db.rules.toArray(),
    db.transactions.toArray(),
  ]);

  const toUpdate: Transaction[] = [];

  for (const tx of transactions) {
    if (tx.isManualCategory && !options.includeManual) continue;
    if (options.onlyUncategorized && tx.categoryId) continue;

    const classified = classifyTransaction(tx, rules);
    if (classified.categoryId) {
      const changed =
        tx.categoryId !== classified.categoryId ||
        tx.ruleId !== classified.ruleId ||
        tx.type !== classified.type ||
        tx.needsReview !== classified.needsReview ||
        tx.isManualCategory !== false;

      if (changed) {
        toUpdate.push({
          ...tx,
          categoryId: classified.categoryId,
          ruleId: classified.ruleId,
          type: classified.type,
          isManualCategory: false,
          needsReview: classified.needsReview,
        });
      }
    }
  }

  if (toUpdate.length > 0) {
    await db.transactions.bulkPut(toUpdate);
  }

  return { updatedCount: toUpdate.length };
}

export async function createRuleAndApply(
  input: Omit<CategorizationRule, 'id' | 'createdAt'>,
  applyNow = true
): Promise<{ rule: CategorizationRule; updatedCount: number }> {
  const rule: CategorizationRule = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };

  await db.rules.add(rule);

  let updatedCount = 0;
  if (applyNow && rule.enabled) {
    const res = await applyRulesToTransactions({ includeManual: false });
    updatedCount = res.updatedCount;
  }

  return { rule, updatedCount };
}
