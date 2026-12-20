import { describe, expect, it } from 'vitest';
import type { CategorizationRule } from '@/types';
import { matchRule } from './matcher';

const baseRule: CategorizationRule = {
  id: 'rule-1',
  name: 'Пятёрочка → Продукты',
  categoryId: 'groceries',
  priority: 10,
  enabled: true,
  field: 'any',
  matchType: 'contains',
  pattern: 'пятерочка',
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('matchRule', () => {
  it('matches case-insensitively by contains', () => {
    const matched = matchRule(
      {
        bankId: 'sber',
        type: 'expense',
        description: 'Оплата ПЯТЕРОЧКА 4521 Москва',
      },
      [baseRule]
    );

    expect(matched?.id).toBe('rule-1');
  });

  it('respects rule priority (lower number wins)', () => {
    const specificRule: CategorizationRule = {
      ...baseRule,
      id: 'rule-specific',
      categoryId: 'dining',
      priority: 1,
      pattern: 'кофе',
    };
    const generalRule: CategorizationRule = {
      ...baseRule,
      id: 'rule-general',
      categoryId: 'shopping',
      priority: 20,
      pattern: 'яндекс',
    };

    const matched = matchRule(
      {
        bankId: 'yandex',
        type: 'expense',
        description: 'Яндекс Кофе',
      },
      [generalRule, specificRule]
    );

    expect(matched?.id).toBe('rule-specific');
  });

  it('ignores disabled rules and bank mismatches', () => {
    const disabled: CategorizationRule = { ...baseRule, id: 'r-off', enabled: false };
    const wrongBank: CategorizationRule = { ...baseRule, id: 'r-bank', bankId: 'tinvest' };

    const matched = matchRule(
      {
        bankId: 'sber',
        type: 'expense',
        description: 'Пятерочка',
      },
      [disabled, wrongBank]
    );

    expect(matched).toBeNull();
  });

  it('supports regex matching safely', () => {
    const regexRule: CategorizationRule = {
      ...baseRule,
      id: 'r-regex',
      categoryId: 'transport',
      matchType: 'regex',
      pattern: 'yandex\\s*(go|taxi)',
    };

    const matched = matchRule(
      {
        bankId: 'yandex',
        type: 'expense',
        description: 'YANDEX GO MOSCOW',
      },
      [regexRule]
    );

    expect(matched?.id).toBe('r-regex');
  });
});
