/** Стандартный словарь MCC-кодов → ID категории */
export const MCC_CATEGORY_MAP: Record<string, string> = {
  // Продукты
  '5411': 'groceries',
  '5422': 'groceries',
  '5441': 'groceries',
  '5451': 'groceries',
  '5462': 'groceries',
  '5499': 'groceries',
  '5921': 'groceries',
  // Кафе и рестораны
  '5811': 'dining',
  '5812': 'dining',
  '5813': 'dining',
  '5814': 'dining',
  // Такси
  '4121': 'taxi',
  // Транспорт
  '4111': 'transport',
  '4112': 'transport',
  '4131': 'transport',
  '4784': 'transport',
  '7523': 'transport',
  // Авто и АЗС
  '5541': 'auto',
  '5542': 'auto',
  '5533': 'auto',
  '7538': 'auto',
  '7542': 'auto',
  // Здоровье и аптеки
  '5912': 'health',
  '8011': 'health',
  '8021': 'health',
  '8062': 'health',
  '8071': 'health',
  '8099': 'health',
  // Маркетплейсы и покупки
  '5262': 'shopping',
  '5311': 'shopping',
  '5331': 'shopping',
  '5399': 'shopping',
  '5732': 'shopping',
  '5964': 'shopping',
  '5999': 'shopping',
  // ЖКХ, дом и аренда
  '4900': 'housing',
  '5200': 'housing',
  '5211': 'housing',
  '5251': 'housing',
  '5712': 'housing',
  '5722': 'housing',
  '6513': 'housing',
  // Связь и интернет
  '4812': 'telecom',
  '4814': 'telecom',
  '4816': 'telecom',
  '4899': 'telecom',
  // Подписки и сервисы
  '5815': 'subscriptions',
  '5816': 'entertainment',
  '5817': 'subscriptions',
  '5818': 'subscriptions',
  // Одежда и красота
  '5611': 'clothes',
  '5621': 'clothes',
  '5651': 'clothes',
  '5661': 'clothes',
  '5691': 'clothes',
  '5977': 'clothes',
  '7230': 'clothes',
  '7298': 'clothes',
  // Развлечения и досуг
  '7832': 'entertainment',
  '7922': 'entertainment',
  '7929': 'entertainment',
  '7941': 'entertainment',
  '7991': 'entertainment',
  '7995': 'entertainment',
  '7997': 'entertainment',
  '7999': 'entertainment',
  // Хобби и увлечения
  '5941': 'hobbies',
  '5945': 'hobbies',
  '5946': 'hobbies',
  '5970': 'hobbies',
  '5971': 'hobbies',
  '5972': 'hobbies',
  '5733': 'hobbies',
  // Путешествия
  '3000': 'travel',
  '4511': 'travel',
  '4722': 'travel',
  '7011': 'travel',
  // Образование и книги
  '5942': 'education',
  '8211': 'education',
  '8220': 'education',
  '8299': 'education',
  // Комиссии и налоги
  '9311': 'taxes_credit',
  '9399': 'taxes_credit',
};

/** Подсказки по категории, указанной самим банком (например, в выписке Сбера) */
export const BANK_CATEGORY_HINTS: Array<{
  keywords: string[];
  categoryId: string;
  setTransactionType?: 'transfer' | 'income' | 'expense';
}> = [
  { keywords: ['такси'], categoryId: 'taxi' },
  { keywords: ['супермаркет', 'продукт', 'бакалея'], categoryId: 'groceries' },
  { keywords: ['ресторан', 'кафе', 'фастфуд', 'общепит', 'кофе'], categoryId: 'dining' },
  { keywords: ['транспорт', 'метро', 'каршеринг', 'жд билет'], categoryId: 'transport' },
  { keywords: ['топлив', 'азс', 'автоуслуг', 'автомобил'], categoryId: 'auto' },
  { keywords: ['маркетплейс', 'дом и ремонт', 'электроник', 'товары для дома', 'универмаг'], categoryId: 'shopping' },
  { keywords: ['жкх', 'коммунальн', 'квартплат', 'аренд', 'ремонт'], categoryId: 'housing' },
  { keywords: ['аптек', 'медицин', 'здоровь', 'клиник'], categoryId: 'health' },
  { keywords: ['связь', 'интернет', 'телеком', 'мобильн'], categoryId: 'telecom' },
  { keywords: ['подписк', 'цифровые товары'], categoryId: 'subscriptions' },
  { keywords: ['хобби', 'творчеств', 'рукодели'], categoryId: 'hobbies' },
  { keywords: ['развлеч', 'кино', 'театр', 'искусств', 'спорт', 'фитнес'], categoryId: 'entertainment' },
  { keywords: ['одежд', 'обув', 'красот', 'косметик'], categoryId: 'clothes' },
  { keywords: ['путешеств', 'авиабилет', 'отел', 'гостиниц'], categoryId: 'travel' },
  { keywords: ['образован', 'книг', 'канцтовар'], categoryId: 'education' },
  { keywords: ['комисси', 'налог', 'штраф', 'госуслуг'], categoryId: 'taxes_credit' },
  { keywords: ['кэшбэк', 'кешбэк', 'процент', 'бонус'], categoryId: 'cashback', setTransactionType: 'income' },
  { keywords: ['зарплат', 'аванс'], categoryId: 'salary', setTransactionType: 'income' },
  { keywords: ['перевод между счетами', 'между своими счетами', 'пополнение с карты'], categoryId: 'transfers', setTransactionType: 'transfer' },
];
