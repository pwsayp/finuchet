import { describe, expect, it } from 'vitest';
import { computeTransactionHash } from './importService';

describe('computeTransactionHash', () => {
  const sample = {
    bankId: 'tbank' as const,
    date: '2026-10-25T22:58:00',
    amount: 203.48,
    rawDirection: 'out' as const,
    description: 'Оплата в YM*urent MOSKVA RUS',
  };

  it('produces identical hash for identical transaction and occurrence index', () => {
    expect(computeTransactionHash(sample, 0)).toBe(
      computeTransactionHash({ ...sample, description: '  оплата в YM*urent   MOSKVA RUS ' }, 0)
    );
  });

  it('produces distinct hashes for legitimate duplicate-timestamp rows', () => {
    const first = computeTransactionHash(sample, 0);
    const second = computeTransactionHash(sample, 1);
    expect(first).not.toBe(second);
  });
});
