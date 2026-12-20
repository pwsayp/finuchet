import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Database,
  FileUp,
  LayoutDashboard,
  ListOrdered,
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { db } from '@/db/database';
import { ensureSeedData } from '@/db/seed';
import { BANKS, type BankId } from '@/types';

type NavTab = 'dashboard' | 'transactions' | 'import' | 'rules';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Обзор', icon: LayoutDashboard },
  { id: 'transactions', label: 'Операции', icon: ListOrdered },
  { id: 'import', label: 'Импорт выписок', icon: FileUp },
  { id: 'rules', label: 'Правила и категории', icon: SlidersHorizontal },
];

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    ensureSeedData()
      .then(() => setDbReady(true))
      .catch((err) => {
        console.error('Failed to initialize local database:', err);
      });
  }, []);

  const stats = useLiveQuery(async () => {
    const [transactions, categories, rules, batches] = await Promise.all([
      db.transactions.count(),
      db.categories.count(),
      db.rules.count(),
      db.importBatches.count(),
    ]);
    return { transactions, categories, rules, batches };
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-slate-800 bg-slate-900/60 p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2.5 px-2 py-2 mb-6">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-semibold text-base leading-tight">FinUchet</h1>
              <p className="text-xs text-slate-400">Локальный учёт</p>
            </div>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-800/80 space-y-2 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>Данные хранятся только в вашем браузере</span>
          </div>
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-sky-400 shrink-0" />
            <span>
              IndexedDB: {dbReady ? 'готова' : 'инициализация...'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 md:p-10 max-w-5xl w-full mx-auto space-y-8">
        <header className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight">
            {NAV_ITEMS.find((item) => item.id === activeTab)?.label}
          </h2>
          <p className="text-sm text-slate-400">
            Базовый каркас приложения готов. Следующий шаг — подключить парсеры выписок и экраны разметки.
          </p>
        </header>

        {/* Quick stats */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Операций" value={stats?.transactions ?? 0} />
          <StatCard label="Категорий" value={stats?.categories ?? 0} />
          <StatCard label="Правил" value={stats?.rules ?? 0} />
          <StatCard label="Импортов" value={stats?.batches ?? 0} />
        </section>

        {/* Supported banks */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
          <h3 className="text-sm font-medium text-slate-300 uppercase tracking-wider">
            Подключённые банки
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(Object.keys(BANKS) as BankId[]).map((bankId) => {
              const bank = BANKS[bankId];
              return (
                <div
                  key={bank.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 flex items-center gap-3"
                >
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: bank.accentColor }}
                  />
                  <div>
                    <div className="font-medium text-sm">{bank.name}</div>
                    <div className="text-xs text-slate-400">
                      Парсер готов к настройке под выписки
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <div className="text-xs text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
