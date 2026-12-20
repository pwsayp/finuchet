import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Database,
  FileUp,
  LayoutDashboard,
  ListOrdered,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { db } from '@/db/database';
import { ensureSeedData } from '@/db/seed';
import { applyRulesToTransactions } from '@/services/rulesService';
import { DashboardPage } from '@/pages/DashboardPage';
import { ImportPage } from '@/pages/ImportPage';
import { RulesPage } from '@/pages/RulesPage';
import { SettingsPage } from '@/pages/SettingsPage';
import {
  TransactionsPage,
  type TransactionsFilterInit,
} from '@/pages/TransactionsPage';

type NavTab = 'dashboard' | 'transactions' | 'import' | 'rules' | 'settings';

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}[] = [
  {
    id: 'dashboard',
    label: 'Обзор',
    subtitle: 'Доходы, расходы и аналитика по категориям и банкам',
    icon: LayoutDashboard,
  },
  {
    id: 'transactions',
    label: 'Операции',
    subtitle: 'Просмотр, разметка категорий и создание правил в один клик',
    icon: ListOrdered,
  },
  {
    id: 'import',
    label: 'Импорт выписок',
    subtitle: 'Локальный разбор PDF-выписок Сбера, Т-Банка и Яндекс Банка',
    icon: FileUp,
  },
  {
    id: 'rules',
    label: 'Правила и категории',
    subtitle: 'Настройка автоматической категоризации операций',
    icon: SlidersHorizontal,
  },
  {
    id: 'settings',
    label: 'Бэкап и данные',
    subtitle: 'Экспорт, восстановление и управление локальной базой браузера',
    icon: Settings,
  },
];

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [txFilterInit, setTxFilterInit] = useState<
    TransactionsFilterInit | undefined
  >(undefined);
  const [txFilterKey, setTxFilterKey] = useState(0);
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    ensureSeedData()
      .then(async (rulesUpgraded) => {
        if (rulesUpgraded) {
          await applyRulesToTransactions({ includeManual: false });
        }
        setDbReady(true);
      })
      .catch((err) => {
        console.error('Failed to initialize local database:', err);
      });
  }, []);

  const reviewCount = useLiveQuery(
    async () => (await db.transactions.toArray()).filter((t) => t.needsReview).length,
    []
  );

  const navigateToTransactions = (filter?: TransactionsFilterInit) => {
    setTxFilterInit(filter);
    setTxFilterKey((k) => k + 1);
    setActiveTab('transactions');
  };

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab)!;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-800 bg-slate-900/60 p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2.5 px-2 py-2 mb-5">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-semibold text-base leading-tight">FinUchet</h1>
              <p className="text-xs text-slate-400">Локальный учёт</p>
            </div>
          </div>

          <nav className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-1 gap-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (id === 'transactions') {
                      setTxFilterInit(undefined);
                      setTxFilterKey((k) => k + 1);
                    }
                    setActiveTab(id);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                  {id === 'transactions' && (reviewCount ?? 0) > 0 && (
                    <span className="rounded-full bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300 tabular-nums">
                      {reviewCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden md:block mt-6 pt-4 border-t border-slate-800/80 space-y-2 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>Всё хранится только в вашем браузере</span>
          </div>
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-sky-400 shrink-0" />
            <span>IndexedDB: {dbReady ? 'готова' : 'инициализация...'}</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 md:p-8 lg:p-10 max-w-6xl w-full mx-auto space-y-6">
        <header className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight">
            {currentNav.label}
          </h2>
          <p className="text-sm text-slate-400">{currentNav.subtitle}</p>
        </header>

        {activeTab === 'dashboard' && (
          <DashboardPage
            onGoToImport={() => setActiveTab('import')}
            onGoToTransactions={navigateToTransactions}
          />
        )}
        {activeTab === 'transactions' && (
          <TransactionsPage key={txFilterKey} initialFilter={txFilterInit} />
        )}
        {activeTab === 'import' && (
          <ImportPage onGoToReview={() => navigateToTransactions()} />
        )}
        {activeTab === 'rules' && <RulesPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
}
