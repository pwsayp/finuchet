import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Pencil,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
} from 'lucide-react';
import { db } from '@/db/database';
import { RuleModal, type RuleFormSeed } from '@/components/RuleModal';
import { matchRule } from '@/rules/matcher';
import {
  applyRulesToTransactions,
  createRuleAndApply,
} from '@/services/rulesService';
import {
  BANKS,
  type CategorizationRule,
  type Category,
  type TransactionType,
} from '@/types';

const COLOR_PRESETS = [
  '#22c55e',
  '#10b981',
  '#3b82f6',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#f43f5e',
  '#f97316',
  '#eab308',
  '#06b6d4',
  '#64748b',
];

export function RulesPage() {
  const [subTab, setSubTab] = useState<'rules' | 'categories'>('rules');
  const [modalSeed, setModalSeed] = useState<RuleFormSeed | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // New category form state
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<TransactionType | 'any'>('expense');
  const [catColor, setCatColor] = useState(COLOR_PRESETS[0]);

  const rules = useLiveQuery(
    () => db.rules.orderBy('priority').toArray(),
    []
  );
  const categories = useLiveQuery(() => db.categories.toArray(), []);
  const transactions = useLiveQuery(() => db.transactions.toArray(), []);

  const categoryMap = useMemo(
    () => new Map((categories ?? []).map((c) => [c.id, c])),
    [categories]
  );

  // Live count of transactions matched by each rule
  const ruleMatchCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (!rules || !transactions) return counts;
    for (const tx of transactions) {
      const m = matchRule(tx, rules);
      if (m) counts.set(m.id, (counts.get(m.id) ?? 0) + 1);
    }
    return counts;
  }, [rules, transactions]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const handleSaveRule = async (
    ruleData: Omit<CategorizationRule, 'id' | 'createdAt'>,
    applyNow: boolean,
    editingId?: string
  ) => {
    if (editingId) {
      await db.rules.update(editingId, ruleData);
      if (applyNow) {
        const { updatedCount } = await applyRulesToTransactions({
          includeManual: false,
        });
        showToast(`Правило обновлено. Пересчитано операций: ${updatedCount}.`);
      } else {
        showToast('Правило обновлено.');
      }
    } else {
      const { updatedCount } = await createRuleAndApply(ruleData, applyNow);
      showToast(
        `Правило «${ruleData.name}» добавлено` +
          (applyNow ? `. Обновлено операций: ${updatedCount}.` : '.')
      );
    }
  };

  const handleToggleRule = async (rule: CategorizationRule) => {
    await db.rules.update(rule.id, { enabled: !rule.enabled });
  };

  const handleDeleteRule = async (rule: CategorizationRule) => {
    if (!window.confirm(`Удалить правило «${rule.name}»?`)) return;
    await db.rules.delete(rule.id);
  };

  const handleReapplyAll = async () => {
    const { updatedCount } = await applyRulesToTransactions({
      includeManual: false,
    });
    showToast(`Правила переприменены. Обновлено операций: ${updatedCount}.`);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = catName.trim();
    if (!trimmed) return;
    const newCat: Category = {
      id: `custom-${crypto.randomUUID().slice(0, 8)}`,
      name: trimmed,
      type: catType,
      color: catColor,
      isSystem: false,
    };
    await db.categories.add(newCat);
    setCatName('');
    showToast(`Категория «${trimmed}» добавлена.`);
  };

  const handleDeleteCategory = async (cat: Category) => {
    const usedCount = (transactions ?? []).filter(
      (t) => t.categoryId === cat.id
    ).length;
    const confirmed = window.confirm(
      usedCount > 0
        ? `Удалить категорию «${cat.name}»? У ${usedCount} операций категория сбросится на «На разметку».`
        : `Удалить категорию «${cat.name}»?`
    );
    if (!confirmed) return;

    await db.transaction('rw', db.categories, db.transactions, async () => {
      await db.categories.delete(cat.id);
      if (usedCount > 0) {
        await db.transactions
          .where('categoryId')
          .equals(cat.id)
          .modify({ categoryId: undefined, needsReview: true });
      }
    });
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {toast}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/70 p-1">
          <button
            type="button"
            onClick={() => setSubTab('rules')}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              subTab === 'rules'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Правила ({rules?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('categories')}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              subTab === 'categories'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Категории ({categories?.length ?? 0})
          </button>
        </div>

        {subTab === 'rules' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReapplyAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Переприменить правила
            </button>
            <button
              type="button"
              onClick={() => setModalSeed({ priority: 30, enabled: true })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Новое правило
            </button>
          </div>
        )}
      </div>

      {subTab === 'rules' ? (
        <div className="space-y-2.5">
          {(rules ?? []).map((rule) => {
            const cat = categoryMap.get(rule.categoryId);
            const matchedCount = ruleMatchCounts.get(rule.id) ?? 0;

            return (
              <div
                key={rule.id}
                className={`rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-opacity ${
                  rule.enabled ? '' : 'opacity-50'
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-slate-400">
                      #{rule.priority}
                    </span>
                    <span className="font-medium text-sm text-slate-100">
                      {rule.name}
                    </span>
                    {cat && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-xs">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                      </span>
                    )}
                    {rule.setTransactionType && (
                      <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-300">
                        Тип:{' '}
                        {rule.setTransactionType === 'transfer'
                          ? 'Перевод'
                          : rule.setTransactionType === 'income'
                            ? 'Доход'
                            : 'Расход'}
                      </span>
                    )}
                    {rule.bankId && (
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                        {BANKS[rule.bankId].shortName}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <code className="rounded bg-slate-950 px-2 py-0.5 text-emerald-300 max-w-full truncate">
                      {rule.pattern}
                    </code>
                    <span>({rule.matchType} · {rule.field})</span>
                    {matchedCount > 0 && (
                      <span className="text-slate-300">
                        · совпадений: <strong>{matchedCount}</strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleRule(rule)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      rule.enabled
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-slate-700 bg-slate-950 text-slate-400'
                    }`}
                  >
                    {rule.enabled ? 'Вкл' : 'Выкл'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalSeed(rule)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                    title="Редактировать"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(rule)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                    title="Удалить"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Add category form */}
          <form
            onSubmit={handleAddCategory}
            className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
          >
            <div className="flex-1">
              <label className="block text-xs text-slate-400 mb-1">
                Новая категория
              </label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Например: Спорт, Авто, Подарки..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Тип</label>
              <select
                value={catType}
                onChange={(e) =>
                  setCatType(e.target.value as TransactionType | 'any')
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="expense">Расход</option>
                <option value="income">Доход</option>
                <option value="transfer">Перевод</option>
                <option value="any">Любой</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Цвет</label>
              <div className="flex items-center gap-1.5 py-1.5">
                {COLOR_PRESETS.slice(0, 7).map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setCatColor(color)}
                    className={`h-6 w-6 rounded-full cursor-pointer transition-transform ${
                      catColor === color
                        ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              <Tag className="h-4 w-4" />
              Добавить
            </button>
          </form>

          {/* Categories grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(categories ?? []).map((cat) => {
              const count = (transactions ?? []).filter(
                (t) => t.categoryId === cat.id
              ).length;
              return (
                <div
                  key={cat.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-3.5 w-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-slate-100 truncate">
                        {cat.name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {count} операций
                      </div>
                    </div>
                  </div>
                  {!cat.isSystem && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {modalSeed && categories && (
        <RuleModal
          initial={modalSeed}
          categories={categories}
          existingTransactions={transactions ?? []}
          onClose={() => setModalSeed(null)}
          onSave={handleSaveRule}
        />
      )}
    </div>
  );
}
