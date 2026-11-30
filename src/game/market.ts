// Симулятор рынка. 1 тик = 1 секунда реального времени = 1 минута рыночного.
// Модель: логнормальное блуждание + режимы рынка + новости + корреляция альткоинов с BTC.

export type CoinId = 'BTC' | 'ETH' | 'SOL' | 'DOGE';
export type Regime = 'bull' | 'bear' | 'flat' | 'storm';

export interface CoinDef {
  id: CoinId;
  name: string;
  about: string;
  start: number;
  vol: number; // множитель волатильности относительно BTC
  beta: number; // связь с движением BTC (0..1)
  spread: number; // доля цены
  liquidity: number; // $ «глубины» стакана: чем меньше, тем больше проскальзывание
  decimals: number;
}

export const COINS: CoinDef[] = [
  { id: 'BTC', name: 'Bitcoin', about: 'Первая и самая крупная криптовалюта', start: 64000, vol: 1, beta: 1, spread: 0.0002, liquidity: 6e6, decimals: 0 },
  { id: 'ETH', name: 'Ethereum', about: 'Платформа для смарт-контрактов', start: 3200, vol: 1.3, beta: 0.85, spread: 0.0003, liquidity: 3e6, decimals: 1 },
  { id: 'SOL', name: 'Solana', about: 'Быстрая сеть, популярна у разработчиков', start: 150, vol: 1.8, beta: 0.75, spread: 0.0005, liquidity: 1.2e6, decimals: 2 },
  { id: 'DOGE', name: 'Dogecoin', about: 'Мем-монета с собакой на логотипе', start: 0.16, vol: 2.6, beta: 0.65, spread: 0.001, liquidity: 3e5, decimals: 5 },
];
export const COIN_IDS: CoinId[] = COINS.map((c) => c.id);
export const coinDef = (id: CoinId) => COINS.find((c) => c.id === id)!;

export const REGIMES: Record<Regime, { mu: number; sig: number; revert: number; label: string; hint: string }> = {
  bull: { mu: 0.0002, sig: 1.1, revert: 0, label: 'Бычий рынок', hint: 'Цены растут. Хорошо для трендового бота и удержания.' },
  bear: { mu: -0.0002, sig: 1.2, revert: 0, label: 'Медвежий рынок', hint: 'Цены падают. Держи стейблкоины и стоп-лоссы.' },
  flat: { mu: 0, sig: 0.8, revert: 0.03, label: 'Боковик', hint: 'Цена ходит в коридоре. Раздолье для сеточного бота.' },
  storm: { mu: 0, sig: 2.4, revert: 0.005, label: 'Шторм', hint: 'Резкие скачки без направления. Осторожно с крупными сделками.' },
};

export const BASE_SIGMA = 0.0012; // волатильность BTC за тик
export const CANDLE_TICKS = 5; // базовая свеча = 5 минут рынка
export const MAX_CANDLES = 720; // 60 рыночных часов истории

export interface Candle { o: number; h: number; l: number; c: number; v: number }

export interface CoinMarket {
  price: number;
  fair: number; // медленно растущая «справедливая» цена, к которой рынок очень слабо тянется
  anchor: number; // центр коридора в боковике
  emaFast: number;
  emaSlow: number;
  candles: Candle[];
  cur: Candle;
}

export interface MarketEvent { coin: CoinId | 'ALL'; drift: number; left: number }

export interface NewsItem {
  id: number;
  tick: number; // когда новость стала видна
  title: string;
  coin: CoinId | 'ALL';
  good: boolean;
}

export interface MarketState {
  rng: number;
  tick: number;
  regime: Regime;
  regimeLeft: number;
  coins: Record<CoinId, CoinMarket>;
  events: MarketEvent[];
  nextNewsIn: number;
  pendingNews: (NewsItem & { showAt: number })[];
}

