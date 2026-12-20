import type { PdfPageData } from '../pdfExtractor';
import { cleanPdfText, joinWrappedLines } from '../pdfExtractor';
import {
  computeParsedTotals,
  extractMerchantAndMcc,
  extractPeriodFromText,
  parseRuMoney,
  toIsoDateTime,
} from '../common';
import type { BankPdfParser, ParsedTransactionDraft, ParseResult } from '../types';

const DATE_RE = /^(\d{2}\.\d{2}\.\d{4})$/;
const TIME_RE = /^(\d{2}:\d{2})$/;
const MONEY_INLINE_RE = /([+\-–−]\s*\d{1,3}(?:[\s\u00A0\u202F]\d{3})*[.,]\d{2}\s*(?:₽|RUB|USD|EUR|\$|€)?)/g;

const FOOTER_MARKERS = [
  'пополнения:',
  'расходы:',
  'с уважением,',
  'ао «тбанк» универсальная лицензия',
  'бик 044525974',
];

function isFooterLine(text: string): boolean {
  const lower = text.toLowerCase();
  return FOOTER_MARKERS.some((m) => lower.startsWith(m) || lower.includes(m));
}

const TBANK_INTERNAL_TRANSFER_PATTERNS = [
  'пополнение брокерского счета',
  'вывод средств с брокерского счета',
  'перевод себе',
  'внутренний перевод на договор',
  'внутрибанковский перевод',
];

function extractAccountHolder(page: PdfPageData): string | undefined {
  const idx = page.lines.findIndex((l) =>
    l.text.toLowerCase().includes('справка о движении средств')
  );
  if (idx === -1) return undefined;
  for (let i = idx + 1; i < Math.min(idx + 5, page.lines.length); i++) {
    const t = page.lines[i].text.trim();
    if (
      t &&
      !t.toLowerCase().includes('исх.') &&
      !t.toLowerCase().includes('адрес') &&
      !/^\d{2}\.\d{2}\.\d{4}$/.test(t) &&
      t.split(/\s+/).length >= 2
    ) {
      return t;
    }
  }
  return undefined;
}

