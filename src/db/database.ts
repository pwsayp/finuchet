import Dexie, { type EntityTable } from 'dexie';
import type {
  CategorizationRule,
  Category,
  ImportBatch,
  Transaction,
} from '@/types';

export class FinUchetDB extends Dexie {
  transactions!: EntityTable<Transaction, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  rules!: EntityTable<CategorizationRule, 'id'>;
  importBatches!: EntityTable<ImportBatch, 'id'>;

  constructor() {
    super('finuchet_db');

    this.version(1).stores({
      transactions:
        'id, &hash, bankId, date, type, categoryId, needsReview, importBatchId',
      categories: 'id, name, type',
      rules: 'id, categoryId, priority, enabled, bankId',
      importBatches: 'id, bankId, importedAt',
    });

    this.version(2).stores({
      transactions:
        'id, &hash, bankId, date, type, categoryId, needsReview, importBatchId, splitGroupId',
      categories: 'id, name, type',
      rules: 'id, categoryId, priority, enabled, bankId',
      importBatches: 'id, bankId, importedAt',
    });
  }
}

export const db = new FinUchetDB();
