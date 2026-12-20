import type { PdfPageData } from '../pdfExtractor';
import { cleanPdfText, joinWrappedLines } from '../pdfExtractor';
import {
  computeParsedTotals,
  extractMerchantAndMcc,
  extractPeriodFromText,
  mentionsAccountHolder,
  parseRuMoney,
  toIsoDateTime,
} from '../common';
import type { BankPdfParser, ParsedTransactionDraft, ParseResult } from '../types';

const SBER_ANCHOR_DATE_TIME_RE = /^(\d{2}\.\d{2}\.\d{4})\s+(\d{2}:\d{2})\b/;
const SBER_MONEY_RE = /([+\-–−]?\d{1,3}(?:[\s\u00A0\u202F]\d{3})*,\d{2})/g;

const FOOTER_MARKERS = [
  'продолжение на следующей странице',
  'дата формирования документа',
  'пао сбербанк.',
  'для проверки подлинности документа',
  'действителен',
  'документ подписан',
  'сведения о сертификате',
];

function isFooterLine(text: string): boolean {
  const lower = text.toLowerCase();
  return FOOTER_MARKERS.some((m) => lower.startsWith(m) || lower.includes(m));
}

function extractAccountHolder(page: PdfPageData): string | undefined {
  const idx = page.lines.findIndex((l) =>
    l.text.toLowerCase().includes('владелец счёта')
  );
  if (idx === -1) return undefined;
  for (let i = idx + 1; i < Math.min(idx + 5, page.lines.length); i++) {
    const leftText = cleanPdfText(
      page.lines[i].items
        .filter((it) => it.x < page.width * 0.55)
        .map((it) => it.text)
        .join(' ')
    );
    if (leftText && !leftText.toLowerCase().includes('номер счёта')) {
      return leftText;
    }
  }
  return undefined;
}

