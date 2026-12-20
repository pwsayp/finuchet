import type { CategorizationRule, Category } from '@/types';
import { db } from './database';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'groceries', name: 'Продукты', type: 'expense', color: '#22c55e', isSystem: true },
  { id: 'food_delivery', name: 'Доставка еды', type: 'expense', color: '#84cc16', isSystem: true },
  { id: 'dining', name: 'Кафе и пекарни', type: 'expense', color: '#f97316', isSystem: true },
  { id: 'transport', name: 'Транспорт и такси', type: 'expense', color: '#3b82f6', isSystem: true },
  { id: 'housing', name: 'Жильё и ЖКХ', type: 'expense', color: '#8b5cf6', isSystem: true },
  { id: 'telecom', name: 'Связь и интернет', type: 'expense', color: '#0ea5e9', isSystem: true },
  { id: 'subscriptions', name: 'Подписки и сервисы', type: 'expense', color: '#06b6d4', isSystem: true },
  { id: 'shopping', name: 'Покупки и маркетплейсы', type: 'expense', color: '#ec4899', isSystem: true },
  { id: 'entertainment', name: 'Развлечения', type: 'expense', color: '#eab308', isSystem: true },
  { id: 'hobbies', name: 'Хобби и увлечения', type: 'expense', color: '#a855f7', isSystem: true },
  { id: 'health', name: 'Здоровье', type: 'expense', color: '#ef4444', isSystem: true },
  { id: 'taxes_credit', name: 'Налоги и кредиты', type: 'expense', color: '#f43f5e', isSystem: true },
  { id: 'investments', name: 'Инвестиции', type: 'any', color: '#f59e0b', isSystem: true },
  { id: 'transfers', name: 'Переводы', type: 'transfer', color: '#64748b', isSystem: true },
  { id: 'salary', name: 'Зарплата и доход', type: 'income', color: '#10b981', isSystem: true },
  { id: 'cashback', name: 'Кэшбэк', type: 'income', color: '#14b8a6', isSystem: true },
  { id: 'other', name: 'Прочее', type: 'any', color: '#94a3b8', isSystem: true },
];

const NOW = '2026-01-01T00:00:00.000Z';

export const DEFAULT_RULES: CategorizationRule[] = [
  {
    id: 'sys-salary',
    name: 'Зарплата и выплаты',
    categoryId: 'salary',
    setTransactionType: 'income',
    priority: 10,
    enabled: true,
    field: 'description',
    matchType: 'regex',
    pattern: 'заработная плата|расчет при увольнении|выплаты самозанятым',
    createdAt: NOW,
  },
  {
    id: 'sys-cashback',
    name: 'Кэшбэк',
    categoryId: 'cashback',
    setTransactionType: 'income',
    priority: 15,
    enabled: true,
    field: 'description',
    matchType: 'contains',
    pattern: 'кэшбэк',
    createdAt: NOW,
  },
  {
    id: 'sys-brokerage',
    name: 'Брокерский счёт (переводы)',
    categoryId: 'investments',
    setTransactionType: 'transfer',
    priority: 20,
    enabled: true,
    field: 'description',
    matchType: 'regex',
    pattern: 'брокерского счета',
    createdAt: NOW,
  },
  {
    id: 'sys-own-transfers',
    name: 'Внутренние переводы и СБП-пополнения',
    categoryId: 'transfers',
    setTransactionType: 'transfer',
    priority: 25,
    enabled: true,
    field: 'description',
    matchType: 'regex',
    pattern:
      'перевод между счетами одного клиента|перевод себе|внутренний перевод на договор|внутрибанковский перевод|пополнение\\. система быстрых платежей|внесение наличных через банкомат',
    createdAt: NOW,
  },
  {
    id: 'sys-transport',
    name: 'Такси, самокаты, каршеринг и общественный транспорт',
    categoryId: 'transport',
    priority: 30,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'yandex\\*4121\\*taxi|yandexgo|delimobil|whoosh|urent|yandex\\.scooter|metro tpp|avtobusnyj|gorelectrotrans|vest-servis',
    createdAt: NOW,
  },
  {
    id: 'sys-food-delivery',
    name: 'Яндекс Еда',
    categoryId: 'food_delivery',
    priority: 35,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern: 'yandex[*. ]eda',
    createdAt: NOW,
  },
  {
    id: 'sys-groceries',
    name: 'Супермаркеты и лавки',
    categoryId: 'groceries',
    priority: 40,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'lavka|samokat|pyaterochka|пят[её]рочка|dixy|дикси|magnit|магнит|universam|перекресток|лента|вкусвилл|vipfish',
    createdAt: NOW,
  },
  {
    id: 'sys-dining',
    name: 'Кафе, кофейни, пекарни',
    categoryId: 'dining',
    priority: 45,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern: 'coffee|булочная|pekarnya|kafe|vlavashe|lyudilyubyat|кафе|кофе',
    createdAt: NOW,
  },
  {
    id: 'sys-telecom',
    name: 'Мобильная связь и интернет',
    categoryId: 'telecom',
    priority: 50,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern: 'beeline|мегафон|t-mobile|sbermobail|ibank\\.t2|эр-телеком|мтс',
    createdAt: NOW,
  },
  {
    id: 'sys-subscriptions',
    name: 'Подписки и цифровые сервисы',
    categoryId: 'subscriptions',
    priority: 55,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      't-bundle|yandex\\*plus|сервисы яндекса|adguard|snowballincome|boosty|selectel',
    createdAt: NOW,
  },
  {
    id: 'sys-shopping',
    name: 'Маркетплейсы и магазины',
    categoryId: 'shopping',
    priority: 60,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern: 'ozon(?!\\s*банк)|wildberries|vseinstrumenti|5 post',
    createdAt: NOW,
  },
  {
    id: 'sys-entertainment',
    name: 'Кино, билеты, игры',
    categoryId: 'entertainment',
    priority: 65,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern: 'afisha|kassir|kupikod',
    createdAt: NOW,
  },
  {
    id: 'sys-taxes-credit',
    name: 'Налоги и погашение кредитов',
    categoryId: 'taxes_credit',
    priority: 70,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern: 'nalog\\.ru|погашение основного долга|погашение процентов',
    createdAt: NOW,
  },
];

export async function ensureSeedData(): Promise<void> {
  const existingCategories = await db.categories.toArray();
  if (existingCategories.length === 0) {
    await db.transaction('rw', db.categories, db.rules, async () => {
      await db.categories.bulkPut(DEFAULT_CATEGORIES);
      const existingRuleCount = await db.rules.count();
      if (existingRuleCount === 0) {
        await db.rules.bulkPut(DEFAULT_RULES);
      }
    });
    return;
  }

  // Ensure any newly added built-in system categories appear for existing users too
  const existingIds = new Set(existingCategories.map((c) => c.id));
  const missingSystemCategories = DEFAULT_CATEGORIES.filter(
    (c) => c.isSystem && !existingIds.has(c.id)
  );
  if (missingSystemCategories.length > 0) {
    await db.categories.bulkPut(missingSystemCategories);
  }
}
