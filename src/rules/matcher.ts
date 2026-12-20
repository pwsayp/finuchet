import type { CategorizationRule, Transaction } from '@/types';

type MatchableTransaction = Pick<
  Transaction,
  'bankId' | 'type' | 'description' | 'merchant' | 'bankCategory' | 'mcc'
>;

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

    const values = getTargetValues(tx, rule.field);
    if (values.some((v) => matchesPattern(v, rule.pattern, rule.matchType))) {
      return rule;
    }
  }

  return null;
}