export const sberPdfParser: BankPdfParser = {
  bankId: 'sber',

  detect(pages: PdfPageData[]): boolean {
    const firstPage = pages[0];
    if (!firstPage) return false;
    const headerText = firstPage.lines
      .slice(0, 25)
      .map((l) => l.text)
      .join('\n')
      .toLowerCase();

    return (
      headerText.includes('сбербанк онлайн') ||
      headerText.includes('www.sberbank.ru') ||
      (headerText.includes('выписка по платёжному счёту') &&
        headerText.includes('расшифровка операций'))
    );
  },

  parsePages(pages: PdfPageData[]): ParseResult {
    const transactions: ParsedTransactionDraft[] = [];
    const warnings: string[] = [];

    const firstPageText = pages[0]?.lines.map((l) => l.text).join('\n') ?? '';
    const { periodStart, periodEnd } = extractPeriodFromText(firstPageText);
    const accountHolder = pages[0] ? extractAccountHolder(pages[0]) : undefined;

    const accMatch = firstPageText.match(
      /Номер счёта\s+([\d\s]{20,28})/i
    );
    const accountNumber = accMatch?.[1].replace(/\s+/g, '');

    let expectedIncome: number | undefined;
    let expectedExpense: number | undefined;

    const incMatch = firstPageText.match(
      /Пополнение\s+(\d[\d\s\u00A0]*,\d{2})/i
    );
    if (incMatch) expectedIncome = parseRuMoney(incMatch[1])?.value;

    const expMatch = firstPageText.match(
      /Списание\s+(\d[\d\s\u00A0]*,\d{2})/i
    );
    if (expMatch) expectedExpense = parseRuMoney(expMatch[1])?.value;

    for (const page of pages) {
      const headerLineIdx = page.lines.findIndex(
        (l) =>
          l.text.toLowerCase().includes('дата операции') &&
          l.text.toLowerCase().includes('категория')
      );
      if (headerLineIdx === -1) continue;

      const headerLine = page.lines[headerLineIdx];
      const catItem = headerLine.items.find((it) =>
        it.text.toLowerCase().includes('категория')
      );
      const sumItem = headerLine.items.find((it) =>
        it.text.toLowerCase().includes('сумма')
      );
      const balItem = headerLine.items.find((it) =>
        it.text.toLowerCase().includes('остаток')
      );

      const catColX = catItem ? catItem.x : page.width * 0.24;
      const amountColX = sumItem ? sumItem.x : page.width * 0.61;
      const balanceColX = balItem ? balItem.x : page.width * 0.81;

      // Skip sub-header lines ("Дата обработки и код авторизации / Описание операции / ...")
      let tableStartY = headerLine.y + 8;
      for (let i = headerLineIdx + 1; i < Math.min(headerLineIdx + 5, page.lines.length); i++) {
        const txt = page.lines[i].text.toLowerCase();
        if (
          txt.includes('дата обработки') ||
          txt.includes('код авторизации') ||
          txt.includes('описание операции') ||
          txt.includes('в валюте счёта') ||
          txt.includes('операции2')
        ) {
          tableStartY = page.lines[i].y + 4;
        } else {
          break;
        }
      }

      let tableEndY = page.height;
      for (const line of page.lines) {
        if (line.y <= tableStartY) continue;
        if (isFooterLine(line.text)) {
          tableEndY = Math.min(tableEndY, line.y - 2);
        }
      }

      const bodyLines = page.lines.filter(
        (l) => l.y > tableStartY && l.y < tableEndY
      );

      // Anchor lines: start with DD.MM.YYYY HH:MM in left column
      const anchorIndices: number[] = [];
      for (let i = 0; i < bodyLines.length; i++) {
        const leftText = cleanPdfText(
          bodyLines[i].items
            .filter((it) => it.x < catColX - 8)
            .map((it) => it.text)
            .join(' ')
        );
        if (SBER_ANCHOR_DATE_TIME_RE.test(leftText)) {
          anchorIndices.push(i);
        }
      }

      for (let a = 0; a < anchorIndices.length; a++) {
        const startIdx = anchorIndices[a];
        const endIdx =
          a + 1 < anchorIndices.length ? anchorIndices[a + 1] : bodyLines.length;
        const rowLines = bodyLines.slice(startIdx, endIdx);
        const anchorLine = rowLines[0];

        const leftText = cleanPdfText(
          anchorLine.items
            .filter((it) => it.x < catColX - 8)
            .map((it) => it.text)
            .join(' ')
        );
        const dtMatch = leftText.match(SBER_ANCHOR_DATE_TIME_RE);
        if (!dtMatch) continue;

        const [, opDateStr, opTimeStr] = dtMatch;

        // Category from middle column on anchor line
        const bankCategory = cleanPdfText(
          anchorLine.items
            .filter((it) => it.x >= catColX - 10 && it.x < amountColX - 12)
            .map((it) => it.text)
            .join(' ')
        );

        // Amount in account currency (column between amountColX and balanceColX)
        const amountColText = cleanPdfText(
          anchorLine.items
            .filter((it) => it.x >= amountColX - 25 && it.x < balanceColX - 15)
            .map((it) => it.text)
            .join(' ')
        );

        let parsedMoney = parseRuMoney(amountColText);
        if (!parsedMoney) {
          // Fallback: take second-to-last money token on anchor line (last is running balance)
          const matches = [...anchorLine.text.matchAll(SBER_MONEY_RE)];
          if (matches.length >= 2) {
            parsedMoney = parseRuMoney(matches[matches.length - 2][1]);
          } else if (matches.length === 1) {
            parsedMoney = parseRuMoney(matches[0][1]);
          }
        }

        if (!parsedMoney) {
          warnings.push(
            `Сбер (стр. ${page.pageNumber}): не удалось распознать сумму в строке "${anchorLine.text}"`
          );
          continue;
        }

        // In Sber statements: '+' means income, no sign (or '-') means expense!
        const rawDirection: 'in' | 'out' =
          parsedMoney.sign === 'plus' ? 'in' : 'out';

        // Extract description and authCode from continuation lines
        const descParts: string[] = [];
        let authCode: string | undefined;

        for (let r = 1; r < rowLines.length; r++) {
          const rl = rowLines[r];
          const rlLeft = cleanPdfText(
            rl.items
              .filter((it) => it.x < catColX - 8)
              .map((it) => it.text)
              .join(' ')
          );
          if (!authCode) {
            const authMatch = rlLeft.match(/\d{2}\.\d{2}\.\d{4}\s+(\d{5,8})/);
            if (authMatch) authCode = authMatch[1];
          }

          const rlMid = cleanPdfText(
            rl.items
              .filter((it) => it.x >= catColX - 10 && it.x < amountColX - 12)
              .map((it) => it.text)
              .join(' ')
          );
          if (rlMid) descParts.push(rlMid);
        }

        const description = joinWrappedLines(descParts) || bankCategory || 'Операция Сбер';
        const cardMatch = description.match(/карте\s+\*+(\d{4})/i);
        const cardLast4 = cardMatch?.[1];

        const descLower = description.toLowerCase();
        const isOwnTransfer =
          mentionsAccountHolder(description, accountHolder) ||
          descLower.includes('перевод в yandex') ||
          descLower.includes('перевод между своими счетами');

        const type = isOwnTransfer
          ? 'transfer'
          : rawDirection === 'in'
            ? 'income'
            : 'expense';

        const { merchant, mcc } = extractMerchantAndMcc(description);

        transactions.push({
          bankId: 'sber',
          date: toIsoDateTime(opDateStr, opTimeStr),
          amount: parsedMoney.value,
          rawDirection,
          currency: parsedMoney.currency,
          type,
          description,
          merchant,
          bankCategory: bankCategory || undefined,
          mcc,
          cardLast4,
          authCode,
        });
      }
    }

    const { parsedIncome, parsedExpense } = computeParsedTotals(transactions);

    if (
      expectedIncome !== undefined &&
      Math.abs(parsedIncome - expectedIncome) > 0.02
    ) {
      warnings.push(
        `Сверка пополнений: распознано ${parsedIncome.toFixed(2)} ₽, в выписке ${expectedIncome.toFixed(2)} ₽.`
      );
    }
    if (
      expectedExpense !== undefined &&
      Math.abs(parsedExpense - expectedExpense) > 0.02
    ) {
      warnings.push(
        `Сверка списаний: распознано ${parsedExpense.toFixed(2)} ₽, в выписке ${expectedExpense.toFixed(2)} ₽.`
      );
    }

    return {
      bankId: 'sber',
      transactions,
      summary: {
        periodStart,
        periodEnd,
        accountHolder,
        accountNumber,
        expectedIncome,
        expectedExpense,
        parsedIncome,
        parsedExpense,
      },
      warnings,
    };
  },
};
