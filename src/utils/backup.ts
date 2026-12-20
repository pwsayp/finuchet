import { db } from '@/db/database';
import type {
  CategorizationRule,
  Category,
  ImportBatch,
  Transaction,
} from '@/types';

export interface FinUchetBackup {
  version: 1;
  exportedAt: string;
  categories: Category[];
  rules: CategorizationRule[];
  transactions: Transaction[];
  importBatches: ImportBatch[];
}

export async function buildBackupPayload(): Promise<FinUchetBackup> {
  const [categories, rules, transactions, importBatches] = await Promise.all([
    db.categories.toArray(),
    db.rules.toArray(),
    db.transactions.toArray(),
    db.importBatches.toArray(),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    categories,
    rules,
    transactions,
    importBatches,
  };
}

export async function downloadBackupJson(): Promise<void> {
  const payload = await buildBackupPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const datePart = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `finuchet-backup-${datePart}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function restoreBackupFromFile(
  file: File,
  mode: 'replace' | 'merge'
): Promise<{ transactions: number; rules: number; categories: number }> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<FinUchetBackup>;

  if (
    parsed.version !== 1 ||
    !Array.isArray(parsed.transactions) ||
    !Array.isArray(parsed.categories) ||
    !Array.isArray(parsed.rules)
  ) {
    throw new Error('Неверный формат файла резервной копии FinUchet.');
  }

  const categories = parsed.categories;
  const rules = parsed.rules;
  const transactions = parsed.transactions;
  const importBatches = Array.isArray(parsed.importBatches)
    ? parsed.importBatches
    : [];

  await db.transaction(
    'rw',
    db.categories,
    db.rules,
    db.transactions,
    db.importBatches,
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.categories.clear(),
          db.rules.clear(),
          db.transactions.clear(),
          db.importBatches.clear(),
        ]);
      }

      if (categories.length > 0) await db.categories.bulkPut(categories);
      if (rules.length > 0) await db.rules.bulkPut(rules);
      if (importBatches.length > 0) await db.importBatches.bulkPut(importBatches);

      if (transactions.length > 0) {
        if (mode === 'replace') {
          await db.transactions.bulkPut(transactions);
        } else {
          const existingHashes = new Set(
            (await db.transactions.toArray()).map((t) => t.hash)
          );
          const fresh = transactions.filter((t) => !existingHashes.has(t.hash));
          if (fresh.length > 0) {
            await db.transactions.bulkAdd(fresh);
          }
        }
      }
    }
  );

  return {
    transactions: transactions.length,
    rules: rules.length,
    categories: categories.length,
  };
}
