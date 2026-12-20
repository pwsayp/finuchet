import type {
  CategorizationRule,
  Transaction,
  TransactionType,
} from '@/types';
import { BANK_CATEGORY_HINTS, MCC_CATEGORY_MAP } from './dictionaries';

export type MatchableTransaction = Pick<
  Transaction,
  'bankId' | 'type' | 'description' | 'merchant' | 'bankCategory' | 'mcc'
> & {
  rawDirection?: Transaction['rawDirection'];
};

function getTargetValues(
  tx: MatchableTransaction,
  field: CategorizationRule['field']
): string[] {
  switch (field) {
    case 'description':
      return [tx.description];
    case 'merchant':
      return tx.merchant ? [tx.merchant] : [];
    case 'bankCategory':
      return tx.bankCategory ? [tx.bankCategory] : [];
    case 'mcc':
      return tx.mcc ? [tx.mcc] : [];
    case 'any':
      return [tx.description, tx.merchant, tx.bankCategory, tx.mcc].filter(
        (v): v is string => Boolean(v)
      );
  }
}

function matchesPattern(
  value: string,
  pattern: string,
  matchType: CategorizationRule['matchType']
): boolean {
  const normalizedValue = value.trim().toLowerCase();
  const normalizedPattern = pattern.trim().toLowerCase();
  if (!normalizedPattern) return false;

  switch (matchType) {
    case 'contains':
      return normalizedValue.includes(normalizedPattern);
    case 'exact':
      return normalizedValue === normalizedPattern;
    case 'startsWith':
      return normalizedValue.startsWith(normalizedPattern);
    case 'regex':
      try {
        return new RegExp(pattern, 'i').test(value);
      } catch {
        return false;
      }
  }
}

export function matchRule(
  tx: MatchableTransaction,
  rules: CategorizationRule[]
): CategorizationRule | null {
  const activeRules = rules
    .filter((r) => r.enabled)
    .sort((a, b) => a.priority - b.priority);

  for (const rule of activeRules) {
    if (rule.bankId && rule.bankId !== tx.bankId) continue;
    if (rule.transactionType && rule.transactionType !== tx.type) continue;

    // Direction safety: don't let an explicit expense rule turn an inflow into an expense
    // or an explicit income rule turn an outflow into an income.
    if (tx.rawDirection === 'in' && rule.setTransactionType === 'expense') continue;
    if (tx.rawDirection === 'out' && rule.setTransactionType === 'income') continue;

    const values = getTargetValues(tx, rule.field);
    if (values.some((v) => matchesPattern(v, rule.pattern, rule.matchType))) {
      return rule;
    }
  }

  return null;
}

export interface ClassificationOutcome {
  categoryId?: string;
  ruleId?: string;
  type: TransactionType;
  needsReview: boolean;
}

const INCOME_CATEGORIES = new Set(['salary', 'cashback', 'refund', 'transfers_in']);

/**
 * Classifies a transaction using:
 * 1. Explicit categorization rules (in priority order)
 * 2. Parser-identified own-account transfer
 * 3. MCC dictionary fallback (for expenses)
 * 4. Bank-reported category hints fallback (e.g. Sber КАТЕГОРИЯ)
 */
export function classifyTransaction(
  tx: MatchableTransaction,
  rules: CategorizationRule[]
): ClassificationOutcome {
  // 1. Explicit rules
  const matched = matchRule(tx, rules);
  if (matched) {
    const resolvedType = matched.setTransactionType ?? tx.type;
    return {
      categoryId: matched.categoryId,
      ruleId: matched.id,
      type: resolvedType,
      needsReview: false,
    };
  }

  // 2. Own transfer already detected by parser
  if (tx.type === 'transfer') {
    return {
      categoryId: 'transfers',
      type: 'transfer',
      needsReview: false,
    };
  }

  // 3. MCC dictionary fallback (for expenses)
  const cleanMcc = tx.mcc?.replace(/\D/g, '').trim();
  if (cleanMcc && tx.type === 'expense' && MCC_CATEGORY_MAP[cleanMcc]) {
    return {
      categoryId: MCC_CATEGORY_MAP[cleanMcc],
      type: 'expense',
      needsReview: false,
    };
  }

  // 4. Bank category hints (e.g. Sber "Супермаркеты", "Такси", "Аптеки")
  if (tx.bankCategory) {
    const lowerBankCat = tx.bankCategory.toLowerCase();
    for (const hint of BANK_CATEGORY_HINTS) {
      if (!hint.keywords.some((kw) => lowerBankCat.includes(kw))) continue;

      if (hint.setTransactionType === 'transfer') {
        return {
          categoryId: hint.categoryId,
          type: 'transfer',
          needsReview: false,
        };
      }
      if (tx.type === 'income' && INCOME_CATEGORIES.has(hint.categoryId)) {
        return {
          categoryId: hint.categoryId,
          type: 'income',
          needsReview: false,
        };
      }
      if (tx.type === 'expense' && !INCOME_CATEGORIES.has(hint.categoryId)) {
        return {
          categoryId: hint.categoryId,
          type: 'expense',
          needsReview: false,
        };
      }
    }
  }

  return {
    categoryId: undefined,
    type: tx.type,
    needsReview: true,
  };
}
