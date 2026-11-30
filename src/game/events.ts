// Пампы мемкоинов, случайные события, задания смены, рейтинг и первые шаги.
import { rand } from './market';
import { has } from './economy';
import { netWorth } from './trading';
import type { GameState, Pump, Stats, Task } from './state';

// ---------- пампы ----------
const PUMP_NAMES = ['HAMSTA', 'MOONCAT', 'OWLPEPE', 'DOGEKING', 'BANANA', 'ROCKET', 'SHIBOBR', 'LAMBO', 'FROGGY', 'NYANBTC', 'TOTHEMOON', 'GIGAHAM'];

export function createPump(s: GameState): Pump {
  const m = s.market;
  const life = 70 + Math.floor(rand(m) * 50);
  const r = rand(m);
  const price = 0.0001 + rand(m) * 0.002;
  return {
    name: PUMP_NAMES[Math.floor(rand(m) * PUMP_NAMES.length)],
    start: m.tick,
    life,
    peakAt: Math.floor(life * (0.3 + rand(m) * 0.45)),
    peakMult: 2 + 10 * r * r,
    price,
    peakPrice: price,
    history: [price],
    qty: 0,
    spent: 0,
    got: 0,
  };
}

/** Один тик пампа: до пика экспоненциальный рост, после — обвал. */
export function stepPump(s: GameState) {
  const p = s.pump!;
  const m = s.market;
  const t = m.tick - p.start;
  const base = p.history[0];
  const noise = 1 + (rand(m) - 0.5) * 0.08;
  if (t <= p.peakAt) {
    p.price = base * p.peakMult ** (t / p.peakAt) * noise;
    p.peakPrice = Math.max(p.peakPrice, p.price);
  } else {
    p.price = p.peakPrice * Math.exp(-0.28 * (t - p.peakAt)) * noise + base * 0.05;
  }
  p.history.push(p.price);
}

/** Шкала хайпа: растёт к пику, начинает падать примерно за 6 тиков до него — подсказка для игрока. */
export function hype(s: GameState) {
  const p = s.pump!;
  const t = s.market.tick - p.start;
  const turn = p.peakAt - 6;
  if (t <= turn) return Math.min(100, 25 + (75 * t) / Math.max(1, turn));
  return Math.max(0, 100 - (t - turn) * 9);
}
export const hypeFalling = (s: GameState) => !!s.pump && s.market.tick - s.pump.start > s.pump.peakAt - 6;
export const pumpLeft = (s: GameState) => (s.pump ? s.pump.start + s.pump.life - s.market.tick : 0);
export const pumpCap = (s: GameState) => Math.max(20, netWorth(s) * 0.15);

// ---------- случайные события ----------
export interface CardOutcome { text: string; good: boolean }
export interface CardChoice { label: string; hint: string; run: (s: GameState) => CardOutcome }
export interface CardDef { title: string; text: string; choices: CardChoice[] }

const chance = (s: GameState, p: number) => rand(s.market) < p;
const worth = (s: GameState) => Math.max(50, netWorth(s));
const pay = (s: GameState, v: number) => { s.cash = Math.max(0, s.cash - v); };
const usd = (v: number) => '$' + Math.round(v).toLocaleString('ru-RU');

