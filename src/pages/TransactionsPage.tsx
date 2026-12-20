import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  Scissors,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { db } from '@/db/database';
import { RuleModal, type RuleFormSeed } from '@/components/RuleModal';
import { SplitModal } from '@/components/SplitModal';
import { createRuleAndApply } from '@/services/rulesService';
import {
  BANKS,
  type BankId,
  type CategorizationRule,
  type Transaction,
  type TransactionType,
} from '@/types';
import { formatDateTime, formatMoney, formatMonthKey } from '@/utils/format';

export interface TransactionsFilterInit {
  onlyReview?: boolean;
  categoryId?: string;
  bankId?: BankId | 'all';
  month?: string;
}

interface TransactionsPageProps {
  initialFilter?: TransactionsFilterInit;
}

const PAGE_SIZE = 50;

export function TransactionsPage({ initialFilter }: TransactionsPageProps) {
  const [search, setSearch] = useState('');
  const [onlyReview, setOnlyReview] = useState(
    initialFilter?.onlyReview ?? false
  );
  const [bankFilter, setBankFilter] = useState<BankId | 'all'>(
    initialFilter?.bankId ?? 'all'
  );
  const [typeFilter, setTypeFilter] = useState<TransactionType | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>(
    initialFilter?.categoryId ?? 'all'
  );
  const [monthFilter, setMonthFilter] = useState<string>(
    initialFilter?.month ?? 'all'
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [ruleModalSeed, setRuleModalSeed] = useState<RuleFormSeed | null>(null);
  const [splitTarget, setSplitTarget] = useState<Transaction | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const transactions = useLiveQuery(
    () => db.transactions.orderBy('date').reverse().toArray(),
    []
  );
  const categories = useLiveQuery(() => db.categories.toArray(), []);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions ?? []) {
      set.add(tx.date.slice(0, 7));
    }
    return [...set].sort().reverse();
  }, [transactions]);

  const reviewCount = useMemo(
    () => (transactions ?? []).filter((t) => t.needsReview).length,
    [transactions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (transactions ?? []).filter((tx) => {
      if (onlyReview && !tx.needsReview) return false;
      if (bankFilter !== 'all' && tx.bankId !== bankFilter) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (monthFilter !== 'all' && !tx.date.startsWith(monthFilter))
        return false;
      if (categoryFilter === 'uncategorized') {
        if (tx.categoryId) return false;
      } else if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${tx.description} ${tx.merchant ?? ''} ${tx.bankCategory ?? ''} ${tx.mcc ?? ''} ${tx.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    transactions,
    search,
    onlyReview,
    bankFilter,
    typeFilter,
    categoryFilter,
    monthFilter,
  ]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let transfer = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
      else transfer += tx.amount;
    }
    return { income, expense, transfer };
  }, [filtered]);

  const handleCategoryChange = async (tx: Transaction, nextCategoryId: string) => {
    await db.transactions.update(tx.id, {
      categoryId: nextCategoryId || undefined,
      isManualCategory: Boolean(nextCategoryId),
      needsReview: !nextCategoryId,
      ruleId: undefined,
    });
  };

  const handleTypeChange = async (tx: Transaction, nextType: TransactionType) => {
    await db.transactions.update(tx.id, {
      type: nextType,
      isManualCategory: true,
    });
  };

  const handleDeleteTx = async (id: string) => {
    await db.transactions.delete(id);
  };

  const openRuleFromTx = (tx: Transaction) => {
    const defaultPattern = (tx.merchant || tx.description).slice(0, 60);
    setRuleModalSeed({
      name: defaultPattern,
      pattern: defaultPattern,
      field: 'any',
      matchType: 'contains',
      categoryId: tx.categoryId ?? categories?.[0]?.id ?? 'other',
      setTransactionType: tx.type === 'transfer' ? 'transfer' : undefined,
      priority: 40,
      enabled: true,
    });
  };

  const splitTargetGroup = useMemo(() => {
    if (!splitTarget?.splitGroupId || !transactions) return [];
    return transactions.filter(
      (t) => t.splitGroupId === splitTarget.splitGroupId
    );
  }, [splitTarget, transactions]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const handleSaveRule = async (
    ruleData: Omit<CategorizationRule, 'id' | 'createdAt'>,
    applyNow: boolean
  ) => {
    const { updatedCount } = await createRuleAndApply(ruleData, applyNow);
    showToast(
      `Правило «${ruleData.name}» сохранено` +
        (applyNow ? ` и применено к ${updatedCount} операциям.` : '.')
    );
  };

  const visibleRows = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-5">
      {toast && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {toast}
        </div>
      )}

      {/* Filters */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Поиск по описанию, продавцу, MCC..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setOnlyReview((v) => !v);
              setVisibleCount(PAGE_SIZE);
            }}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
              onlyReview
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                : reviewCount > 0
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15'
                  : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
            }`}
          >
            <AlertCircle className="h-4 w-4" />
            <span>Требуют разметки ({reviewCount})</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={bankFilter}
            onChange={(e) => setBankFilter(e.target.value as BankId | 'all')}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">Все банки</option>
            {(Object.keys(BANKS) as BankId[]).map((id) => (
              <option key={id} value={id}>
                {BANKS[id].name}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as TransactionType | 'all')
            }
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">Все типы</option>
            <option value="expense">Расходы</option>
            <option value="income">Доходы</option>
            <option value="transfer">Переводы</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">Все категории</option>
            <option value="uncategorized">Без категории</option>
            {(categories ?? []).map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">Все месяцы</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatMonthKey(m)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Filtered summary bar */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-slate-800/80 bg-slate-900/40 px-4 py-2.5 text-xs">
        <span className="text-slate-400">
          Найдено: <strong className="text-slate-100">{filtered.length}</strong>
        </span>
        <span className="text-slate-400">
          Расходы:{' '}
          <strong className="text-rose-300">{formatMoney(totals.expense)}</strong>
        </span>
        <span className="text-slate-400">
          Доходы:{' '}
          <strong className="text-emerald-400">
            {formatMoney(totals.income)}
          </strong>
        </span>
        <span className="text-slate-400">
          Переводы:{' '}
          <strong className="text-slate-300">
            {formatMoney(totals.transfer)}
          </strong>
        </span>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center text-sm text-slate-400">
          Нет операций по выбранным фильтрам.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/50">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/80 text-xs text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3 font-medium">Дата / Банк</th>
                <th className="px-4 py-3 font-medium">Описание</th>
                <th className="px-4 py-3 font-medium">Тип</th>
                <th className="px-4 py-3 font-medium">Категория</th>
                <th className="px-4 py-3 font-medium text-right">Сумма</th>
                <th className="px-4 py-3 font-medium text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {visibleRows.map((tx) => {
                const bank = BANKS[tx.bankId];
                return (
                  <tr
                    key={tx.id}
                    className={`hover:bg-slate-800/30 transition-colors ${
                      tx.needsReview ? 'bg-amber-500/[0.04]' : ''
                    }`}
                  >
                    <td className="px-4 py-3 whitespace-nowrap align-top">
                      <div className="text-xs text-slate-300 tabular-nums">
                        {formatDateTime(tx.date)}
                      </div>
                      <span
                        className="mt-1 inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: bank.badgeBg,
                          color: bank.badgeText,
                        }}
                      >
                        {bank.shortName}
                      </span>
                    </td>

                    <td className="px-4 py-3 align-top max-w-md">
                      <div className="text-slate-100 leading-snug break-words">
                        {tx.description}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-slate-400">
                        {tx.splitGroupId && (
                          <span className="rounded bg-violet-500/15 border border-violet-500/30 px-1.5 py-0.5 text-violet-300">
                            Часть
                            {tx.originalAmount
                              ? ` из ${formatMoney(tx.originalAmount, tx.currency)}`
                              : ''}
                          </span>
                        )}
                        {tx.note && (
                          <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-slate-200">
                            {tx.note}
                          </span>
                        )}
                        {tx.merchant && (
                          <span className="rounded bg-slate-800/80 px-1.5 py-0.5">
                            {tx.merchant}
                          </span>
                        )}
                        {tx.mcc && (
                          <span className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono">
                            MCC {tx.mcc}
                          </span>
                        )}
                        {tx.bankCategory && (
                          <span className="rounded bg-slate-800/80 px-1.5 py-0.5">
                            {tx.bankCategory}
                          </span>
                        )}
                        {tx.cardLast4 && (
                          <span className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono">
                            *{tx.cardLast4}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap align-top">
                      <select
                        value={tx.type}
                        onChange={(e) =>
                          handleTypeChange(tx, e.target.value as TransactionType)
                        }
                        className="rounded-md border border-slate-700/80 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="expense">Расход</option>
                        <option value="income">Доход</option>
                        <option value="transfer">Перевод</option>
                      </select>
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap align-top">
                      <select
                        value={tx.categoryId ?? ''}
                        onChange={(e) => handleCategoryChange(tx, e.target.value)}
                        className={`rounded-md border px-2.5 py-1 text-xs focus:border-emerald-500 focus:outline-none ${
                          tx.needsReview
                            ? 'border-amber-500/60 bg-amber-500/10 text-amber-200'
                            : 'border-slate-700/80 bg-slate-950 text-slate-200'
                        }`}
                      >
                        <option value="">— Выберите категорию —</option>
                        {(categories ?? []).map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td
                      className={`px-4 py-3 whitespace-nowrap text-right align-top font-semibold tabular-nums ${
                        tx.type === 'transfer'
                          ? 'text-slate-400'
                          : tx.type === 'income'
                            ? 'text-emerald-400'
                            : 'text-rose-300'
                      }`}
                    >
                      {tx.rawDirection === 'in' ? '+' : '−'}
                      {formatMoney(tx.amount, tx.currency)}
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap text-right align-top">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSplitTarget(tx)}
                          title={
                            tx.splitGroupId
                              ? 'Редактировать или объединить части'
                              : 'Разделить операцию на части'
                          }
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs cursor-pointer ${
                            tx.splitGroupId
                              ? 'border-violet-500/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-violet-500/40 hover:text-violet-200'
                          }`}
                        >
                          <Scissors className="h-3.5 w-3.5" />
                          {tx.splitGroupId ? 'Части' : 'Разделить'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openRuleFromTx(tx)}
                          title="Создать правило из этой операции"
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Правило
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTx(tx.id)}
                          title="Удалить операцию"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {visibleCount < filtered.length && (
            <div className="border-t border-slate-800 p-3 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-4 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                Показать ещё ({filtered.length - visibleCount} осталось)
              </button>
            </div>
          )}
        </div>
      )}

      {ruleModalSeed && categories && (
        <RuleModal
          initial={ruleModalSeed}
          categories={categories}
          existingTransactions={transactions ?? []}
          onClose={() => setRuleModalSeed(null)}
          onSave={handleSaveRule}
        />
      )}

      {splitTarget && categories && (
        <SplitModal
          transaction={splitTarget}
          existingGroup={splitTargetGroup}
          categories={categories}
          onClose={() => setSplitTarget(null)}
          onChanged={showToast}
        />
      )}
    </div>
  );
}
