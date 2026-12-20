import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Merge,
  Plus,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import {
  splitTransaction,
  unsplitTransaction,
  type SplitPartInput,
} from '@/services/splitService';
import {
  BANKS,
  type Category,
  type Transaction,
  type TransactionType,
} from '@/types';
import { formatDateTime, formatMoney } from '@/utils/format';

interface SplitModalProps {
  transaction: Transaction;
  /** Existing sibling parts if this transaction is already split */
  existingGroup: Transaction[];
  categories: Category[];
  onClose: () => void;
  onChanged: (message: string) => void;
}

interface DraftPart {
  key: string;
  amountStr: string;
  type: TransactionType;
  categoryId: string;
  note: string;
}

function parseInputAmount(raw: string): number {
  const normalized = raw.replace(/\s+/g, '').replace(',', '.');
  const num = Number.parseFloat(normalized);
  return Number.isFinite(num) ? num : 0;
}

function formatInputAmount(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return rounded % 1 === 0 ? String(rounded) : rounded.toFixed(2);
}

export function SplitModal({
  transaction,
  existingGroup,
  categories,
  onClose,
  onChanged,
}: SplitModalProps) {
  const isEditingSplit = Boolean(transaction.splitGroupId) && existingGroup.length >= 2;

  const totalAmount = useMemo(() => {
    if (transaction.originalAmount) return transaction.originalAmount;
    if (isEditingSplit) {
      return (
        existingGroup.reduce((s, t) => s + Math.round(t.amount * 100), 0) / 100
      );
    }
    return transaction.amount;
  }, [transaction, existingGroup, isEditingSplit]);

  const totalCents = Math.round(totalAmount * 100);

  const hasCat = (id: string) => categories.some((c) => c.id === id);

  const [parts, setParts] = useState<DraftPart[]>(() => {
    if (isEditingSplit) {
      return existingGroup.map((tx, idx) => ({
        key: `${tx.id}-${idx}`,
        amountStr: formatInputAmount(tx.amount),
        type: tx.type,
        categoryId: tx.categoryId ?? '',
        note: tx.note ?? '',
      }));
    }

    const isIncoming = transaction.rawDirection === 'in';
    const transferCat = hasCat('transfers') ? 'transfers' : '';
    const secondCat = isIncoming
      ? hasCat('transfers_in')
        ? 'transfers_in'
        : hasCat('salary')
          ? 'salary'
          : ''
      : transaction.categoryId && transaction.categoryId !== 'transfers'
        ? transaction.categoryId
        : hasCat('other')
          ? 'other'
          : '';

    return [
      {
        key: 'part-0',
        amountStr: '',
        type: 'transfer',
        categoryId: transferCat,
        note: isIncoming ? 'Возврат основной суммы' : 'Возвратная часть',
      },
      {
        key: 'part-1',
        amountStr: '',
        type: isIncoming ? 'income' : 'expense',
        categoryId: secondCat,
        note: isIncoming ? 'Проценты / разница' : 'Реальный расход',
      },
    ];
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sumCents = useMemo(
    () =>
      parts.reduce(
        (sum, p) => sum + Math.round(parseInputAmount(p.amountStr) * 100),
        0
      ),
    [parts]
  );

  const remainingCents = totalCents - sumCents;
  const isExact =
    remainingCents === 0 &&
    parts.length >= 2 &&
    parts.every((p) => Math.round(parseInputAmount(p.amountStr) * 100) > 0);

  const handleAmountChange = (index: number, value: string) => {
    setError(null);
    setParts((prev) => {
      const next = prev.map((p, i) =>
        i === index ? { ...p, amountStr: value } : p
      );

      // Convenience: for 2-part split, automatically calculate the complement!
      if (next.length === 2) {
        const parsed = parseInputAmount(value);
        const parsedCents = Math.round(parsed * 100);
        const otherIndex = index === 0 ? 1 : 0;
        if (parsedCents > 0 && parsedCents < totalCents) {
          const rest = (totalCents - parsedCents) / 100;
          next[otherIndex] = {
            ...next[otherIndex],
            amountStr: formatInputAmount(rest),
          };
        }
      }

      return next;
    });
  };

  const handleSplitHalf = () => {
    setError(null);
    const firstCents = Math.floor(totalCents / 2);
    const secondCents = totalCents - firstCents;
    setParts((prev) => {
      const base = prev.slice(0, 2);
      if (base.length < 2) return prev;
      return [
        { ...base[0], amountStr: formatInputAmount(firstCents / 100) },
        { ...base[1], amountStr: formatInputAmount(secondCents / 100) },
      ];
    });
  };

  const handleAddPart = () => {
    const rest = remainingCents > 0 ? formatInputAmount(remainingCents / 100) : '';
    setParts((prev) => [
      ...prev,
      {
        key: `part-${Date.now()}-${prev.length}`,
        amountStr: rest,
        type: transaction.rawDirection === 'in' ? 'income' : 'expense',
        categoryId: '',
        note: '',
      },
    ]);
  };

  const handleRemovePart = (index: number) => {
    if (parts.length <= 2) return;
    setParts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const payload: SplitPartInput[] = parts.map((p) => ({
      amount: Math.round(parseInputAmount(p.amountStr) * 100) / 100,
      type: p.type,
      categoryId: p.categoryId || undefined,
      note: p.note.trim() || undefined,
    }));

    setSaving(true);
    try {
      await splitTransaction(transaction.id, payload);
      onChanged(`Операция разделена на ${payload.length} части.`);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось разделить операцию'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUnsplit = async () => {
    if (!transaction.splitGroupId) return;
    setSaving(true);
    try {
      await unsplitTransaction(transaction.splitGroupId);
      onChanged('Части объединены обратно в исходную операцию.');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось объединить части'
      );
    } finally {
      setSaving(false);
    }
  };

  const bank = BANKS[transaction.bankId];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2">
            <Scissors className="h-5 w-5 text-violet-400" />
            <h3 className="text-lg font-semibold">
              {isEditingSplit
                ? 'Редактировать разделение операции'
                : 'Разделить операцию на части'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-6 space-y-5 max-h-[84vh] overflow-y-auto"
        >
          {/* Original tx summary */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span
                  className="inline-flex items-center rounded px-1.5 py-0.5 font-medium"
                  style={{
                    backgroundColor: bank.badgeBg,
                    color: bank.badgeText,
                  }}
                >
                  {bank.shortName}
                </span>
                <span>{formatDateTime(transaction.date)}</span>
              </div>
              <div className="text-sm text-slate-100 break-words">
                {transaction.description}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[11px] text-slate-400">Исходная сумма</div>
              <div className="text-lg font-semibold tabular-nums text-slate-100">
                {transaction.rawDirection === 'in' ? '+' : '−'}
                {formatMoney(totalAmount, transaction.currency)}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          {/* Quick helpers */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">
              Введите сумму в 1-ю часть — остаток во 2-й посчитается автоматически.
            </span>
            <button
              type="button"
              onClick={handleSplitHalf}
              className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              Пополам (50/50)
            </button>
          </div>

          {/* Parts list */}
          <div className="space-y-3">
            {parts.map((part, idx) => (
              <div
                key={part.key}
                className="rounded-xl border border-slate-800 bg-slate-950/50 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">
                    Часть #{idx + 1}
                  </span>
                  {parts.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePart(idx)}
                      className="rounded p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                      title="Удалить часть"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Сумма ({transaction.currency})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoFocus={idx === 0 && !isEditingSplit}
                      value={part.amountStr}
                      onChange={(e) => handleAmountChange(idx, e.target.value)}
                      placeholder="0.00"
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 tabular-nums focus:border-violet-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Тип
                    </label>
                    <select
                      value={part.type}
                      onChange={(e) =>
                        setParts((prev) =>
                          prev.map((p, i) =>
                            i === idx
                              ? { ...p, type: e.target.value as TransactionType }
                              : p
                          )
                        )
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-violet-400 focus:outline-none"
                    >
                      <option value="transfer">Перевод</option>
                      <option value="expense">Расход</option>
                      <option value="income">Доход</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Категория
                    </label>
                    <select
                      value={part.categoryId}
                      onChange={(e) =>
                        setParts((prev) =>
                          prev.map((p, i) =>
                            i === idx
                              ? { ...p, categoryId: e.target.value }
                              : p
                          )
                        )
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-violet-400 focus:outline-none"
                    >
                      <option value="">— Без категории —</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <input
                    type="text"
                    value={part.note}
                    onChange={(e) =>
                      setParts((prev) =>
                        prev.map((p, i) =>
                          i === idx ? { ...p, note: e.target.value } : p
                        )
                      )
                    }
                    placeholder="Комментарий к части (необязательно)"
                    className="w-full rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddPart}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Добавить ещё часть
          </button>

          {/* Balance check bar */}
          <div
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
              isExact
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {isExact && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
              <span>
                Распределено:{' '}
                <strong className="tabular-nums">
                  {formatMoney(sumCents / 100, transaction.currency)}
                </strong>{' '}
                из{' '}
                <strong className="tabular-nums">
                  {formatMoney(totalAmount, transaction.currency)}
                </strong>
              </span>
            </div>
            <span className="font-semibold tabular-nums">
              {remainingCents === 0
                ? 'Сходится точно!'
                : remainingCents > 0
                  ? `Осталось: ${formatMoney(remainingCents / 100, transaction.currency)}`
                  : `Превышение: ${formatMoney(Math.abs(remainingCents) / 100, transaction.currency)}`}
            </span>
          </div>

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
            <div>
              {isEditingSplit && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleUnsplit}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-amber-500/40 hover:bg-amber-500/10 hover:text-amber-200 cursor-pointer"
                >
                  <Merge className="h-3.5 w-3.5" />
                  Объединить обратно
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={saving || !isExact}
                className="rounded-lg bg-violet-500 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-400 disabled:opacity-45 cursor-pointer"
              >
                {saving ? 'Сохраняю...' : 'Сохранить разделение'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
