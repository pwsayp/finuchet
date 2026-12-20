import type { BankStatementParser, ParseResult } from '../types';

/**
 * Парсер выписок Т-Инвестиций.
 * Реализация будет настроена под реальный формат выписок после их анализа.
 */
export const tinvestParser: BankStatementParser = {
  bankId: 'tinvest',
  canParse(file: File): boolean {
    const name = file.name.toLowerCase();
    return name.endsWith('.pdf') || name.endsWith('.csv') || name.endsWith('.xlsx');
  },
  async parse(file: File): Promise<ParseResult> {
    return {
      bankId: 'tinvest',
      transactions: [],
      warnings: [
        `Парсер Т-Инвестиций для файла «${file.name}» ещё не настроен под формат выписки.`,
      ],
    };
  },
};
