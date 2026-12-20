import type { BankStatementParser, ParseResult } from '../types';

/**
 * Парсер выписок Яндекс Банка.
 * Реализация будет настроена под реальный формат выписок после их анализа.
 */
export const yandexParser: BankStatementParser = {
  bankId: 'yandex',
  canParse(file: File): boolean {
    const name = file.name.toLowerCase();
    return name.endsWith('.pdf') || name.endsWith('.csv') || name.endsWith('.xlsx');
  },
  async parse(file: File): Promise<ParseResult> {
    return {
      bankId: 'yandex',
      transactions: [],
      warnings: [
        `Парсер Яндекс Банка для файла «${file.name}» ещё не настроен под формат выписки.`,
      ],
    };
  },
};