export const tbankPdfParser: BankPdfParser = {
  bankId: 'tbank',

  detect(pages: PdfPageData[]): boolean {
    const firstPage = pages[0];
    if (!firstPage) return false;
    const headerText = firstPage.lines
      .slice(0, 25)
      .map((l) => l.text)
      .join('\n')
      .toLowerCase();

    return (
      headerText.includes('акционерное общество «тбанк»') ||
      headerText.includes('ао «тбанк»') ||
      headerText.includes('tbank.ru') ||
      (headerText.includes('справка о движении средств') &&
        headerText.includes('дата списания'))
    );
  },

  parsePages(pages: PdfPageData[]): ParseResult {
    const transactions: ParsedTransactionDraft[] = [];
    const warnings: string[] = [];

    const firstPageText = pages[0]?.lines.map((l) => l.text).join('\n') ?? '';
    const lastPagesText = pages
      .slice(-2)
      .map((p) => p.lines.map((l) => l.text).join('\n'))
      .join('\n');

    const { periodStart, periodEnd } = extractPeriodFromText(firstPageText);
    const accountHolder = pages[0] ? extractAccountHolder(pages[0]) : undefined;
    const accMatch = firstPageText.match(/Номер лицевого счета:\s*(\d{20})/i);
    const accountNumber = accMatch?.[1];

    let expectedIncome: number | undefined;
    let expectedExpense: number | undefined;

    const incMatch = lastPagesText.match(
      /Пополнения:\s*([+\-–−]?\s*\d[\d\s\u00A0]*[.,]\d{2})/i
    );
    if (incMatch) expectedIncome = parseRuMoney(incMatch[1])?.value;

    const expMatch = lastPagesText.match(
      /Расходы:\s*([+\-–−]?\s*\d[\d\s\u00A0]*[.,]\d{2})/i
    );
    if (expMatch) expectedExpense = parseRuMoney(expMatch[1])?.value;

    for (const page of pages) {
      const headerLineIdx = page.lines.findIndex(
        (l) =>
          l.text.toLowerCase().includes('дата и время') &&
          l.text.toLowerCase().includes('сумма')
      );
      if (headerLineIdx === -1) continue;

      const headerLine = page.lines[headerLineIdx];
      const dateHeaders = headerLine.items.filter((it) =>
        it.text.toLowerCase().includes('дата')
      );
      const descHeader = headerLine.items.find((it) =>
        it.text.toLowerCase().includes('описание')
      );
      const cardHeader = headerLine.items.find((it) =>
        it.text.toLowerCase().includes('номер')
      );

      const postDateColX =
        dateHeaders.length > 1 ? dateHeaders[1].x : page.width * 0.19;
      const descColX = descHeader ? descHeader.x : page.width * 0.63;
      const cardColX = cardHeader ? cardHeader.x : page.width * 0.82;

      // Skip 2nd line of table header ("операции / списания / операции / в валюте карты / операции / карты")
      let tableStartY = headerLine.y + 8;
      for (let i = headerLineIdx + 1; i < Math.min(headerLineIdx + 4, page.lines.length); i++) {
        const txt = page.lines[i].text.toLowerCase();
        if (
          txt.includes('операции') ||
          txt.includes('списания') ||
          txt.includes('в валюте карты') ||
          txt.includes('карты')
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

      // Anchor lines: DD.MM.YYYY in first column + signed money token on same line
      const anchorIndices: number[] = [];
      for (let i = 0; i < bodyLines.length; i++) {
        const line = bodyLines[i];
        const firstColText = cleanPdfText(
          line.items
            .filter((it) => it.x < postDateColX - 8)
            .map((it) => it.text)
            .join(' ')
        );
        const hasDate = DATE_RE.test(firstColText) || /^\d{2}\.\d{2}\.\d{4}\s+\d{2}:\d{2}$/.test(firstColText);
        const hasMoney = MONEY_INLINE_RE.test(line.text);
        MONEY_INLINE_RE.lastIndex = 0;

        if (hasDate && hasMoney) {
          anchorIndices.push(i);
        }
      }

      for (let a = 0; a < anchorIndices.length; a++) {
        const startIdx = anchorIndices[a];
        const endIdx =
          a + 1 < anchorIndices.length ? anchorIndices[a + 1] : bodyLines.length;
        const rowLines = bodyLines.slice(startIdx, endIdx);
        const anchorLine = rowLines[0];

        const firstColTop = cleanPdfText(
          anchorLine.items
            .filter((it) => it.x < postDateColX - 8)
            .map((it) => it.text)
            .join(' ')
        );
        const dateMatch = firstColTop.match(/(\d{2}\.\d{2}\.\d{4})/);
        if (!dateMatch) continue;
        const opDateStr = dateMatch[1];

        let opTimeStr = '00:00';
        const inlineTime = firstColTop.match(/(\d{2}:\d{2})/);
        if (inlineTime) {
          opTimeStr = inlineTime[1];
        } else {
          for (let r = 1; r < rowLines.length; r++) {
            const col1 = cleanPdfText(
              rowLines[r].items
                .filter((it) => it.x < postDateColX - 8)
                .map((it) => it.text)
                .join(' ')
            );
            if (TIME_RE.test(col1)) {
              opTimeStr = col1;
              break;
            }
          }
        }

        // Amount in card currency (strictly from amount columns to the left of description)
        const amountZoneText = cleanPdfText(
          anchorLine.items
            .filter((it) => it.x >= postDateColX && it.x < descColX - 10)
            .map((it) => it.text)
            .join(' ')
        );
        const moneyMatches = [
          ...(amountZoneText || anchorLine.text).matchAll(MONEY_INLINE_RE),
        ];
        if (moneyMatches.length === 0) {
          warnings.push(
            `Т-Банк (стр. ${page.pageNumber}): не удалось распознать сумму в строке "${anchorLine.text}"`
          );
          continue;
        }
        const chosenMoneyStr = moneyMatches[moneyMatches.length - 1][1];
        const parsedMoney = parseRuMoney(chosenMoneyStr);
        if (!parsedMoney) continue;

        // Description from descCol across all rowLines
        const descParts: string[] = [];
        for (const rl of rowLines) {
          const descText = cleanPdfText(
            rl.items
              .filter((it) => it.x >= descColX - 14 && it.x < cardColX - 10)
              .map((it) => it.text)
              .join(' ')
          );
          if (descText) descParts.push(descText);
        }
        const description = joinWrappedLines(descParts);
        if (!description) continue;

        // Card last 4 from rightmost column
        const cardText = cleanPdfText(
          anchorLine.items
            .filter((it) => it.x >= cardColX - 10)
            .map((it) => it.text)
            .join(' ')
        );
        const cardMatch = cardText.match(/^(\d{4})$/);
        const cardLast4 = cardMatch?.[1];

        const rawDirection: 'in' | 'out' =
          parsedMoney.sign === 'plus' ? 'in' : 'out';

        const descLower = description.toLowerCase();
        const isOwnTransfer = TBANK_INTERNAL_TRANSFER_PATTERNS.some((p) =>
          descLower.includes(p)
        );

        const type = isOwnTransfer
          ? 'transfer'
          : rawDirection === 'in'
            ? 'income'
            : 'expense';

        const { merchant, mcc } = extractMerchantAndMcc(description);

        transactions.push({
          bankId: 'tbank',
          date: toIsoDateTime(opDateStr, opTimeStr),
          amount: parsedMoney.value,
          rawDirection,
          currency: parsedMoney.currency,
          type,
          description,
          merchant,
          mcc,
          cardLast4,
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
        `Сверка расходов: распознано ${parsedExpense.toFixed(2)} ₽, в выписке ${expectedExpense.toFixed(2)} ₽.`
      );
    }

    return {
      bankId: 'tbank',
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
