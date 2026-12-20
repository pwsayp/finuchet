import { describe, expect, it } from 'vitest';
import {
  groupItemsIntoLines,
  type PdfPageData,
  type PdfTextItem,
} from './pdfExtractor';
import { detectBankFromPages, parsePdfPages } from './index';

function makePage(
  pageNumber: number,
  rawItems: Array<[x: number, y: number, text: string]>
): PdfPageData {
  const items: PdfTextItem[] = rawItems.map(([x, y, text]) => ({
    x,
    y,
    text,
    width: text.length * 5,
    height: 10,
  }));
  return {
    pageNumber,
    width: 595,
    height: 842,
    items,
    lines: groupItemsIntoLines(items),
  };
}

describe('Bank PDF Parsers', () => {
  it('detects and parses Yandex Bank statement with MCC, own transfers, and totals check', () => {
    const page1 = makePage(1, [
      [30, 40, 'Выписка по договору'],
      [30, 80, 'АО «Яндекс Банк», лицензия Банка России № 3027'],
      [420, 80, 'Иванов Иван Иванович'],
      [420, 95, 'Дата рождения 01.01.1990'],
      [30, 140, 'В рамках Договора открыт счёт 40817810000000000001'],
      [30, 180, 'Выписка по Договору за период с 01.12.2026 по 19.12.2026'],
      [30, 210, 'Описание операции'],
      [210, 210, 'Дата и время'],
      [285, 210, 'Дата'],
      [355, 210, 'Карта'],
      [410, 210, 'Сумма в валюте'],
      [500, 210, 'Сумма в валюте'],
      [215, 222, 'операции МСК'],
      [285, 222, 'обработки МСК'],
      [500, 222, 'Договора'],
      // Row 1: QR payment
      [30, 250, 'Оплата СБП QR (Дикси 78368)'],
      [212, 250, '07.12.2026'],
      [285, 250, '07.12.2026'],
      [420, 250, '–69,95 ₽'],
      [510, 250, '–69,95 ₽'],
      [225, 262, 'в 18:23'],
      // Row 2: Card payment with MCC
      [30, 290, 'Оплата товаров и услуг'],
      [212, 290, '02.12.2026'],
      [285, 290, '02.12.2026'],
      [355, 290, '*1234'],
      [420, 290, '–2 342,00 ₽'],
      [510, 290, '–2 342,00 ₽'],
      [30, 302, 'YANDEX*5411*LAVKA'],
      [225, 302, 'в 19:34'],
      // Row 3: Own SBP transfer incoming
      [30, 330, 'Входящий перевод СБП, Иван'],
      [212, 330, '04.12.2026'],
      [285, 330, '04.12.2026'],
      [420, 330, '+168 000,00 ₽'],
      [510, 330, '+168 000,00 ₽'],
      [30, 342, 'Иванович И., +7 900 000-00-01,'],
      [225, 342, 'в 12:31'],
      [30, 354, 'Сбербанк'],
      // Row 4: External SBP transfer with hyphenation artifact
      [30, 385, 'Исходящий перевод СБП, Мария'],
      [212, 385, '04.12.2026'],
      [285, 385, '04.12.2026'],
      [420, 385, '–40 000,00 ₽'],
      [510, 385, '–40 000,00 ₽'],
      [30, 397, 'Сергеевна П., +7 900 000-00-02, Т\uFFFDBанк'],
      [225, 397, 'в 14:00'],
      // Totals
      [30, 460, 'Всего расходных операций'],
      [500, 460, '–42 411,95 ₽'],
      [30, 480, 'Всего приходных операций'],
      [500, 480, '+168 000,00 ₽'],
    ]);

    expect(detectBankFromPages([page1])).toBe('yandex');

    const res = parsePdfPages([page1]);
    expect(res.bankId).toBe('yandex');
    expect(res.warnings).toEqual([]);
    expect(res.summary.periodStart).toBe('2026-12-01');
    expect(res.summary.periodEnd).toBe('2026-12-19');
    expect(res.summary.accountHolder).toBe('Иванов Иван Иванович');
    expect(res.transactions).toHaveLength(4);

    expect(res.transactions[0]).toMatchObject({
      date: '2026-12-07T18:23:00',
      amount: 69.95,
      type: 'expense',
      merchant: 'Дикси 78368',
    });

    expect(res.transactions[1]).toMatchObject({
      date: '2026-12-02T19:34:00',
      amount: 2342,
      type: 'expense',
      mcc: '5411',
      merchant: 'YANDEX LAVKA',
      cardLast4: '1234',
    });

    expect(res.transactions[2]).toMatchObject({
      date: '2026-12-04T12:31:00',
      amount: 168000,
      rawDirection: 'in',
      type: 'transfer',
    });

    expect(res.transactions[3]).toMatchObject({
      date: '2026-12-04T14:00:00',
      amount: 40000,
      type: 'expense',
    });
  });

  it('detects and parses Sber statement with unsigned expenses, + income, and bankCategory', () => {
    const page1 = makePage(1, [
      [30, 40, 'Заказано в СберБанк Онлайн'],
      [30, 60, 'Выписка по платёжному счёту'],
      [30, 80, 'За период 01.01.2026 — 20.12.2026'],
      [40, 110, 'Владелец счёта'],
      [40, 125, 'Иванов Иван Иванович'],
      [350, 120, 'Пополнение 103 758,83'],
      [350, 135, 'Списание 215 300,00'],
      [30, 180, 'Расшифровка операций'],
      [30, 200, 'ДАТА ОПЕРАЦИИ (МСК)'],
      [150, 200, 'КАТЕГОРИЯ'],
      [365, 200, 'СУММА В ВАЛЮТЕ СЧЁТА'],
      [490, 200, 'ОСТАТОК СРЕДСТВ'],
      [30, 214, 'Дата обработки и код авторизации'],
      [150, 214, 'Описание операции'],
      // Tx 1: Expense (no minus sign!)
      [30, 240, '04.10.2026'],
      [90, 240, '00:00'],
      [150, 240, 'Прочие операции'],
      [410, 240, '300,00'],
      [510, 240, '115,00'],
      [30, 254, '05.10.2026'],
      [90, 254, '111222'],
      [150, 254, 'OTO*boosty CHELYABINSK RUS. Операция по карте ****1111'],
      // Tx 2: Income (+)
      [30, 285, '20.03.2026'],
      [90, 285, '09:58'],
      [150, 285, 'Прочие операции'],
      [395, 285, '+103 282,29'],
      [495, 285, '106 632,51'],
      [30, 299, '20.03.2026'],
      [90, 299, '222333'],
      [150, 299, 'Заработная плата. Операция по карте ****1111'],
      // Tx 3: Income (+)
      [30, 330, '29.04.2026'],
      [90, 330, '10:27'],
      [150, 330, 'Прочие операции'],
      [405, 330, '+476,54'],
      [500, 330, '4 415,00'],
      [30, 344, '29.04.2026'],
      [90, 344, '333444'],
      [150, 344, 'Выплаты самозанятым (Яндекс). Операция по счету'],
      [150, 356, '****2222'],
      // Tx 4: Own SBP transfer out
      [30, 385, '31.03.2026'],
      [90, 385, '17:44'],
      [150, 385, 'Перевод СБП'],
      [395, 385, '215 000,00'],
      [500, 385, '3 938,46'],
      [30, 399, '31.03.2026'],
      [90, 399, '444555'],
      [150, 399, 'Перевод для И. Иван Иванович. Операция по карте'],
      [150, 411, '****1111'],
      [30, 460, 'Продолжение на следующей странице'],
    ]);

    expect(detectBankFromPages([page1])).toBe('sber');

    const res = parsePdfPages([page1]);
    expect(res.bankId).toBe('sber');
    expect(res.warnings).toEqual([]);
    expect(res.transactions).toHaveLength(4);

    expect(res.transactions[0]).toMatchObject({
      date: '2026-10-04T00:00:00',
      amount: 300,
      rawDirection: 'out',
      type: 'expense',
      bankCategory: 'Прочие операции',
      cardLast4: '1111',
      authCode: '111222',
    });

    expect(res.transactions[1]).toMatchObject({
      date: '2026-03-20T09:58:00',
      amount: 103282.29,
      rawDirection: 'in',
      type: 'income',
      merchant: 'Заработная плата',
    });

    expect(res.transactions[3]).toMatchObject({
      date: '2026-03-31T17:44:00',
      amount: 215000,
      rawDirection: 'out',
      type: 'transfer',
    });
  });

  it('detects and parses T-Bank statement including brokerage transfers and duplicate timestamps', () => {
    const page1 = makePage(1, [
      [300, 30, 'АКЦИОНЕРНОЕ ОБЩЕСТВО «ТБАНК»'],
      [50, 70, 'Справка о движении средств'],
      [50, 95, 'Иванов Иван Иванович'],
      [50, 150, 'Движение средств за период с 01.01.2026 по 20.12.2026'],
      [50, 180, 'Дата и время'],
      [120, 180, 'Дата'],
      [195, 180, 'Сумма в валюте'],
      [290, 180, 'Сумма операции'],
      [385, 180, 'Описание'],
      [500, 180, 'Номер'],
      [50, 192, 'операции'],
      [120, 192, 'списания'],
      [290, 192, 'в валюте карты'],
      [500, 192, 'карты'],
      // Tx 1: Brokerage top-up (transfer)
      [50, 220, '18.12.2026'],
      [120, 220, '18.12.2026'],
      [195, 220, '-14 000.00 ₽'],
      [290, 220, '-14 000.00 ₽'],
      [385, 220, 'Пополнение брокерского'],
      [500, 220, '9999'],
      [50, 232, '15:39'],
      [120, 232, '15:40'],
      [385, 232, 'счета'],
      // Tx 2 & 3: Identical timestamp & amount (2 scooter rides)
      [50, 260, '25.10.2026'],
      [120, 260, '26.10.2026'],
      [195, 260, '-203.48 ₽'],
      [290, 260, '-203.48 ₽'],
      [385, 260, 'Оплата в YM*urent MOSKVA'],
      [500, 260, '9999'],
      [50, 272, '22:58'],
      [120, 272, '04:22'],
      [385, 272, 'RUS'],
      [50, 300, '25.10.2026'],
      [120, 300, '26.10.2026'],
      [195, 300, '-203.48 ₽'],
      [290, 300, '-203.48 ₽'],
      [385, 300, 'Оплата в YM*urent MOSKVA'],
      [500, 300, '9999'],
      [50, 312, '22:58'],
      [120, 312, '04:22'],
      [385, 312, 'RUS'],
      // Tx 4: Cashback (income, no card)
      [50, 340, '02.11.2026'],
      [120, 340, '02.11.2026'],
      [195, 340, '+16.00 ₽'],
      [290, 340, '+16.00 ₽'],
      [385, 340, 'Кэшбэк за обычные'],
      [500, 340, '—'],
      [50, 352, '22:12'],
      [120, 352, '22:12'],
      [385, 352, 'покупки'],
      // Summary
      [50, 410, 'Пополнения: 16,00 ₽'],
      [50, 425, 'Расходы: 14 406,96 ₽'],
    ]);

    expect(detectBankFromPages([page1])).toBe('tbank');

    const res = parsePdfPages([page1]);
    expect(res.bankId).toBe('tbank');
    expect(res.warnings).toEqual([]);
    expect(res.transactions).toHaveLength(4);

    expect(res.transactions[0]).toMatchObject({
      date: '2026-12-18T15:39:00',
      amount: 14000,
      type: 'transfer',
      cardLast4: '9999',
    });
    expect(res.transactions[1]).toMatchObject({
      date: '2026-10-25T22:58:00',
      amount: 203.48,
      type: 'expense',
      merchant: 'YM*urent',
    });
    expect(res.transactions[2]).toMatchObject({
      date: '2026-10-25T22:58:00',
      amount: 203.48,
      type: 'expense',
    });
    expect(res.transactions[3]).toMatchObject({
      date: '2026-11-02T22:12:00',
      amount: 16,
      type: 'income',
      cardLast4: undefined,
    });
  });
});
