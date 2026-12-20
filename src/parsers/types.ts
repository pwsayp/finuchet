import type { BankId, TransactionType } from '@/types';
import type { PdfPageData } from './pdfExtractor';

export interface ParsedTransactionDraft {
  bankId: BankId;
  date: string;
  amount: number;
  rawDirection: 'in' | 'out';
  currency: string;
  type: TransactionType;
  description: string;
  merchant?: string;
  bankCategory?: string;
  mcc?: string;
  cardLast4?: string;
  authCode?: string;
}

export interface StatementSummary {
  periodStart?: string;
  periodEnd?: string;
  accountHolder?: string;
  accountNumber?: string;
  expectedIncome?: number;
  expectedExpense?: number;
  parsedIncome: number;
  parsedExpense: number;
}

export interface ParseResult {
  bankId: BankId;
  transactions: ParsedTransactionDraft[];
  summary: StatementSummary;
  warnings: string[];
}

export interface BankPdfParser {
  readonly bankId: BankId;
  detect(pages: PdfPageData[]): boolean;
  parsePages(pages: PdfPageData[]): ParseResult;
}