// ---------- RNG (mulberry32, состояние хранится в сохранении) ----------
export function rand(m: { rng: number }): number {
  let t = (m.rng = (m.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function gauss(m: { rng: number }): number {
  const u = Math.max(rand(m), 1e-12);
  const v = rand(m);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const randInt = (m: { rng: number }, a: number, b: number) => a + Math.floor(rand(m) * (b - a + 1));
const pick = <T,>(m: { rng: number }, arr: T[]) => arr[Math.floor(rand(m) * arr.length)];

function pickRegime(m: MarketState): Regime {
  const r = rand(m);
  // Чаще растёт, чем падает: долгосрочно крипторынок рос, но с глубокими просадками.
  const next: Regime = r < 0.3 ? 'bull' : r < 0.6 ? 'flat' : r < 0.82 ? 'bear' : 'storm';
  return next === m.regime && rand(m) < 0.5 ? pickRegime(m) : next;
}

export function createMarket(seed: number): MarketState {
  const m = { rng: seed } as MarketState;
  m.tick = 0;
  m.regime = 'flat';
  m.regimeLeft = 90;
  m.events = [];
  m.nextNewsIn = 120;
  m.pendingNews = [];
  m.coins = {} as Record<CoinId, CoinMarket>;
  for (const c of COINS) {
    const cur = { o: c.start, h: c.start, l: c.start, c: c.start, v: 0 };
    m.coins[c.id] = { price: c.start, fair: c.start, anchor: c.start, emaFast: c.start, emaSlow: c.start, candles: [], cur };
  }
  // Предыстория, чтобы график не был пустым при первом запуске.
  for (let i = 0; i < 300 * CANDLE_TICKS; i++) tickMarket(m, 0);
  return m;
}

const GOOD_NEWS = [
  'Крупный фонд объявил о покупке {c}',
  'Биржи сообщили о рекордном спросе на {c}',
  'Обновление сети {c} прошло без сбоев',
  'Регулятор одобрил биржевой фонд на {c}',
  'Знаменитость написала про {c} в соцсетях',
  'Платёжный сервис начал принимать {c}',
];
const BAD_NEWS = [
  'Взлом небольшой биржи: украдены {c}',
  'Крупный держатель перевёл {c} на биржу, возможна продажа',
  'Сбой в сети {c}: транзакции задерживаются',
  'Регулятор пригрозил ограничениями для {c}',
  'Аналитики предупреждают о «пузыре» в {c}',
];
const MARKET_GOOD = ['Центробанк снизил ставку: инвесторы ищут риск', 'Крупный банк запустил криптосервис для клиентов'];
const MARKET_BAD = ['Слухи о запрете криптовалют в одной из стран', 'Фондовый рынок падает: инвесторы бегут из риска'];

/** Один тик рынка. newsDelay — через сколько тиков новость станет видна игроку. */
export function tickMarket(m: MarketState, newsDelay: number): NewsItem[] {
  m.tick++;
  if (--m.regimeLeft <= 0) {
    m.regime = pickRegime(m);
    m.regimeLeft = randInt(m, 60, 240);
    for (const id of COIN_IDS) m.coins[id].anchor = m.coins[id].price;
  }
  const reg = REGIMES[m.regime];

  // Новости
  const shown: NewsItem[] = [];
  if (--m.nextNewsIn <= 0) {
    m.nextNewsIn = randInt(m, 150, 420);
    const good = rand(m) < 0.55;
    const all = rand(m) < 0.25;
    const coin: CoinId | 'ALL' = all ? 'ALL' : pick(m, COIN_IDS);
    const title = all ? pick(m, good ? MARKET_GOOD : MARKET_BAD) : pick(m, good ? GOOD_NEWS : BAD_NEWS).replace('{c}', coin);
    const strength = 0.0009 + rand(m) * 0.0012;
    m.events.push({ coin, drift: good ? strength : -strength, left: randInt(m, 12, 25) });
    m.pendingNews.push({ id: m.tick, tick: m.tick, title, coin, good, showAt: m.tick + newsDelay });
  }
  for (let i = m.pendingNews.length - 1; i >= 0; i--) {
    const n = m.pendingNews[i];
    if (m.tick >= n.showAt) {
      shown.push({ id: n.id, tick: m.tick, title: n.title, coin: n.coin, good: n.good });
      m.pendingNews.splice(i, 1);
    }
  }

  const market = gauss(m);
  for (const def of COINS) {
    const c = m.coins[def.id];
    const z = def.beta * market + Math.sqrt(1 - def.beta * def.beta) * gauss(m);
    let drift = reg.mu * def.vol * def.beta;
    for (const e of m.events) if (e.coin === 'ALL' || e.coin === def.id) drift += e.drift * def.vol;
    const lp = Math.log(c.price);
    drift += reg.revert * (Math.log(c.anchor) - lp);
    drift += 0.0004 * (Math.log(c.fair) - lp); // очень слабое притяжение к долгосрочному тренду
    const ret = drift + BASE_SIGMA * def.vol * reg.sig * z;
    c.price = c.price * Math.exp(ret);
    c.fair *= 1.0000025; // ~+1% за реальный час
    c.emaFast += (2 / 21) * (c.price - c.emaFast);
    c.emaSlow += (2 / 61) * (c.price - c.emaSlow);
    const cur = c.cur;
    cur.h = Math.max(cur.h, c.price);
    cur.l = Math.min(cur.l, c.price);
    cur.c = c.price;
    cur.v += Math.abs(ret) * 2000 + 0.2 + rand(m) * 0.3;
    if (m.tick % CANDLE_TICKS === 0) {
      c.candles.push(cur);
      if (c.candles.length > MAX_CANDLES) c.candles.splice(0, c.candles.length - MAX_CANDLES);
      c.cur = { o: c.price, h: c.price, l: c.price, c: c.price, v: 0 };
    }
  }
  for (const e of m.events) e.left--;
  m.events = m.events.filter((e) => e.left > 0);
  return shown;
}

export function bidAsk(m: MarketState, id: CoinId) {
  const p = m.coins[id].price;
  const s = coinDef(id).spread / 2;
  return { bid: p * (1 - s), ask: p * (1 + s) };
}

/** Изменение цены за последние 24 рыночных часа (288 пятиминутных свечей). */
export function change24(m: MarketState, id: CoinId): number {
  const c = m.coins[id];
  const idx = Math.max(0, c.candles.length - 288);
  const ref = c.candles[idx]?.o ?? c.price;
  return c.price / ref - 1;
}

/** Свечи выбранного таймфрейма (в базовых свечах) + текущая незакрытая. */
export function candlesFor(m: MarketState, id: CoinId, tfCandles: number, count: number): Candle[] {
  const c = m.coins[id];
  const all = [...c.candles, c.cur];
  // Абсолютный номер последней (текущей) свечи — чтобы группы были привязаны к «часам», а не сдвигались.
  const lastIdx = Math.floor(m.tick / CANDLE_TICKS);
  const firstIdx = lastIdx - all.length + 1;
  const out: Candle[] = [];
  let groupKey = Number.NaN;
  for (let i = 0; i < all.length; i++) {
    const k = Math.floor((firstIdx + i) / tfCandles);
    const x = all[i];
    if (k !== groupKey) {
      out.push({ ...x });
      groupKey = k;
    } else {
      const g = out[out.length - 1];
      g.h = Math.max(g.h, x.h);
      g.l = Math.min(g.l, x.l);
      g.c = x.c;
      g.v += x.v;
    }
  }
  return out.slice(-count);
}
