import { describe, expect, it } from 'vitest';
import type { Transaction } from '@/types';
import {
  buildSplitTransactions,
  getBaseTransactionHash,
} from './splitService';

const sampleTx: Transaction = {
  id: 'tx-orig',
  hash: 'yandex_12345678abcdef00',
  bankId: 'yandex',
  date: '2026-12-19T22:47:00',
  amount: 46000,
  rawDirection: 'in',
  currency: 'RUB',
  type: 'income',
  description: 'Входящий перевод СБП',
  isManualCategory: false,
  needsReview: true,
  importBatchId: 'batch-1',
};

describe('buildSplitTransactions', () => {
  it('splits into parts preserving original hash on part 0 and shared splitGroupId', () => {
    const parts = buildSplitTransactions(sampleTx, [
      { amount: 40000, type: 'transfer', categoryId: 'transfers', note: 'Возврат тела' },
      { amount: 6000, type: 'income', categoryId: 'transfers_in', note: 'Проценты' },
    ]);

    expect(parts).toHaveLength(2);
    expect(parts[0]).toMatchObject({
      id: 'tx-orig',
      hash: 'yandex_12345678abcdef00',
      amount: 40000,
      type: 'transfer',
      categoryId: 'transfers',
      splitGroupId: 'tx-orig',
      originalAmount: 46000,
      isManualCategory: true,
      needsReview: false,
    });
    expect(parts[1]).toMatchObject({
      hash: 'yandex_12345678abcdef00__split_1',
      amount: 6000,
      type: 'income',
      categoryId: 'transfers_in',
      splitGroupId: 'tx-orig',
      originalAmount: 46000,
      isManualCategory: true,
      needsReview: false,
    });
    expect(parts[1].id).not.toBe('tx-orig');
    expect(getBaseTransactionHash(parts[1].hash)).toBe('yandex_12345678abcdef00');
  });

  it('rejects splits whose parts do not equal original amount', () => {
    expect(() =>
      buildSplitTransactions(sampleTx, [
        { amount: 40000, type: 'transfer', categoryId: 'transfers' },
        { amount: 5000, type: 'income', categoryId: 'transfers_in' },
      ])
    ).toThrow(/не совпадает/);
  });

  it('rejects zero or negative part amounts', () => {
    expect(() =>
      buildSplitTransactions(sampleTx, [
        { amount: 46000, type: 'transfer', categoryId: 'transfers' },
        { amount: 0, type: 'income', categoryId: 'transfers_in' },
      ])
    ).toThrow(/больше нуля/);
  });
});
