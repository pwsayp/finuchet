import type { BankStatementParser, ParseResult } from '../types';

/**
 * Парсер выписок Сбера.
 * Реализация будет настроена под реальный формат выписок после их анализа.
 */
export const sberParser: BankStatementParser = {
  bankId: 'sber',
  canParse(file: File): boolean {
    const name = file.name.toLowerCase();
    return name.endsWith('.pdf') || name.endsWith('.csv') || name.endsWith('.xlsx');
  },
  async parse(file: File): Promise<ParseResult> {
    return {
      bankId: 'sber',
      transactions: [],
      warnings: [
        `Парсер Сбера для файла «${file.name}» ещё не настроен под формат выписки.`,
      ],
    };
  },
};