export const CARDS: CardDef[] = [
  {
    title: 'Стартап друга',
    text: 'Однокурсник запускает «Uber для хомяков» и ищет инвестора. Просит 10% твоего капитала.',
    choices: [
      { label: 'Вложиться', hint: 'риск: всё или ×3', run: (s) => {
        const v = Math.min(s.cash, worth(s) * 0.1); pay(s, v);
        if (chance(s, 0.4)) { s.cash += v * 3; return { text: `Стартап выстрелил! Ты получил ${usd(v * 3)}.`, good: true }; }
        return { text: `Стартап закрылся. Минус ${usd(v)}.`, good: false };
      } },
      { label: 'Отказаться', hint: 'спокойно', run: () => ({ text: 'Ты остался при своих. Иногда это лучшая сделка.', good: true }) },
    ],
  },
  {
    title: 'Старая флешка',
    text: 'В ящике стола нашлась флешка с кошельком 2013 года. Пароль ты, конечно, не помнишь.',
    choices: [
      { label: 'Подобрать пароль', hint: 'шанс на алмазы', run: (s) => {
        if (chance(s, 0.55)) { s.gems += 6; s.stats.gemsEarned += 6; return { text: 'Подошёл пароль «hamster123»! +6 алмазов.', good: true }; }
        return { text: 'Не вспомнил. Флешка отправилась обратно в ящик.', good: false };
      } },
      { label: 'Выбросить', hint: '', run: () => ({ text: 'Минимализм — это тоже стиль.', good: true }) },
    ],
  },
  {
    title: 'Блогер предлагает рекламу',
    text: 'Известный крипто-блогер готов рассказать о тебе за 3% капитала.',
    choices: [
      { label: 'Заплатить', hint: 'опыт и овертайм', run: (s) => {
        pay(s, worth(s) * 0.03); s.xp += 25; s.boosts.overtime = Math.max(s.boosts.overtime ?? 0, s.market.tick) + 180;
        return { text: 'Подписчики хлынули! +25 опыта и овертайм на 3 минуты.', good: true };
      } },
      { label: 'Отказать', hint: '', run: () => ({ text: 'Блогер обиделся, но ты не расстроился.', good: true }) },
    ],
  },
  {
    title: 'Крипто-конференция',
    text: 'Приглашают выступить на конференции в Дубае. Перелёт и отель — 5% капитала.',
    choices: [
      { label: 'Поехать', hint: 'опыт и алмазы', run: (s) => {
        pay(s, worth(s) * 0.05); s.xp += 40; s.gems += 3; s.stats.gemsEarned += 3;
        return { text: 'Отличные знакомства! +40 опыта и +3 алмаза.', good: true };
      } },
      { label: 'Остаться', hint: '', run: () => ({ text: 'Посмотришь запись выступлений онлайн.', good: true }) },
    ],
  },
  {
    title: 'Налоговая проверка',
    text: 'Инспектор сомневается в твоих расчётах. Можно доплатить 4% или поспорить.',
    choices: [
      { label: 'Доплатить', hint: '−4%', run: (s) => { pay(s, worth(s) * 0.04); return { text: 'Проверка закрыта. Спишь спокойно.', good: true }; } },
      { label: 'Спорить', hint: '50/50: штраф 10%', run: (s) => {
        if (chance(s, 0.5)) return { text: 'Ты доказал свою правоту! Ничего платить не нужно.', good: true };
        pay(s, worth(s) * 0.1); return { text: 'Спор проигран: штраф 10%.', good: false };
      } },
    ],
  },
  {
    title: 'Удвоение от «знаменитости»',
    text: 'В соцсетях раздача: «Отправь любую сумму — верну вдвое!» Аватарка очень похожа на настоящую.',
    choices: [
      { label: 'Отправить', hint: '', run: (s) => { pay(s, s.cash * 0.1); return { text: 'Конечно, это мошенники. Минус 10% денег.', good: false }; } },
      { label: 'Это скам', hint: 'алмазы', run: (s) => { s.gems += 3; s.stats.gemsEarned += 3; return { text: 'Правильно! +3 алмаза за бдительность.', good: true }; } },
    ],
  },
  {
    title: 'Кот на клавиатуре',
    text: 'Соседский кот прошёлся по клавиатуре и что-то нажал в торговом терминале.',
    choices: [
      { label: 'Посмотреть, что вышло', hint: 'сюрприз', run: (s) => {
        if (chance(s, 0.5)) { const v = worth(s) * 0.05; s.cash += v; return { text: `Кот поймал удачную сделку: +${usd(v)}. Котик заслужил вкусняшку.`, good: true }; }
        pay(s, worth(s) * 0.02); return { text: 'Кот купил на хаях. −2%.', good: false };
      } },
    ],
  },
  {
    title: 'Хомяк выспался',
    text: 'Сегодня ты проснулся бодрым и готовым к подвигам.',
    choices: [
      { label: 'За работу!', hint: 'эспрессо бесплатно', run: (s) => {
        s.boosts.coffee = Math.max(s.boosts.coffee ?? 0, s.market.tick) + 180;
        return { text: 'Тапы ×3 на 3 минуты!', good: true };
      } },
    ],
  },
  {
    title: 'Сосед-майнер',
    text: 'Сосед распродаёт фермы для майнинга. Предлагает выкупить оборудование за 5% капитала.',
    choices: [
      { label: 'Купить', hint: '+5 уровней фриланса', run: (s) => {
        pay(s, worth(s) * 0.05); s.items.freelance = (s.items.freelance ?? 0) + 5;
        return { text: 'Фермы подключены к фрилансу: +5 уровней.', good: true };
      } },
      { label: 'Не надо', hint: '', run: () => ({ text: 'В квартире и так жарко.', good: true }) },
    ],
  },
  {
    title: 'Инсайд из чата',
    text: 'Незнакомец в чате шепчет: «Скоро рынок сильно двинется. Я знаю куда».',
    choices: [
      { label: 'Послушать', hint: 'чуйка бесплатно', run: (s) => {
        s.boosts.insight = Math.max(s.boosts.insight ?? 0, s.market.tick) + 240;
        return { text: 'Ты включил чуйку на 4 минуты: видно настроение рынка.', good: true };
      } },
      { label: 'Игнорировать', hint: '', run: () => ({ text: 'Подозрительные незнакомцы — не твой источник.', good: true }) },
    ],
  },
];

