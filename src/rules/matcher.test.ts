import { describe, expect, it } from 'vitest';
import type { CategorizationRule } from '@/types';
import { classifyTransaction, matchRule } from './matcher';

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

const taxiRule: CategorizationRule = {
  id: 'sys-taxi',
  name: 'Такси',
  categoryId: 'taxi',
  priority: 28,
  enabled: true,
  field: 'any',
  matchType: 'regex',
  pattern:
    'яндекс такси|yandex.*taxi|yandex\\.?go|яндекс\\s*go|uber|убер|ситимобил|citymobil|maxim|такси максим|indrive|drivee|вез[её]т|такси|\\b4121\\b',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const transportRule: CategorizationRule = {
  id: 'sys-transport',
  name: 'Транспорт',
  categoryId: 'transport',
  priority: 32,
  enabled: true,
  field: 'any',
  matchType: 'regex',
  pattern: 'metro tpp|avtobusnyj|whoosh|urent|delimobil',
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
    const wrongBank: CategorizationRule = { ...baseRule, id: 'r-bank', bankId: 'tbank' };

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

  it('matches Yandex Taxi, YandexGo, and Uber into dedicated taxi category while keeping metro/scooters in transport', () => {
    const rules = [transportRule, taxiRule];

    expect(
      classifyTransaction(
        {
          bankId: 'yandex',
          type: 'expense',
          description: 'Оплата товаров и услуг YANDEX*4121*TAXI',
          mcc: '4121',
        },
        rules
      )
    ).toMatchObject({ categoryId: 'taxi', ruleId: 'sys-taxi', needsReview: false });

    expect(
      classifyTransaction(
        {
          bankId: 'tbank',
          type: 'expense',
          description: 'Оплата в YandexGo Moskva RUS',
        },
        rules
      )
    ).toMatchObject({ categoryId: 'taxi', ruleId: 'sys-taxi', needsReview: false });

    expect(
      classifyTransaction(
        {
          bankId: 'tbank',
          type: 'expense',
          description: 'Оплата в METRO TPP SANKT-PETERBU RUS',
        },
        rules
      )
    ).toMatchObject({ categoryId: 'transport', ruleId: 'sys-transport', needsReview: false });
  });

  it('falls back to MCC dictionary and bankCategory hints when no rule matches', () => {
    expect(
      classifyTransaction(
        {
          bankId: 'yandex',
          type: 'expense',
          description: 'Оплата Unknown Taxi Service',
          mcc: '4121',
        },
        []
      )
    ).toMatchObject({ categoryId: 'taxi', needsReview: false });

    expect(
      classifyTransaction(
        {
          bankId: 'sber',
          type: 'expense',
          description: 'Неизвестный магазин',
          bankCategory: 'Супермаркеты',
        },
        []
      )
    ).toMatchObject({ categoryId: 'groceries', needsReview: false });
  });
});
