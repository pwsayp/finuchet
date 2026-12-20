import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  FileUp,
  Wallet,
} from 'lucide-react';
import { db } from '@/db/database';
import { BANKS, type BankId } from '@/types';
import { formatMoney, formatMonthKey } from '@/utils/format';
import type { TransactionsFilterInit } from './TransactionsPage';

interface DashboardPageProps {
  onGoToImport: () => void;
  onGoToTransactions: (filter?: TransactionsFilterInit) => void;
}

export function DashboardPage({
  onGoToImport,
  onGoToTransactions,
}: DashboardPageProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedBank, setSelectedBank] = useState<BankId | 'all'>('all');

  const transactions = useLiveQuery(() => db.transactions.toArray(), []);
  const categories = useLiveQuery(() => db.categories.toArray(), []);

  const categoryMap = useMemo(
    () => new Map((categories ?? []).map((c) => [c.id, c])),
    [categories]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions ?? []) {
      set.add(tx.date.slice(0, 7));
    }
    return [...set].sort().reverse();
  }, [transactions]);

  const filtered = useMemo(() => {
    return (transactions ?? []).filter((tx) => {
      if (selectedMonth !== 'all' && !tx.date.startsWith(selectedMonth)) {
        return false;
      }
      if (selectedBank !== 'all' && tx.bankId !== selectedBank) {
        return false;
      }
      return true;
    });
  }, [transactions, selectedMonth, selectedBank]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let transfersOut = 0;
    let needsReview = 0;

    for (const tx of filtered) {
      if (tx.needsReview) needsReview++;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
      else if (tx.type === 'transfer' && tx.rawDirection === 'out')
        transfersOut += tx.amount;
    }

    return {
      income,
      expense,
      net: income - expense,
      transfersOut,
      needsReview,
    };
  }, [filtered]);

  const expensesByCategory = useMemo(() => {
    const totals = new Map<string, number>();
    for (const tx of filtered) {
      if (tx.type !== 'expense') continue;
      const key = tx.categoryId ?? '__uncategorized__';
      totals.set(key, (totals.get(key) ?? 0) + tx.amount);
    }

    return [...totals.entries()]
      .map(([catId, amount]) => {
        const cat =
          catId === '__uncategorized__' ? undefined : categoryMap.get(catId);
        return {
          catId,
          name: cat?.name ?? 'Без категории',
          color: cat?.color ?? '#f59e0b',
          amount,
          percent: summary.expense > 0 ? (amount / summary.expense) * 100 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [filtered, categoryMap, summary.expense]);

  const monthlySeries = useMemo(() => {
    const map = new Map<string, { income: number; expense: number }>();
    for (const tx of transactions ?? []) {
      if (selectedBank !== 'all' && tx.bankId !== selectedBank) continue;
      if (tx.type === 'transfer') continue;
      const month = tx.date.slice(0, 7);
      const entry = map.get(month) ?? { income: 0, expense: 0 };
      if (tx.type === 'income') entry.income += tx.amount;
      else if (tx.type === 'expense') entry.expense += tx.amount;
      map.set(month, entry);
    }
    const items = [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([month, vals]) => ({ month, ...vals }));
    const maxVal = Math.max(
      1,
      ...items.map((i) => Math.max(i.income, i.expense))
    );
    return { items, maxVal };
  }, [transactions, selectedBank]);

  const bankBreakdown = useMemo(() => {
    const res: Record<
      BankId,
      { income: number; expense: number; transfers: number; count: number }
    > = {
      sber: { income: 0, expense: 0, transfers: 0, count: 0 },
      tbank: { income: 0, expense: 0, transfers: 0, count: 0 },
      yandex: { income: 0, expense: 0, transfers: 0, count: 0 },
    };

    for (const tx of filtered) {
      const b = res[tx.bankId];
      b.count++;
      if (tx.type === 'income') b.income += tx.amount;
      else if (tx.type === 'expense') b.expense += tx.amount;
      else b.transfers += tx.amount;
    }

    return res;
  }, [filtered]);

  if ((transactions?.length ?? 0) === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center space-y-4">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <FileUp className="h-7 w-7" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h3 className="text-lg font-semibold text-slate-100">
            Загрузите первую банковскую выписку
          </h3>
          <p className="text-sm text-slate-400">
            Поддерживаются PDF-выписки Сбера, Т-Банка и Яндекс Банка. Всё хранится и считается локально в вашем браузере.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToImport}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
        >
          <FileUp className="h-4 w-4" />
          Перейти к импорту
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Period + bank filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'sber', 'tbank', 'yandex'] as const).map((bankId) => {
            const active = selectedBank === bankId;
            return (
              <button
                key={bankId}
                type="button"
                onClick={() => setSelectedBank(bankId)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {bankId === 'all' ? 'Все банки' : BANKS[bankId].name}
              </button>
            );
          })}
        </div>

        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="all">За весь период</option>
          {availableMonths.map((m) => (
            <option key={m} value={m}>
              {formatMonthKey(m)}
            </option>
          ))}
        </select>
      </div>

      {/* Needs review alert */}
      {summary.needsReview > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              Есть <strong>{summary.needsReview}</strong> неразмеченных операций
              — назначьте им категории или создайте правила.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onGoToTransactions({
                onlyReview: true,
                bankId: selectedBank,
                month: selectedMonth,
              })
            }
            className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 cursor-pointer"
          >
            Разметить
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Доходы"
          value={formatMoney(summary.income)}
          icon={<ArrowUpRight className="h-4 w-4 text-emerald-400" />}
          accent="text-emerald-400"
        />
        <KpiCard
          label="Расходы"
          value={formatMoney(summary.expense)}
          icon={<ArrowDownRight className="h-4 w-4 text-rose-400" />}
          accent="text-rose-300"
        />
        <KpiCard
          label="Чистый баланс"
          value={`${summary.net >= 0 ? '+' : ''}${formatMoney(summary.net)}`}
          icon={<Wallet className="h-4 w-4 text-sky-400" />}
          accent={summary.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}
        />
        <KpiCard
          label="Переводы (исх.)"
          value={formatMoney(summary.transfersOut)}
          icon={<ArrowLeftRight className="h-4 w-4 text-slate-400" />}
          accent="text-slate-300"
          sub="Не включены в расходы"
        />
      </div>

      {/* Category breakdown + Monthly chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Expenses by Category */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">
              Расходы по категориям
            </h3>
            <span className="text-xs text-slate-400">
              Клик — открыть операции
            </span>
          </div>

          {expensesByCategory.length === 0 ? (
            <p className="text-sm text-slate-400">
              Нет расходов за выбранный период.
            </p>
          ) : (
            <div className="space-y-3">
              {expensesByCategory.map((item) => (
                <button
                  key={item.catId}
                  type="button"
                  onClick={() =>
                    onGoToTransactions({
                      categoryId:
                        item.catId === '__uncategorized__'
                          ? 'uncategorized'
                          : item.catId,
                      bankId: selectedBank,
                      month: selectedMonth,
                    })
                  }
                  className="w-full text-left group space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-slate-200 group-hover:text-white">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="tabular-nums text-slate-300 shrink-0 ml-2">
                      <strong>{formatMoney(item.amount)}</strong>{' '}
                      <span className="text-slate-500">
                        ({item.percent.toFixed(1)}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-800/80 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(2, item.percent)}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Monthly Cashflow */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">
              Доходы и расходы по месяцам
            </h3>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Доходы
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-400" />
                Расходы
              </span>
            </div>
          </div>

          {monthlySeries.items.length === 0 ? (
            <p className="text-sm text-slate-400">Недостаточно данных.</p>
          ) : (
            <div className="space-y-3">
              {monthlySeries.items.map((row) => (
                <div key={row.month} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedMonth((prev) =>
                          prev === row.month ? 'all' : row.month
                        )
                      }
                      className={`font-medium cursor-pointer hover:underline ${
                        selectedMonth === row.month
                          ? 'text-emerald-300'
                          : 'text-slate-300'
                      }`}
                    >
                      {formatMonthKey(row.month)}
                    </button>
                    <div className="flex items-center gap-3 tabular-nums text-[11px]">
                      <span className="text-emerald-400">
                        +{formatMoney(row.income)}
                      </span>
                      <span className="text-rose-300">
                        −{formatMoney(row.expense)}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-slate-800/70 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-400/90"
                        style={{
                          width: `${(row.income / monthlySeries.maxVal) * 100}%`,
                        }}
                      />
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800/70 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-400/90"
                        style={{
                          width: `${(row.expense / monthlySeries.maxVal) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* By Bank */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-200">По банкам</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(Object.keys(BANKS) as BankId[]).map((bankId) => {
            const bank = BANKS[bankId];
            const data = bankBreakdown[bankId];
            return (
              <div
                key={bankId}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: bank.accentColor }}
                    />
                    <span className="font-medium text-sm">{bank.name}</span>
                  </div>
                  <span className="text-xs text-slate-400">
                    {data.count} опер.
                  </span>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Доходы</span>
                    <span className="text-emerald-400 tabular-nums">
                      {formatMoney(data.income)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Расходы</span>
                    <span className="text-rose-300 tabular-nums">
                      {formatMoney(data.expense)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Переводы</span>
                    <span className="text-slate-300 tabular-nums">
                      {formatMoney(data.transfers)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon,
  accent,
  sub,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  accent: string;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-1.5">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>{label}</span>
        {icon}
      </div>
      <div className={`text-xl font-semibold tabular-nums ${accent}`}>
        {value}
      </div>
      {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}
