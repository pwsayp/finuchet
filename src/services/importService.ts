import { db } from '@/db/database';
import {
  parseStatementFile,
  type ParsedTransactionDraft,
  type ParseResult,
} from '@/parsers';
import { matchRule } from '@/rules/matcher';
import type { BankId, ImportBatch, Transaction } from '@/types';

/**
 * Deterministic 64-bit-like hash (two 32-bit FNV-1a passes) for fast,
 * offline-safe transaction deduplication across overlapping PDF statements.
 */
export function computeTransactionHash(
  draft: Pick<
    ParsedTransactionDraft,
    'bankId' | 'date' | 'amount' | 'rawDirection' | 'description'
  >,
  occurrenceIndex: number
): string {
  const normalizedDesc = draft.description
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const payload = [
    draft.bankId,
    draft.date,
    draft.amount.toFixed(2),
    draft.rawDirection,
    normalizedDesc,
    String(occurrenceIndex),
  ].join('|');

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${draft.bankId}_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface PreviewTransactionRow {
  draft: ParsedTransactionDraft;
  hash: string;
  isDuplicate: boolean;
  resolvedType: Transaction['type'];
  categoryId?: string;
  ruleId?: string;
  needsReview: boolean;
}

export interface ImportPreview {
  fileName: string;
  parseResult: ParseResult;
  rows: PreviewTransactionRow[];
  totalRows: number;
  newRows: number;
  duplicateRows: number;
  autoCategorizedRows: number;
  needsReviewRows: number;
}

export async function prepareImportPreview(
  file: File,
  explicitBankId?: BankId
): Promise<ImportPreview> {
  const parseResult = await parseStatementFile(file, explicitBankId);
  const rules = await db.rules.toArray();

  // Compute occurrence index per identical signature inside this statement
  // so two identical transactions in the same minute (e.g. 2 scooter rides) are both kept!
  const occurrenceCounters = new Map<string, number>();
  const hashedDrafts = parseResult.transactions.map((draft) => {
    const baseKey = `${draft.bankId}|${draft.date}|${draft.amount.toFixed(2)}|${draft.rawDirection}|${draft.description.toLowerCase().replace(/\s+/g, ' ').trim()}`;
    const occ = occurrenceCounters.get(baseKey) ?? 0;
    occurrenceCounters.set(baseKey, occ + 1);
    return {
      draft,
      hash: computeTransactionHash(draft, occ),
    };
  });

  const existingHashes = new Set<string>();
  const allHashes = hashedDrafts.map((h) => h.hash);
  if (allHashes.length > 0) {
    const found = await db.transactions
      .where('hash')
      .anyOf(allHashes)
      .toArray();
    for (const tx of found) {
      existingHashes.add(tx.hash);
    }
  }

  let newRows = 0;
  let duplicateRows = 0;
  let autoCategorizedRows = 0;
  let needsReviewRows = 0;

  const rows: PreviewTransactionRow[] = hashedDrafts.map(({ draft, hash }) => {
    const isDuplicate = existingHashes.has(hash);
    const matched = matchRule(draft, rules);

    let resolvedType = draft.type;
    let categoryId: string | undefined;
    let ruleId: string | undefined;

    if (matched) {
      categoryId = matched.categoryId;
      ruleId = matched.id;
      if (matched.setTransactionType) {
        resolvedType = matched.setTransactionType;
      }
    } else if (draft.type === 'transfer') {
      // Parser already recognized own-account transfer (e.g. matching accountHolder)
      categoryId = 'transfers';
    }

    const needsReview = !categoryId;

    if (isDuplicate) {
      duplicateRows++;
    } else {
      newRows++;
      if (needsReview) needsReviewRows++;
      else autoCategorizedRows++;
    }

    return {
      draft,
      hash,
      isDuplicate,
      resolvedType,
      categoryId,
      ruleId,
      needsReview,
    };
  });

  return {
    fileName: file.name,
    parseResult,
    rows,
    totalRows: rows.length,
    newRows,
    duplicateRows,
    autoCategorizedRows,
    needsReviewRows,
  };
}

export async function commitImportPreview(
  preview: ImportPreview
): Promise<ImportBatch> {
  const batchId = crypto.randomUUID();
  const batch: ImportBatch = {
    id: batchId,
    bankId: preview.parseResult.bankId,
    fileName: preview.fileName,
    importedAt: new Date().toISOString(),
    periodStart: preview.parseResult.summary.periodStart,
    periodEnd: preview.parseResult.summary.periodEnd,
    totalRows: preview.totalRows,
    addedRows: preview.newRows,
    skippedDuplicates: preview.duplicateRows,
  };

  const toInsert: Transaction[] = preview.rows
    .filter((r) => !r.isDuplicate)
    .map((r) => ({
      id: crypto.randomUUID(),
      hash: r.hash,
      bankId: r.draft.bankId,
      date: r.draft.date,
      amount: r.draft.amount,
      rawDirection: r.draft.rawDirection,
      currency: r.draft.currency,
      type: r.resolvedType,
      description: r.draft.description,
      merchant: r.draft.merchant,
      bankCategory: r.draft.bankCategory,
      mcc: r.draft.mcc,
      cardLast4: r.draft.cardLast4,
      authCode: r.draft.authCode,
      categoryId: r.categoryId,
      ruleId: r.ruleId,
      isManualCategory: false,
      needsReview: r.needsReview,
      importBatchId: batchId,
    }));

  await db.transaction('rw', db.importBatches, db.transactions, async () => {
    await db.importBatches.add(batch);
    if (toInsert.length > 0) {
      await db.transactions.bulkAdd(toInsert);
    }
  });

  return batch;
}

export async function deleteImportBatch(batchId: string): Promise<number> {
  let deleted = 0;
  await db.transaction('rw', db.importBatches, db.transactions, async () => {
    deleted = await db.transactions
      .where('importBatchId')
      .equals(batchId)
      .delete();
    await db.importBatches.delete(batchId);
  });
  return deleted;
}
