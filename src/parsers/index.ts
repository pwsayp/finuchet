import type { BankId } from '@/types';
import { extractPdfPagesFromFile, type PdfPageData } from './pdfExtractor';
import { sberPdfParser } from './sber';
import { tbankPdfParser } from './tbank';
import { yandexPdfParser } from './yandex';
import type { BankPdfParser, ParseResult } from './types';

export const PDF_PARSERS: Record<BankId, BankPdfParser> = {
  sber: sberPdfParser,
  tbank: tbankPdfParser,
  yandex: yandexPdfParser,
};

export function detectBankFromPages(pages: PdfPageData[]): BankId | null {
  for (const parser of Object.values(PDF_PARSERS)) {
    if (parser.detect(pages)) {
      return parser.bankId;
    }
  }
  return null;
}

export function parsePdfPages(
  pages: PdfPageData[],
  explicitBankId?: BankId
): ParseResult {
  const bankId = explicitBankId ?? detectBankFromPages(pages);
  if (!bankId) {
    throw new Error(
      'Не удалось определить банк по содержимому PDF. Выберите банк вручную или проверьте, что это выписка Сбера, Т-Банка или Яндекс Банка.'
    );
  }
  return PDF_PARSERS[bankId].parsePages(pages);
}

export async function parseStatementFile(
  file: File,
  explicitBankId?: BankId
): Promise<ParseResult> {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Сейчас поддерживаются PDF-выписки Сбера, Т-Банка и Яндекс Банка.');
  }
  const pages = await extractPdfPagesFromFile(file);
  return parsePdfPages(pages, explicitBankId);
}

export * from './types';
export * from './pdfExtractor';
