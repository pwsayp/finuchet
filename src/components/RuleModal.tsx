import { useMemo, useState } from 'react';
import { X, Sparkles } from 'lucide-react';
import { matchRule } from '@/rules/matcher';
import {
  BANKS,
  type BankId,
  type CategorizationRule,
  type Category,
  type RuleMatchField,
  type RuleMatchType,
  type Transaction,
  type TransactionType,
} from '@/types';

export interface RuleFormSeed {
  id?: string;
  name?: string;
  pattern?: string;
  field?: RuleMatchField;
  matchType?: RuleMatchType;
  categoryId?: string;
  setTransactionType?: TransactionType;
  bankId?: BankId;
  transactionType?: TransactionType;
  priority?: number;
  enabled?: boolean;
}

interface RuleModalProps {
  initial?: RuleFormSeed;
  categories: Category[];
  existingTransactions: Transaction[];
  onClose: () => void;
  onSave: (
    ruleData: Omit<CategorizationRule, 'id' | 'createdAt'>,
    applyNow: boolean,
    editingId?: string
  ) => Promise<void>;
}

export function RuleModal({
  initial,
  categories,
  existingTransactions,
  onClose,
  onSave,
}: RuleModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [pattern, setPattern] = useState(initial?.pattern ?? '');
  const [field, setField] = useState<RuleMatchField>(initial?.field ?? 'any');
  const [matchType, setMatchType] = useState<RuleMatchType>(
    initial?.matchType ?? 'contains'
  );
  const [categoryId, setCategoryId] = useState(
    initial?.categoryId ?? categories[0]?.id ?? 'other'
  );
  const [overrideType, setOverrideType] = useState<TransactionType | ''>(
    initial?.setTransactionType ?? ''
  );
  const [bankId, setBankId] = useState<BankId | ''>(initial?.bankId ?? '');
  const [filterType, setFilterType] = useState<TransactionType | ''>(
    initial?.transactionType ?? ''
  );
  const [priority, setPriority] = useState(initial?.priority ?? 50);
  const [enabled, setEnabled] = useState(initial?.enabled ?? true);
  const [applyNow, setApplyNow] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewRule: CategorizationRule = useMemo(
    () => ({
      id: '__preview__',
      name: name.trim() || pattern.trim(),
      categoryId,
      setTransactionType: overrideType || undefined,
      priority,
      enabled: true,
      field,
      matchType,
      pattern: pattern.trim(),
      bankId: bankId || undefined,
      transactionType: filterType || undefined,
      createdAt: '',
    }),
    [
      name,
      categoryId,
      overrideType,
      priority,
      field,
      matchType,
      pattern,
      bankId,
      filterType,
    ]
  );

  const matchingSample = useMemo(() => {
    if (!pattern.trim()) return { count: 0, examples: [] as Transaction[] };
    const matched: Transaction[] = [];
    for (const tx of existingTransactions) {
      if (matchRule(tx, [previewRule])) {
        matched.push(tx);
      }
    }
    return { count: matched.length, examples: matched.slice(0, 3) };
  }, [existingTransactions, pattern, previewRule]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pattern.trim()) {
      setError('Укажите текст или шаблон для поиска.');
      return;
    }
    if (matchType === 'regex') {
      try {
        new RegExp(pattern.trim(), 'i');
      } catch {
        setError('Некорректное регулярное выражение.');
        return;
      }
    }

    setError(null);
    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim() || pattern.trim(),
          categoryId,
          setTransactionType: overrideType || undefined,
          priority: Number(priority) || 50,
          enabled,
          field,
          matchType,
          pattern: pattern.trim(),
          bankId: bankId || undefined,
          transactionType: filterType || undefined,
        },
        applyNow,
        initial?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения правила');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-400" />
            <h3 className="text-lg font-semibold">
              {initial?.id ? 'Редактировать правило' : 'Новое правило категоризации'}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Название правила
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например: Продукты у дома → Продукты"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Где искать
              </label>
              <select
                value={field}
                onChange={(e) => setField(e.target.value as RuleMatchField)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="any">Везде (описание, продавец, MCC)</option>
                <option value="description">Описание операции</option>
                <option value="merchant">Продавец (merchant)</option>
                <option value="bankCategory">Категория банка</option>
                <option value="mcc">MCC-код</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Способ совпадения
              </label>
              <select
                value={matchType}
                onChange={(e) => setMatchType(e.target.value as RuleMatchType)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="contains">Содержит текст</option>
                <option value="startsWith">Начинается с</option>
                <option value="exact">Точное совпадение</option>
                <option value="regex">Регулярное выражение (RegExp)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Шаблон поиска *
            </label>
            <input
              type="text"
              required
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="Например: Дикси или +7 900 123-45-67"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 font-mono focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Назначить категорию
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Задать тип операции
              </label>
              <select
                value={overrideType}
                onChange={(e) =>
                  setOverrideType(e.target.value as TransactionType | '')
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Оставить как в выписке</option>
                <option value="expense">Расход</option>
                <option value="income">Доход</option>
                <option value="transfer">Перевод (не считать в расходах)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Только для банка
              </label>
              <select
                value={bankId}
                onChange={(e) => setBankId(e.target.value as BankId | '')}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Любой банк</option>
                {(Object.keys(BANKS) as BankId[]).map((id) => (
                  <option key={id} value={id}>
                    {BANKS[id].name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Фильтр по типу
              </label>
              <select
                value={filterType}
                onChange={(e) =>
                  setFilterType(e.target.value as TransactionType | '')
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Любой тип</option>
                <option value="expense">Только расходы</option>
                <option value="income">Только доходы</option>
                <option value="transfer">Только переводы</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Приоритет (меньше = выше)
              </label>
              <input
                type="number"
                min={1}
                max={999}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Live match preview */}
          {existingTransactions.length > 0 && pattern.trim() && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Совпадений среди загруженных операций:</span>
                <span className="font-semibold text-emerald-400">
                  {matchingSample.count}
                </span>
              </div>
              {matchingSample.examples.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-300">
                  {matchingSample.examples.map((tx) => (
                    <li key={tx.id} className="truncate text-slate-400">
                      • {tx.description}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={applyNow}
                onChange={(e) => setApplyNow(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950 accent-emerald-500"
              />
              Сразу применить к существующим операциям
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950 accent-emerald-500"
              />
              Правило активно
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Сохраняю...' : 'Сохранить правило'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
