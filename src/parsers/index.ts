import type { BankId } from '@/types';
import { sberParser } from './sber';
import { tinvestParser } from './tinvest';
import { yandexParser } from './yandex';
import type { BankStatementParser } from './types';

export const PARSERS: Record<BankId, BankStatementParser> = {
  sber: sberParser,
  tinvest: tinvestParser,
  yandex: yandexParser,
};

export function getParser(bankId: BankId): BankStatementParser {
  return PARSERS[bankId];
}

export * from './types';
