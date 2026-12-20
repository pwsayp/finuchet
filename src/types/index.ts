export type BankId = 'sber' | 'tbank' | 'yandex';

export interface BankMeta {
  id: BankId;
  name: string;
  shortName: string;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  supportedExtensions: string[];
}

export const BANKS: Record<BankId, BankMeta> = {
  sber: {
    id: 'sber',
    name: 'Сбер',
    shortName: 'Сбер',
    accentColor: '#21A038',
    badgeBg: 'rgba(33, 160, 56, 0.15)',
    badgeText: '#4ade80',
    supportedExtensions: ['.pdf'],
  },
  tbank: {
    id: 'tbank',
    name: 'Т-Банк',
    shortName: 'Т-Банк',
    accentColor: '#FFDD2D',
    badgeBg: 'rgba(255, 221, 45, 0.15)',
    badgeText: '#fde047',
    supportedExtensions: ['.pdf'],
  },
  yandex: {
    id: 'yandex',
    name: 'Яндекс Банк',
    shortName: 'Яндекс',
    accentColor: '#FC3F1D',
    badgeBg: 'rgba(252, 63, 29, 0.15)',
    badgeText: '#fb923c',
    supportedExtensions: ['.pdf'],
  },
};

export type TransactionType = 'expense' | 'income' | 'transfer';

export interface Category {
  id: string;
  name: string;
  type: TransactionType | 'any';
  color: string;
  isSystem?: boolean;
}

export type RuleMatchField =
  | 'any'
  | 'description'
  | 'merchant'
  | 'bankCategory'
  | 'mcc';

export type RuleMatchType = 'contains' | 'exact' | 'startsWith' | 'regex';

export interface CategorizationRule {
  id: string;
  name: string;
  categoryId: string;
  /** Optional override for transaction type (e.g. force matching rows to 'transfer') */
  setTransactionType?: TransactionType;
  priority: number;
  enabled: boolean;
  field: RuleMatchField;
  matchType: RuleMatchType;
  pattern: string;
  bankId?: BankId;
  transactionType?: TransactionType;
  createdAt: string;
}

export interface Transaction {
  id: string;
  /** Deterministic hash for deduplicating overlapping bank statements */
  hash: string;
  bankId: BankId;
  /** ISO datetime string (YYYY-MM-DDTHH:mm:00) */
  date: string;
  /** Positive numeric amount; direction is represented by `type` */
  amount: number;
  /** Original sign from bank statement (+1 for inflow, -1 for outflow) */
  rawDirection: 'in' | 'out';
  currency: string;
  type: TransactionType;
  description: string;
  merchant?: string;
  bankCategory?: string;
  mcc?: string;
  cardLast4?: string;
  authCode?: string;
  categoryId?: string;
  ruleId?: string;
  isManualCategory: boolean;
  needsReview: boolean;
  importBatchId: string;
  note?: string;
  /** Shared ID linking parts of a split transaction (equals the original tx id) */
  splitGroupId?: string;
  /** Original full transaction amount before splitting */
  originalAmount?: number;
}

export interface ImportBatch {
  id: string;
  bankId: BankId;
  fileName: string;
  importedAt: string;
  periodStart?: string;
  periodEnd?: string;
  totalRows: number;
  addedRows: number;
  skippedDuplicates: number;
}
