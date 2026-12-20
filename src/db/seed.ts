import type { Category } from '@/types';
import { db } from './database';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'groceries', name: 'Продукты', type: 'expense', color: '#22c55e', isSystem: true },
  { id: 'dining', name: 'Кафе и рестораны', type: 'expense', color: '#f97316', isSystem: true },
  { id: 'transport', name: 'Транспорт', type: 'expense', color: '#3b82f6', isSystem: true },
  { id: 'housing', name: 'Жильё и ЖКХ', type: 'expense', color: '#8b5cf6', isSystem: true },
  { id: 'health', name: 'Здоровье', type: 'expense', color: '#ef4444', isSystem: true },
  { id: 'subscriptions', name: 'Подписки и сервисы', type: 'expense', color: '#06b6d4', isSystem: true },
  { id: 'shopping', name: 'Покупки', type: 'expense', color: '#ec4899', isSystem: true },
  { id: 'entertainment', name: 'Развлечения', type: 'expense', color: '#eab308', isSystem: true },
  { id: 'transfers', name: 'Переводы', type: 'transfer', color: '#64748b', isSystem: true },
  { id: 'salary', name: 'Доходы и зарплата', type: 'income', color: '#10b981', isSystem: true },
  { id: 'investments', name: 'Инвестиции', type: 'any', color: '#f59e0b', isSystem: true },
  { id: 'other', name: 'Прочее', type: 'any', color: '#94a3b8', isSystem: true },
];

export async function ensureSeedData(): Promise<void> {
  const existingCount = await db.categories.count();
  if (existingCount === 0) {
    await db.categories.bulkPut(DEFAULT_CATEGORIES);
  }
}
