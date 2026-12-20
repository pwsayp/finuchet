import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '@/db/database';
import {
  commitImportPreview,
  deleteImportBatch,
  prepareImportPreview,
  type ImportPreview,
} from '@/services/importService';
import { BANKS, type BankId } from '@/types';
import { formatDate, formatDateTime, formatMoney } from '@/utils/format';

interface ImportPageProps {
  onGoToReview: () => void;
}

export function ImportPage({ onGoToReview }: ImportPageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedBank, setSelectedBank] = useState<BankId | 'auto'>('auto');
  const [isDragging, setIsDragging] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [previews, setPreviews] = useState<ImportPreview[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [committing, setCommitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const batches = useLiveQuery(
    () => db.importBatches.orderBy('importedAt').reverse().toArray(),
    []
  );
  const categories = useLiveQuery(() => db.categories.toArray(), []);
  const categoryMap = new Map(categories?.map((c) => [c.id, c]) ?? []);

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setLoadingFiles(true);
    setErrors([]);
    setSuccessMsg(null);

    const nextPreviews: ImportPreview[] = [];
    const nextErrors: string[] = [];

    for (const file of files) {
      try {
        const preview = await prepareImportPreview(
          file,
          selectedBank === 'auto' ? undefined : selectedBank
        );
        nextPreviews.push(preview);
      } catch (err) {
        nextErrors.push(
          `${file.name}: ${err instanceof Error ? err.message : 'Ошибка разбора PDF'}`
        );
      }
    }

    setPreviews((prev) => [...prev, ...nextPreviews]);
    setErrors(nextErrors);
    setLoadingFiles(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void processFiles(e.dataTransfer.files);
    }
  };

  const handleCommitAll = async () => {
    if (previews.length === 0) return;
    setCommitting(true);
    setErrors([]);
    try {
      let totalAdded = 0;
      let totalSkipped = 0;
      let totalReview = 0;

      for (const preview of previews) {
        const batch = await commitImportPreview(preview);
        totalAdded += batch.addedRows;
        totalSkipped += batch.skippedDuplicates;
        totalReview += preview.needsReviewRows;
      }

      setPreviews([]);
      setSuccessMsg(
        `Импорт завершён: добавлено ${totalAdded} операций, пропущено дублей: ${totalSkipped}` +
          (totalReview > 0 ? `. Требуют разметки: ${totalReview}.` : '.')
      );
    } catch (err) {
      setErrors([
        err instanceof Error ? err.message : 'Ошибка сохранения в локальную БД',
      ]);
    } finally {
      setCommitting(false);
    }
  };

  const handleRemovePreview = (idx: number) => {
    setPreviews((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleDeleteBatch = async (batchId: string, fileName: string) => {
    const confirmed = window.confirm(
      `Удалить импорт «${fileName}» и все связанные с ним операции?`
    );
    if (!confirmed) return;
    await deleteImportBatch(batchId);
  };

  return (
    <div className="space-y-6">
      {/* Privacy banner + bank selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <div className="font-medium text-slate-100">
              100% локальная обработка в браузере
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              PDF-выписки разбираются прямо в памяти браузера, никуда не отправляются и нигде на сервере не сохраняются.
            </p>
          </div>
        </div>

        <div className="shrink-0">
          <select
            value={selectedBank}
            onChange={(e) => setSelectedBank(e.target.value as BankId | 'auto')}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="auto">Банк: автоопределение</option>
            <option value="sber">Сбер (PDF)</option>
            <option value="tbank">Т-Банк (PDF)</option>
            <option value="yandex">Яндекс Банк (PDF)</option>
          </select>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`rounded-2xl border-2 border-dashed p-10 text-center transition-colors cursor-pointer ${
          isDragging
            ? 'border-emerald-400 bg-emerald-500/10'
            : 'border-slate-700 bg-slate-900/40 hover:border-slate-500 hover:bg-slate-900/70'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void processFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        {loadingFiles ? (
          <div className="flex flex-col items-center gap-3 text-slate-300">
            <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
            <div className="font-medium">Разбираю PDF-выписки...</div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <FileUp className="h-6 w-6" />
            </div>
            <div>
              <div className="text-base font-medium text-slate-100">
                Перетащите PDF-выписки сюда или нажмите для выбора
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Можно загрузить сразу несколько файлов: Сбер, Т-Банк, Яндекс Банк. Повторные операции автоматически отфильтруются.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Errors */}
      {errors.length > 0 && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-1 text-sm text-rose-200">
          {errors.map((err, i) => (
            <div key={i} className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{err}</span>
            </div>
          ))}
        </div>
      )}

      {/* Success message */}
      {successMsg && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={onGoToReview}
            className="shrink-0 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            Открыть операции
          </button>
        </div>
      )}

      {/* Previews ready to commit */}
      {previews.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold">
              Предпросмотр перед импортом ({previews.length})
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviews([])}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Очистить
              </button>
              <button
                type="button"
                disabled={committing}
                onClick={handleCommitAll}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                {committing
                  ? 'Импортирую...'
                  : `Импортировать (${previews.reduce((s, p) => s + p.newRows, 0)} новых)`}
              </button>
            </div>
          </div>

          {previews.map((preview, idx) => {
            const bank = BANKS[preview.parseResult.bankId];
            const { summary, warnings } = preview.parseResult;
            const hasReconciliation =
              summary.expectedIncome !== undefined ||
              summary.expectedExpense !== undefined;
            const reconciledOk = hasReconciliation && warnings.length === 0;

            return (
              <div
                key={`${preview.fileName}-${idx}`}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold"
                        style={{
                          backgroundColor: bank.badgeBg,
                          color: bank.badgeText,
                        }}
                      >
                        {bank.name}
                      </span>
                      <span className="font-medium text-sm text-slate-100">
                        {preview.fileName}
                      </span>
                      {summary.periodStart && summary.periodEnd && (
                        <span className="text-xs text-slate-400">
                          ({formatDate(summary.periodStart)} —{' '}
                          {formatDate(summary.periodEnd)})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                      <span>Всего строк: <strong className="text-slate-200">{preview.totalRows}</strong></span>
                      <span>Новых: <strong className="text-emerald-400">{preview.newRows}</strong></span>
                      <span>Дублей пропущено: <strong className="text-slate-300">{preview.duplicateRows}</strong></span>
                      <span>Автокатегоризировано: <strong className="text-sky-400">{preview.autoCategorizedRows}</strong></span>
                      <span>На разметку: <strong className="text-amber-400">{preview.needsReviewRows}</strong></span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemovePreview(idx)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Reconciliation badge */}
                {reconciledOk && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Сверка с итогом выписки сошлась до копейки: поступления{' '}
                      <strong>{formatMoney(summary.parsedIncome)}</strong>, списания{' '}
                      <strong>{formatMoney(summary.parsedExpense)}</strong>.
                    </span>
                  </div>
                )}

                {warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 space-y-1">
                    {warnings.map((w, wi) => (
                      <div key={wi} className="flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Sample rows */}
                {preview.rows.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-950/80 text-slate-400">
                        <tr>
                          <th className="px-3 py-2 font-medium">Дата</th>
                          <th className="px-3 py-2 font-medium">Описание</th>
                          <th className="px-3 py-2 font-medium">Категория</th>
                          <th className="px-3 py-2 font-medium text-right">Сумма</th>
                          <th className="px-3 py-2 font-medium text-right">Статус</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {preview.rows.slice(0, 8).map((row) => {
                          const cat = row.categoryId
                            ? categoryMap.get(row.categoryId)
                            : undefined;
                          return (
                            <tr
                              key={row.hash}
                              className={row.isDuplicate ? 'opacity-45' : ''}
                            >
                              <td className="px-3 py-2 whitespace-nowrap text-slate-400">
                                {formatDateTime(row.draft.date)}
                              </td>
                              <td className="px-3 py-2 max-w-xs truncate text-slate-200">
                                {row.draft.description}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap">
                                {cat ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: cat.color }}
                                    />
                                    <span>{cat.name}</span>
                                  </span>
                                ) : (
                                  <span className="text-amber-400">На разметку</span>
                                )}
                              </td>
                              <td
                                className={`px-3 py-2 text-right whitespace-nowrap font-medium tabular-nums ${
                                  row.resolvedType === 'transfer'
                                    ? 'text-slate-400'
                                    : row.draft.rawDirection === 'in'
                                      ? 'text-emerald-400'
                                      : 'text-rose-300'
                                }`}
                              >
                                {row.draft.rawDirection === 'in' ? '+' : '−'}
                                {formatMoney(row.draft.amount, row.draft.currency)}
                              </td>
                              <td className="px-3 py-2 text-right whitespace-nowrap">
                                {row.isDuplicate ? (
                                  <span className="text-slate-500">Дубль</span>
                                ) : (
                                  <span className="text-emerald-400">Новая</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {preview.rows.length > 8 && (
                      <div className="bg-slate-950/50 px-3 py-1.5 text-center text-xs text-slate-400">
                        Показано 8 из {preview.rows.length} операций
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Import history */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-200">
          История импортов ({batches?.length ?? 0})
        </h3>
        {!batches || batches.length === 0 ? (
          <p className="text-sm text-slate-400">
            Выписки ещё не загружались.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {batches.map((batch) => {
              const bank = BANKS[batch.bankId];
              return (
                <div
                  key={batch.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium"
                        style={{
                          backgroundColor: bank.badgeBg,
                          color: bank.badgeText,
                        }}
                      >
                        {bank.shortName}
                      </span>
                      <span className="font-medium text-slate-200">
                        {batch.fileName}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      Загружен {formatDateTime(batch.importedAt)}
                      {batch.periodStart && batch.periodEnd
                        ? ` · период ${formatDate(batch.periodStart)} — ${formatDate(batch.periodEnd)}`
                        : ''}
                      {` · добавлено ${batch.addedRows}, дублей ${batch.skippedDuplicates}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteBatch(batch.id, batch.fileName)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 px-2.5 py-1.5 text-xs text-slate-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                    title="Удалить этот импорт и его операции"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Откатить
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
