import type { CategorizationRule, Category } from '@/types';
import { db } from './database';

export { BANK_CATEGORY_HINTS, MCC_CATEGORY_MAP } from '@/rules/dictionaries';

export const SEED_VERSION = 2;
const SEED_VERSION_STORAGE_KEY = 'finuchet_seed_version';

export const DEFAULT_CATEGORIES: Category[] = [
  // Расходы
  { id: 'groceries', name: 'Продукты', type: 'expense', color: '#10b981', isSystem: true },
  { id: 'food_delivery', name: 'Доставка еды', type: 'expense', color: '#84cc16', isSystem: true },
  { id: 'dining', name: 'Кафе и рестораны', type: 'expense', color: '#f59e0b', isSystem: true },
  { id: 'taxi', name: 'Такси', type: 'expense', color: '#facc15', isSystem: true },
  { id: 'transport', name: 'Транспорт', type: 'expense', color: '#3b82f6', isSystem: true },
  { id: 'auto', name: 'Авто и АЗС', type: 'expense', color: '#f97316', isSystem: true },
  { id: 'shopping', name: 'Маркетплейсы и покупки', type: 'expense', color: '#8b5cf6', isSystem: true },
  { id: 'clothes', name: 'Одежда и красота', type: 'expense', color: '#d946ef', isSystem: true },
  { id: 'housing', name: 'ЖКХ, дом и аренда', type: 'expense', color: '#0ea5e9', isSystem: true },
  { id: 'health', name: 'Здоровье и аптеки', type: 'expense', color: '#ef4444', isSystem: true },
  { id: 'telecom', name: 'Связь и интернет', type: 'expense', color: '#6366f1', isSystem: true },
  { id: 'subscriptions', name: 'Подписки и сервисы', type: 'expense', color: '#06b6d4', isSystem: true },
  { id: 'entertainment', name: 'Развлечения и досуг', type: 'expense', color: '#ec4899', isSystem: true },
  { id: 'hobbies', name: 'Хобби и увлечения', type: 'expense', color: '#a855f7', isSystem: true },
  { id: 'travel', name: 'Путешествия', type: 'expense', color: '#14b8a6', isSystem: true },
  { id: 'education', name: 'Образование и книги', type: 'expense', color: '#0891b2', isSystem: true },
  { id: 'credits', name: 'Кредиты и рассрочка', type: 'expense', color: '#dc2626', isSystem: true },
  { id: 'taxes_credit', name: 'Комиссии и налоги', type: 'expense', color: '#78716c', isSystem: true },
  { id: 'transfers_other', name: 'Переводы другим', type: 'expense', color: '#f43f5e', isSystem: true },

  // Доходы
  { id: 'salary', name: 'Зарплата и доход', type: 'income', color: '#22c55e', isSystem: true },
  { id: 'cashback', name: 'Кэшбэк и проценты', type: 'income', color: '#34d399', isSystem: true },
  { id: 'refund', name: 'Возвраты', type: 'income', color: '#38bdf8', isSystem: true },
  { id: 'transfers_in', name: 'Переводы мне', type: 'income', color: '#2dd4bf', isSystem: true },

  // Инвестиции, переводы и прочее
  { id: 'investments', name: 'Инвестиции', type: 'any', color: '#fbbf24', isSystem: true },
  { id: 'transfers', name: 'Переводы себе', type: 'transfer', color: '#64748b', isSystem: true },
  { id: 'other', name: 'Прочее', type: 'any', color: '#94a3b8', isSystem: true },
];

const NOW = '2026-01-01T00:00:00.000Z';

