import type { PdfPageData, PdfTextItem } from '../pdfExtractor';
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

const DATE_RE = /^(\d{2}\.\d{2}\.\d{4})$/;
const TIME_RE = /в\s*(\d{2}:\d{2})/;
const MONEY_INLINE_RE = /([+\-–−]\s*\d{1,3}(?:[\s\u00A0\u202F]\d{3})*[.,]\d{2}\s*(?:₽|RUB|USD|EUR|\$|€)?)/g;

const FOOTER_MARKERS = [
  'исходящий остаток',
  'всего расходных операций',
  'всего приходных операций',
  'продолжение на следующей странице',
  'страница ',
  'с уважением',
  'ао «яндекс банк», ул.',
];

function isFooterLine(text: string): boolean {
  const lower = text.toLowerCase();
  return FOOTER_MARKERS.some((m) => lower.startsWith(m) || lower.includes(m));
}

function extractAccountHolder(page: PdfPageData): string | undefined {
  // On Yandex statement page 1, full name is in the top-right block directly above "Дата рождения"
  const dobLineIdx = page.lines.findIndex((l) =>
    l.text.toLowerCase().includes('дата рождения')
  );
  if (dobLineIdx <= 0) return undefined;

  for (let i = dobLineIdx - 1; i >= Math.max(0, dobLineIdx - 3); i--) {
    const rightText = cleanPdfText(
      page.lines[i].items
        .filter((it) => it.x > page.width * 0.5)
        .map((it) => it.text)
        .join(' ')
    );
    if (
      rightText &&
      !rightText.toLowerCase().includes('дата') &&
      !rightText.toLowerCase().includes('исх.') &&
      rightText.split(/\s+/).length >= 2
    ) {
      return rightText;
    }
  }
  return undefined;
}