// ---------- задания смены ----------
interface TaskDef { key: keyof Stats; text: string; ns: number[]; need?: string; money?: boolean }
export const TASK_DEFS: TaskDef[] = [
  { key: 'trades', text: 'Закрой {n} сделок', ns: [3, 6, 12] },
  { key: 'wins', text: 'Закрой {n} сделок в плюс', ns: [2, 4, 8] },
  { key: 'taps', text: 'Сделай {n} тапов', ns: [60, 150, 300] },
  { key: 'itemsBought', text: 'Купи {n} улучшений', ns: [3, 8, 15] },
  { key: 'shortsWon', text: 'Заработай на шорте {n} раз', ns: [1, 3, 5], need: 'short' },
  { key: 'levTrades', text: 'Закрой {n} сделок с плечом', ns: [2, 4, 8], need: 'x2' },
  { key: 'predWins', text: 'Угадай {n} свечей в «Прогнозе»', ns: [2, 4, 7], need: 'predict' },
  { key: 'pumpsWon', text: 'Заработай на пампе {n} раз', ns: [1, 2], need: 'pump' },
  { key: 'cardsPlayed', text: 'Реши {n} событий', ns: [1, 2, 3], need: 'cards' },
  { key: 'profit', text: 'Заработай {n} на сделках', ns: [0.02, 0.04, 0.08], money: true },
];
export const TASK_TICKS = 3600; // новая смена — раз в реальный час

export function taskText(t: Task) {
  const def = TASK_DEFS.find((d) => d.key === t.key)!;
  return def.text.replace('{n}', def.money ? usd(t.n) : String(t.n));
}
export const taskProgress = (s: GameState, t: Task) => Math.min(t.n, s.stats[t.key] - t.base);
export const taskMoney = (t: Task) => !!TASK_DEFS.find((d) => d.key === t.key)?.money;

export function rollTasks(s: GameState): Task[] {
  const pool = TASK_DEFS.filter((d) => !d.need || has(s, d.need));
  const picked: TaskDef[] = [];
  while (picked.length < 3 && pool.length) picked.push(pool.splice(Math.floor(rand(s.market) * pool.length), 1)[0]);
  return picked.map((d) => {
    const tier = Math.floor(rand(s.market) * d.ns.length);
    const n = d.money ? Math.max(20, Math.round(worth(s) * d.ns[tier])) : d.ns[tier];
    return { id: s.nextId++, key: d.key, n, base: s.stats[d.key], gems: 2 + tier * 2, xp: 10 + tier * 10, claimed: false };
  });
}

// ---------- рейтинг ----------
const NPC_NAMES = ['Кит Саныч', 'Медведь Фёдор', 'Бык Степан', 'Волк с Арбата', 'Лиса-скальпер', 'Барон Биткоин', 'Мадам Альткоин', 'Дядя HODL',
  'Мистер Шорт', 'Гусь Иннокентий', 'Пингвин Мартин', 'Акула Лена', 'Тигр Аркадий', 'Морж Игорь', 'Жираф Женя', 'Сова Совушка', 'Ястреб Глеб',
  'Ленивец Лёва', 'Краб Карл', 'Черепаха Тамара', 'Ёж Вадик', 'Пёс Барбос', 'Попугай Кеша', 'Слон Эдик', 'Жаба Рита', 'Утка Дональдовна',
  'Хорь Хорхе', 'Лось Лёша', 'Мангуст Миша', 'Носорог Нил', 'Кенгуру Кира', 'Верблюд Вова', 'Фламинго Фая', 'Лемур Лёня', 'Скунс Стас',
  'Коала Коля', 'Бобр Добр', 'Енотик Еня', 'Карась Кирилл', 'Дракон Капитала'];

export function npcList(s: GameState) {
  const growth = 1 + s.stats.playSec / 20000;
  return NPC_NAMES.map((name, i) => ({ i, name, worth: Math.round(400 * 1.62 ** i * growth) }));
}
export function rankOf(s: GameState) {
  const w = netWorth(s);
  const list = npcList(s);
  return { rank: 1 + list.filter((n) => n.worth > w).length, total: list.length + 1, list, w };
}

// ---------- первые шаги ----------
export interface TutStep { text: string; done: (s: GameState) => boolean; cash: number }
export const TUTORIAL: TutStep[] = [
  { text: 'Тапни по комнате 15 раз — это подработка', done: (s) => s.stats.taps >= 15, cash: 10 },
  { text: 'Купи ноутбук во вкладке «База»', done: (s) => (s.items.laptop ?? 0) > 0, cash: 10 },
  { text: 'Накопи $40 и открой лонг BTC во вкладке «Торговля»', done: (s) => s.stats.opened > 0, cash: 15 },
  { text: 'Закрой сделку — в плюс или в минус', done: (s) => s.stats.trades > 0, cash: 20 },
  { text: 'Забери награду за задание во вкладке «Цели»', done: (s) => s.stats.tasksDone > 0, cash: 30 },
];