export const DEFAULT_RULES: CategorizationRule[] = [
  {
    id: 'sys-salary',
    name: 'Зарплата, аванс, премия и выплаты',
    categoryId: 'salary',
    setTransactionType: 'income',
    priority: 10,
    enabled: true,
    field: 'description',
    matchType: 'regex',
    pattern:
      'зарплат|заработн|аванс|преми[яиейю]|расч[её]т при увольнении|выплаты самозанятым|выплата по договору|оплата труда',
    createdAt: NOW,
  },
  {
    id: 'sys-refund',
    name: 'Возвраты и отмены покупок',
    categoryId: 'refund',
    setTransactionType: 'income',
    priority: 12,
    enabled: true,
    field: 'description',
    matchType: 'regex',
    pattern: 'возврат средств|отмена оплаты|возврат покупки',
    createdAt: NOW,
  },
  {
    id: 'sys-cashback',
    name: 'Кэшбэк, баллы и проценты на остаток',
    categoryId: 'cashback',
    setTransactionType: 'income',
    priority: 15,
    enabled: true,
    field: 'description',
    matchType: 'regex',
    pattern:
      'кэшбэк|кешбэк|cashback|компенсация покупок|процент.*остат|капитализация|вознаграждение за операции|выплата процентов',
    createdAt: NOW,
  },
  {
    id: 'sys-brokerage',
    name: 'Брокерский счёт и ИИС (инвестиции)',
    categoryId: 'investments',
    setTransactionType: 'transfer',
    priority: 20,
    enabled: true,
    field: 'description',
    matchType: 'regex',
    pattern:
      'брокерского сч[её]та|на брокерский сч[её]т|пополнение иис|на иис|с иис|на инвесткопилку',
    createdAt: NOW,
  },
  {
    id: 'sys-own-transfers',
    name: 'Переводы между своими счетами и СБП-пополнения',
    categoryId: 'transfers',
    setTransactionType: 'transfer',
    priority: 24,
    enabled: true,
    field: 'description',
    matchType: 'regex',
    pattern:
      'между своими счетами|перевод между счетами|собственных средств|перевод себе|внутренний перевод на договор|внутрибанковский перевод|пополнение\\. система быстрых платежей|внесение наличных через банкомат|с накопительного|на накопительный|в сейф|из сейфа',
    createdAt: NOW,
  },
  {
    id: 'sys-taxi',
    name: 'Такси (Яндекс Go, Uber, Ситимобил и др.)',
    categoryId: 'taxi',
    priority: 28,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'яндекс такси|yandex.*taxi|yandex\\.?go|яндекс\\s*go|uber|убер|ситимобил|citymobil|maxim|такси максим|indrive|drivee|вез[её]т|такси|\\b4121\\b',
    createdAt: NOW,
  },
  {
    id: 'sys-transport',
    name: 'Общественный транспорт, самокаты, каршеринг и ж/д',
    categoryId: 'transport',
    priority: 32,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'делимобиль|delimobil|ситидрайв|citydrive|belkacar|яндекс драйв|yandex.*drive|yandex.*scooter|yandex.*rasp|метрополитен|мосметро|metro tpp|gorelectrotrans|gorelektrotr|avtobusnyj|vest-servis|тройка|подорожник|мосгортранс|цппк|ржд|rzd|ж/д перевоз|аэроэкспресс|whoosh|юрент|urent',
    createdAt: NOW,
  },
  {
    id: 'sys-food-delivery',
    name: 'Доставка готовой еды (Яндекс Еда, Delivery)',
    categoryId: 'food_delivery',
    priority: 35,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern: 'яндекс еда|yandex[*. ]*eda|yandex.*ultima|деливери|delivery club',
    createdAt: NOW,
  },
  {
    id: 'sys-groceries',
    name: 'Супермаркеты и доставка продуктов',
    categoryId: 'groceries',
    priority: 40,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'пят[её]рочк|pyaterochk|магнит|magnit|перекр[её]ст|perekrestok|вкусвилл|vkusvill|лента|lenta|ашан|auchan|дикси|dixy|метро кэш|самокат|samokat|яндекс лавк|yandex.*lavka|сбермаркет|купер|kuper|красное|krasnoe|бристоль|азбука вкуса|av daily|ав daily|верный|чижик|окей|okey|глобус|spar|eurospar|universam|гастроном|продукты питания|vipfish',
    createdAt: NOW,
  },
  {
    id: 'sys-dining',
    name: 'Кафе, кофейни, пекарни и рестораны',
    categoryId: 'dining',
    priority: 45,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'додо|dodo|вкусно и точка|vkusno|ростикс|rostics|kfc|бургер кинг|burger king|шоколадниц|кофемания|cofix|кофикс|surf coffee|stars coffee|skuratov|etlon coffee|meren coffee|coffee|kofejnya|цех ?85|cekh ?85|коржов|korzhov|bushe|буше|булочная|bulochnaya|bakery|pekarnya|lyudilyubyat|людилюбят|теремок|крошка картошка|му-му|чайхона|тануки|якитория|влаваше|vlavashe|shaver|ресторан|кофейня|пекарня|кафе|kafe|шаурма|пицца|picca|feromon',
    createdAt: NOW,
  },
  {
    id: 'sys-auto',
    name: 'АЗС, мойки, парковки и автоуслуги',
    categoryId: 'auto',
    priority: 48,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'лукойл|lukoil|газпромнефть|gazpromneft|роснефть|rosneft|татнефть|tatneft|тебойл|teboil|нефтьмагистраль|яндекс заправк|yandex.*zapravki|азс|шиномонтаж|автомойк|парковк|автодор|платная дорога',
    createdAt: NOW,
  },
  {
    id: 'sys-health',
    name: 'Аптеки и медицина',
    categoryId: 'health',
    priority: 50,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'аптек|apteka|ригла|rigla|горздрав|gorzdrav|столички|36\\.6|планета здоровья|здравсити|еаптека|инвитро|invitro|гемотест|хеликс|медси|медицин|клиник|стоматолог|поликлиник|дента|ветеринар',
    createdAt: NOW,
  },
  {
    id: 'sys-telecom',
    name: 'Мобильная связь и интернет',
    categoryId: 'telecom',
    priority: 52,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'мтс(?!\\s*банк)|mts|мегафон|megafon|билайн|beeline|tele2|теле2|ibank\\.t2|sbermobail|t-mobile|t-bundle|йота|yota|ростелеком|дом\\.ру|эр-телеком|мгтс',
    createdAt: NOW,
  },
  {
    id: 'sys-subscriptions',
    name: 'Подписки, VPN и цифровые сервисы',
    categoryId: 'subscriptions',
    priority: 55,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'яндекс плюс|yandex.*plus|сервисы яндекса|сберпрайм|tinkoff pro|т-банк pro|кинопоиск|ivi\\.ru|старт\\.ру|vk музыка|telegram premium|boosty|adguard|snowballincome|vpn|redshield|apple\\.com|google storage|timeweb|selectel|reg\\.ru|рег\\.ру|yello-?card|virtual\\s*card|spotify|netflix|youtube|chatgpt|openai|claude|cursor',
    createdAt: NOW,
  },
  {
    id: 'sys-shopping',
    name: 'Маркетплейсы и магазины (Ozon, WB, Яндекс Маркет, DNS)',
    categoryId: 'shopping',
    priority: 60,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'ozon(?!\\s*банк)|озон(?!\\s*банк)|wildberries|вайлдберриз|wb\\.ru|wb\\*wildberries|яндекс маркет|yandex.*market|megamarket|мегамаркет|aliexpress|алиэкспресс|avito|авито|dns|днс|м\\.видео|mvideo|эльдорадо|ситилинк|citilink|лемана|leroy|леруа|петрович|petrovich|vseinstrumenti|fix price|фикс прайс|детский мир|почта россии|5 post',
    createdAt: NOW,
  },
  {
    id: 'sys-clothes',
    name: 'Одежда, обувь и красота',
    categoryId: 'clothes',
    priority: 62,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'lamoda|ламода|спортмастер|sportmaster|lc waikiki|befree|zarina|lime|gloria jeans|остин|ostin|kari|кари|рандеву|rendez-vous|барбершоп|парикмахер|салон красоты|золотое яблоко|goldapple|лэтуаль|рив гош|подружка|ulybka radugi|улыбка радуги',
    createdAt: NOW,
  },
  {
    id: 'sys-entertainment',
    name: 'Кино, концерты, фитнес и игры',
    categoryId: 'entertainment',
    priority: 65,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'яндекс афиш|yandex.*afisha|aia\\*afisha|kassir|кинотеатр|каро|karo-|синема|steam|стим|funpay|kupikod|lesta games|ya\\*games|playstation|xbox|фитнес|sportlife|world class|ddx|spirit fitness|бильярд|боулинг|концерт|театр|музей',
    createdAt: NOW,
  },
  {
    id: 'sys-travel',
    name: 'Авиабилеты и отели',
    categoryId: 'travel',
    priority: 67,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'аэрофлот|aeroflot|победа|pobeda|smartavia|s7 |уральские авиалинии|utair|aviasales|авиасейлс|туту|tutu|островок|ostrovok|суточно\\.ру|яндекс путешеств|отель|hotel|гостиниц',
    createdAt: NOW,
  },
  {
    id: 'sys-education',
    name: 'Книги и образование',
    categoryId: 'education',
    priority: 68,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'читай-город|буквоед|bukvoed|литрес|litres|лабиринт|яндекс практикум|skillbox|geekbrains|нетология|stepik|coursera|обучение|курсы',
    createdAt: NOW,
  },
  {
    id: 'sys-housing',
    name: 'ЖКХ и коммунальные услуги',
    categoryId: 'housing',
    priority: 70,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'жкх|мосэнергосбыт|моэк|мособлеирц|еирц|епд|квартплат|водоканал|капремонт|тсж|электроэнерг|коммунальн|аренда квартир',
    createdAt: NOW,
  },
  {
    id: 'sys-credits',
    name: 'Кредиты, погашение долга и Яндекс Сплит',
    categoryId: 'credits',
    setTransactionType: 'expense',
    priority: 72,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'погашение процентов|погашение основного долга|погашение кредита|плат[её]ж по кредиту|за пользование кредитом|кредитн.*договор|яндекс сплит|yandex.*split|оплата сплит|погашение сплит',
    createdAt: NOW,
  },
  {
    id: 'sys-taxes-credit',
    name: 'Комиссии, налоги и штрафы',
    categoryId: 'taxes_credit',
    priority: 74,
    enabled: true,
    field: 'any',
    matchType: 'regex',
    pattern:
      'комиссия|обслуживание карты|плата за уведомл|фнс|nalog\\.ru|налог|гибдд|штраф|госуслуги|фссп',
    createdAt: NOW,
  },
];