export const yandexPdfParser: BankPdfParser = {
  bankId: 'yandex',

  detect(pages: PdfPageData[]): boolean {
    const firstPage = pages[0];
    if (!firstPage) return false;
    const headerText = firstPage.lines
      .slice(0, 25)
      .map((l) => l.text)
      .join('\n')
      .toLowerCase();

    return (
      headerText.includes('ао «яндекс банк»') ||
      headerText.includes('yabank.yandex.ru') ||
      (headerText.includes('яндекс банк') &&
        headerText.includes('выписка по договору'))
    );
  },

  parsePages(pages: PdfPageData[]): ParseResult {
    const transactions: ParsedTransactionDraft[] = [];
    const warnings: string[] = [];

    const firstPageText = pages[0]?.lines.map((l) => l.text).join('\n') ?? '';
    const allText = pages
      .map((p) => p.lines.map((l) => l.text).join('\n'))
      .join('\n');

    const { periodStart, periodEnd } = extractPeriodFromText(firstPageText);
    const accountHolder = pages[0] ? extractAccountHolder(pages[0]) : undefined;
    const accountMatch = firstPageText.match(/открыт счёт\s+(\d{20})/i);
    const accountNumber = accountMatch?.[1];

    let expectedExpense: number | undefined;
    let expectedIncome: number | undefined;

    const expTotalMatch = allText.match(
      /Всего расходных операций\s*([+\-–−]?\s*\d[\d\s\u00A0]*[.,]\d{2})/i
    );
    if (expTotalMatch) {
      expectedExpense = parseRuMoney(expTotalMatch[1])?.value;
    }
    const incTotalMatch = allText.match(
      /Всего приходных операций\s*([+\-–−]?\s*\d[\d\s\u00A0]*[.,]\d{2})/i
    );
    if (incTotalMatch) {
      expectedIncome = parseRuMoney(incTotalMatch[1])?.value;
    }

    for (const page of pages) {
      const headerLineIdx = page.lines.findIndex(
        (l) =>
          l.text.toLowerCase().includes('описание операции') &&
          l.text.toLowerCase().includes('дата')
      );
      if (headerLineIdx === -1) continue;

      const headerLine = page.lines[headerLineIdx];
      // Determine column x boundaries from header items
      const dateHeaderItem = headerLine.items.find((it) =>
        it.text.toLowerCase().includes('дата')
      );
      const dateColX = dateHeaderItem ? dateHeaderItem.x : page.width * 0.34;
      const descMaxX = dateColX - 12;

      const procHeaderItems = headerLine.items.filter((it) =>
        it.text.toLowerCase().includes('дата')
      );
      const procColX =
        procHeaderItems.length > 1
          ? procHeaderItems[1].x
          : dateColX + page.width * 0.11;

      // Skip multi-line table header (e.g. "операции МСК / обработки МСК / Договора")
      let tableStartY = headerLine.y + 8;
      for (let i = headerLineIdx + 1; i < Math.min(headerLineIdx + 5, page.lines.length); i++) {
        const txt = page.lines[i].text.toLowerCase();
        if (
          txt.includes('мск') ||
          txt.includes('операции') ||
          txt.includes('обработки') ||
          txt.includes('договора')
        ) {
          tableStartY = page.lines[i].y + 4;
        } else {
          break;
        }
      }

      // Find bottom boundary of table on this page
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

      // Anchor lines: lines containing a DD.MM.YYYY date in dateTime col + at least one signed money value
      const anchorIndices: number[] = [];
      for (let i = 0; i < bodyLines.length; i++) {
        const line = bodyLines[i];
        const hasOpDate = line.items.some(
          (it) =>
            it.x >= descMaxX &&
            it.x < procColX + 15 &&
            DATE_RE.test(cleanPdfText(it.text))
        );
        const hasMoney = MONEY_INLINE_RE.test(line.text);
        MONEY_INLINE_RE.lastIndex = 0;

        if (hasOpDate && hasMoney) {
          anchorIndices.push(i);
        }
      }

      for (let a = 0; a < anchorIndices.length; a++) {
        const startIdx = anchorIndices[a];
        const endIdx =
          a + 1 < anchorIndices.length ? anchorIndices[a + 1] : bodyLines.length;
        const rowLines = bodyLines.slice(startIdx, endIdx);
        const anchorLine = rowLines[0];

        // Extract date from dateCol on anchor line
        const dateItem = anchorLine.items.find(
          (it) =>
            it.x >= descMaxX &&
            it.x < procColX + 15 &&
            DATE_RE.test(cleanPdfText(it.text))
        );
        if (!dateItem) continue;
        const opDateStr = cleanPdfText(dateItem.text);

        // Extract time "в HH:MM" anywhere in the date column within rowLines
        let opTimeStr = '00:00';
        for (const rl of rowLines) {
          const dateColText = cleanPdfText(
            rl.items
              .filter((it) => it.x >= descMaxX && it.x < procColX + 15)
              .map((it) => it.text)
              .join(' ')
          );
          const timeMatch = dateColText.match(TIME_RE);
          if (timeMatch) {
            opTimeStr = timeMatch[1];
            break;
          }
        }

        // Extract contract amount (last money match to the right of processing date column)
        const amountZoneText = cleanPdfText(
          anchorLine.items
            .filter((it) => it.x >= procColX)
            .map((it) => it.text)
            .join(' ')
        );
        const moneyMatches = [
          ...(amountZoneText || anchorLine.text).matchAll(MONEY_INLINE_RE),
        ];
        if (moneyMatches.length === 0) {
          warnings.push(`Яндекс Банк (стр. ${page.pageNumber}): не удалось распознать сумму в строке "${anchorLine.text}"`);
          continue;
        }
        const chosenMoneyStr = moneyMatches[moneyMatches.length - 1][1];
        const parsedMoney = parseRuMoney(chosenMoneyStr);
        if (!parsedMoney) continue;

        // Extract card last 4 (e.g. *1234)
        const cardItem = anchorLine.items.find(
          (it) =>
            it.x >= descMaxX && /^\*\d{4}$/.test(cleanPdfText(it.text))
        );
        const cardLast4 = cardItem
          ? cleanPdfText(cardItem.text).replace('*', '')
          : undefined;

        // Extract multiline description from left column
        const descLineParts: string[] = [];
        for (const rl of rowLines) {
          const leftItems: PdfTextItem[] = rl.items.filter(
            (it) => it.x < descMaxX
          );
          if (leftItems.length > 0) {
            descLineParts.push(leftItems.map((it) => it.text).join(' '));
          }
        }
        const description = joinWrappedLines(descLineParts);
        if (!description) continue;

        const rawDirection: 'in' | 'out' =
          parsedMoney.sign === 'plus' ? 'in' : 'out';

        const descLower = description.toLowerCase();
        const isOwnTransfer =
          descLower.includes('перевод между счетами одного клиента') ||
          (descLower.includes('перевод сбп') &&
            mentionsAccountHolder(description, accountHolder));

        const type = isOwnTransfer
          ? 'transfer'
          : rawDirection === 'in'
            ? 'income'
            : 'expense';

        const { merchant, mcc } = extractMerchantAndMcc(description);

        transactions.push({
          bankId: 'yandex',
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
        `Сверка поступлений: распознано ${parsedIncome.toFixed(2)} ₽, в выписке ${expectedIncome.toFixed(2)} ₽.`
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
      bankId: 'yandex',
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
