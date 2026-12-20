import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Download,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { db } from '@/db/database';
import { ensureSeedData } from '@/db/seed';
import {
  downloadBackupJson,
  restoreBackupFromFile,
} from '@/utils/backup';

export function SettingsPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const counts = useLiveQuery(async () => {
    const [transactions, categories, rules, batches] = await Promise.all([
      db.transactions.count(),
      db.categories.count(),
      db.rules.count(),
      db.importBatches.count(),
    ]);
    return { transactions, categories, rules, batches };
  }, []);

  const handleExport = async () => {
    setErrorMsg(null);
    await downloadBackupJson();
    setStatusMsg('Резервная копия JSON скачана.');
  };

  const handleRestore = async (file: File) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await restoreBackupFromFile(file, restoreMode);
      setStatusMsg(
        `Бэкап восстановлен (${restoreMode === 'replace' ? 'замена' : 'объединение'}): операций ${res.transactions}, правил ${res.rules}, категорий ${res.categories}.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Ошибка восстановления бэкапа'
      );
    }
  };

  const handleClearAll = async () => {
    const confirmed = window.confirm(
      'Очистить всю локальную базу в этом браузере (операции, правила, импорты)? Перед этим рекомендуется скачать резервную копию.'
    );
    if (!confirmed) return;

    await db.transaction(
      'rw',
      db.transactions,
      db.categories,
      db.rules,
      db.importBatches,
      async () => {
        await Promise.all([
          db.transactions.clear(),
          db.categories.clear(),
          db.rules.clear(),
          db.importBatches.clear(),
        ]);
      }
    );
    await ensureSeedData();
    setStatusMsg('База очищена, базовые категории и правила восстановлены.');
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Storage summary */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-200">
          Локальная база в браузере (IndexedDB)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-slate-400">Операций</div>
            <div className="mt-1 text-lg font-semibold">
              {counts?.transactions ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-slate-400">Категорий</div>
            <div className="mt-1 text-lg font-semibold">
              {counts?.categories ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-slate-400">Правил</div>
            <div className="mt-1 text-lg font-semibold">
              {counts?.rules ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-slate-400">Импортов</div>
            <div className="mt-1 text-lg font-semibold">
              {counts?.batches ?? 0}
            </div>
          </div>
        </div>
      </section>

      {/* Export / Import */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-200">
            Резервное копирование и перенос между устройствами
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Так как приложение работает без бэкенда, вы можете в любой момент выгрузить все операции, категории и правила в JSON-файл и загрузить их в другом браузере.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Скачать бэкап (JSON)
          </button>

          <div className="inline-flex items-center gap-2">
            <select
              value={restoreMode}
              onChange={(e) =>
                setRestoreMode(e.target.value as 'merge' | 'replace')
              }
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="merge">Объединить (без дублей)</option>
              <option value="replace">Заменить текущую базу</option>
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleRestore(file);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              Загрузить JSON
            </button>
          </div>
        </div>
      </section>

      {/* Danger zone */}
      <section className="rounded-2xl border border-rose-500/30 bg-rose-500/[0.04] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-rose-200 flex items-center gap-2">
            <RotateCcw className="h-4 w-4" />
            Очистить локальные данные
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Удаляет все операции, импорты и пользовательские правила из IndexedDB этого браузера.
          </p>
        </div>
        <button
          type="button"
          onClick={handleClearAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/25 cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
          Сбросить базу
        </button>
      </section>
    </div>
  );
}
