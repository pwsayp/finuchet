import type { BankId, TransactionType } from '@/types';

export interface ParsedTransactionDraft {
  bankId: BankId;
  date: string;
  amount: number;
  currency: string;
  type: TransactionType;
  description: string;
  merchant?: string;
  bankCategory?: string;
  mcc?: string;
  raw?: Record<string, unknown>;
}

export interface ParseResult {
  bankId: BankId;
  transactions: ParsedTransactionDraft[];
  warnings: string[];
}

export interface BankStatementParser {
  readonly bankId: BankId;
  canParse(file: File): boolean;
  parse(file: File): Promise<ParseResult>;
}