function getStoredSeedVersion(): number {
  try {
    const raw = window.localStorage.getItem(SEED_VERSION_STORAGE_KEY);
    return raw ? Number.parseInt(raw, 10) || 0 : 0;
  } catch {
    return 0;
  }
}

function setStoredSeedVersion(version: number): void {
  try {
    window.localStorage.setItem(SEED_VERSION_STORAGE_KEY, String(version));
  } catch {
    // ignore storage errors in restricted contexts
  }
}

/**
 * Seeds built-in categories & rules on first run, and safely upgrades built-in
 * system categories & sys-* rules when SEED_VERSION increases (preserving user rules
 * and custom categories). Returns true if rules were upgraded and should be re-applied.
 */
export async function ensureSeedData(): Promise<boolean> {
  const existingCategories = await db.categories.toArray();
  const storedVersion = getStoredSeedVersion();

  if (existingCategories.length === 0) {
    await db.transaction('rw', db.categories, db.rules, async () => {
      await db.categories.bulkPut(DEFAULT_CATEGORIES);
      const existingRuleCount = await db.rules.count();
      if (existingRuleCount === 0) {
        await db.rules.bulkPut(DEFAULT_RULES);
      }
    });
    setStoredSeedVersion(SEED_VERSION);
    return false;
  }

  let rulesUpgraded = false;

  if (storedVersion < SEED_VERSION) {
    await db.transaction('rw', db.categories, db.rules, async () => {
      // Update/add built-in system categories without touching user custom categories
      await db.categories.bulkPut(DEFAULT_CATEGORIES);
      // Update/add built-in sys-* rules without touching user-created rules
      await db.rules.bulkPut(DEFAULT_RULES);
    });
    setStoredSeedVersion(SEED_VERSION);
    rulesUpgraded = true;
  } else {
    // Fallback check: ensure any missing system categories are present
    const existingIds = new Set(existingCategories.map((c) => c.id));
    const missingSystemCategories = DEFAULT_CATEGORIES.filter(
      (c) => c.isSystem && !existingIds.has(c.id)
    );
    if (missingSystemCategories.length > 0) {
      await db.categories.bulkPut(missingSystemCategories);
    }
  }

  return rulesUpgraded;
}
