import type { ParsedTransactionDraft } from './types';

export interface ParsedMoney {
  value: number;
  sign: 'plus' | 'minus' | 'none';
  currency: string;
}

export function parseRuMoney(raw: string): ParsedMoney | null {
  const cleaned = raw
    .replace(/\u00A0/g, ' ')
    .replace(/\u202F/g, ' ')
    .trim();

  const match = cleaned.match(
    /^([+\-–−])?\s*(\d{1,3}(?:[\s]\d{3})*(?:[.,]\d{2})|\d+(?:[.,]\d{2}))\s*(₽|RUB|USD|EUR|\$|€)?$/i
  );
  if (!match) return null;

  const signChar = match[1];
  const numberPart = match[2].replace(/\s+/g, '').replace(',', '.');
  const currencyRaw = match[3] || '₽';

  const value = Number.parseFloat(numberPart);
  if (!Number.isFinite(value)) return null;

  let sign: ParsedMoney['sign'] = 'none';
  if (signChar === '+') sign = 'plus';
  else if (signChar === '-' || signChar === '–' || signChar === '−') sign = 'minus';

  const currency =
    currencyRaw === '₽' || currencyRaw.toUpperCase() === 'RUB'
      ? 'RUB'
      : currencyRaw === '$'
        ? 'USD'
        : currencyRaw === '€'
          ? 'EUR'
          : currencyRaw.toUpperCase();

  return { value: Math.round(value * 100) / 100, sign, currency };
}

export function toIsoDateTime(ddmmyyyy: string, hhmm = '00:00'): string {
  const [dd, mm, yyyy] = ddmmyyyy.split('.');
  const [hh, min] = hhmm.split(':');
  return `${yyyy}-${mm}-${dd}T${hh.padStart(2, '0')}:${min.padStart(2, '0')}:00`;
}

export function toIsoDate(ddmmyyyy: string): string {
  const [dd, mm, yyyy] = ddmmyyyy.split('.');
  return `${yyyy}-${mm}-${dd}`;
}

export function extractPeriodFromText(text: string): {
  periodStart?: string;
  periodEnd?: string;
} {
  const match = text.match(
    /(?:с\s+)?(\d{2}\.\d{2}\.\d{4})\s*(?:по|—|–|-)\s*(\d{2}\.\d{2}\.\d{4})/i
  );
  if (!match) return {};
  return {
    periodStart: toIsoDate(match[1]),
    periodEnd: toIsoDate(match[2]),
  };
}

/**
 * Checks if description references the account owner's own full/short name.
 * Example accountHolder: "Иванов Иван Иванович"
 * Matches: "Иван Иванович И." (Yandex), "И. Иван Иванович" (Sber).
 */
export function mentionsAccountHolder(
  description: string,
  accountHolder?: string
): boolean {
  if (!accountHolder) return false;
  const parts = accountHolder
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length < 2) return false;

  const [lastName, firstName, middleName] = parts;
  const descLower = description.toLowerCase();
  const firstLower = firstName.toLowerCase();
  const lastInitial = lastName[0].toLowerCase();

  if (middleName) {
    const middleLower = middleName.toLowerCase();
    // "Иван Иванович И." or "И. Иван Иванович"
    if (
      descLower.includes(`${firstLower} ${middleLower} ${lastInitial}.`) ||
      descLower.includes(`${lastInitial}. ${firstLower} ${middleLower}`)
    ) {
      return true;
    }
  }

  return descLower.includes(accountHolder.toLowerCase());
}

export function extractMerchantAndMcc(description: string): {
  merchant?: string;
  mcc?: string;
} {
  // Yandex format: "Оплата товаров и услуг YANDEX*5411*LAVKA"
  const yandexMcc = description.match(/YANDEX\*(\d{4})\*([A-Z0-9._-]+)/i);
  if (yandexMcc) {
    return {
      mcc: yandexMcc[1],
      merchant: `YANDEX ${yandexMcc[2]}`.trim(),
    };
  }

  // Yandex QR: "Оплата СБП QR (Дикси 78368)" / "Оплата Сбер QR (Булочная Все Дома_P_QR)"
  const qrMatch = description.match(/QR\s*\(([^)]+)\)/i);
  if (qrMatch) {
    return {
      merchant: qrMatch[1].replace(/_P_QR$/i, '').trim(),
    };
  }

  // Yandex card purchase: "Оплата товаров и услуг Beeline"
  const yandexPay = description.match(/^Оплата товаров и услуг\s+(.+)$/i);
  if (yandexPay) {
    return { merchant: yandexPay[1].trim() };
  }

  // T-Bank purchase: "Оплата в PYATEROCHKA 16753 SANKT-PETERBU RUS"
  const tbankPay = description.match(/^Оплата (?:в|услуг)\s+(.+)$/i);
  if (tbankPay) {
    const cleaned = tbankPay[1]
      .replace(/\s+(?:MOSKVA|MOSCOW|SANKT-PETERBU|ST PETERSBURG|KOLPINO|PETERGOF|KRASNOOBSK|PODOL\?SK|CHELYABINSK)\s+(?:RUS|RU)$/i, '')
      .replace(/\s+(?:RUS|RU)$/i, '')
      .trim();
    return { merchant: cleaned || tbankPay[1].trim() };
  }

  // Sber: strip ". Операция по карте ****1234" / ". Операция по счету ****5678"
  const sberClean = description
    .replace(/\.\s*Операция по (?:карте|счету)\s+\*+\d{4}.*$/i, '')
    .trim();
  if (sberClean && sberClean !== description) {
    return { merchant: sberClean };
  }

  return {};
}

export function computeParsedTotals(transactions: ParsedTransactionDraft[]): {
  parsedIncome: number;
  parsedExpense: number;
} {
  let incomeCents = 0;
  let expenseCents = 0;
  for (const tx of transactions) {
    const cents = Math.round(tx.amount * 100);
    if (tx.rawDirection === 'in') {
      incomeCents += cents;
    } else {
      expenseCents += cents;
    }
  }
  return {
    parsedIncome: incomeCents / 100,
    parsedExpense: expenseCents / 100,
  };
}
