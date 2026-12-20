export type BankId = 'sber' | 'tinvest' | 'yandex';

export interface BankMeta {
  id: BankId;
  name: string;
  shortName: string;
  accentColor: string;
  supportedExtensions: string[];
}

export const BANKS: Record<BankId, BankMeta> = {
  sber: {
    id: 'sber',
    name: 'Сбер',
    shortName: 'Сбер',
    accentColor: '#21A038',
    supportedExtensions: ['.pdf', '.csv', '.xlsx'],
  },
  tinvest: {
    id: 'tinvest',
    name: 'Т-Инвестиции',
    shortName: 'Т-Инвест',
    accentColor: '#FFDD2D',
    supportedExtensions: ['.pdf', '.csv', '.xlsx'],
  },
  yandex: {
    id: 'yandex',
    name: 'Яндекс Банк',
    shortName: 'Яндекс',
    accentColor: '#FC3F1D',
    supportedExtensions: ['.pdf', '.csv', '.xlsx'],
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
  /** ISO date string (YYYY-MM-DD or full ISO timestamp) */
  date: string;
  /** Positive numeric amount; direction is represented by `type` */
  amount: number;
  currency: string;
  type: TransactionType;
  description: string;
  merchant?: string;
  bankCategory?: string;
  mcc?: string;
  categoryId?: string;
  ruleId?: string;
  isManualCategory: boolean;
  needsReview: boolean;
  importBatchId: string;
  note?: string;
  raw?: Record<string, unknown>;
}

export interface ImportBatch {
  id: string;
  bankId: BankId;
  fileName: string;
  importedAt: string;
  totalRows: number;
  addedRows: number;
  skippedDuplicates: number;
}
