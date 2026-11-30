import { COIN_IDS, createMarket, type CoinId, type MarketState, type NewsItem } from './market';

export type Feature =
  | 'exchange' | 'charts' | 'skills' | 'news' | 'orders' | 'alts' | 'bots' | 'dca' | 'grid' | 'trend' | 'ma' | 'scams';

export interface Holding { qty: number; cost: number } // cost — сколько $ всего потрачено (с комиссией)

export type OrderKind = 'limit' | 'stop';
export interface Order {
  id: number;
  coin: CoinId;
  side: 'buy' | 'sell';
  kind: OrderKind;
  price: number;
  qty: number; // для покупки — сколько монет купить
  reserved: number; // $ (покупка) или монеты (продажа), заблокированные под ордер
  cost: number; // для продажи — себестоимость зарезервированных монет
  tick: number;
}

export interface Trade {
  id: number;
  tick: number;
  coin: CoinId;
  side: 'buy' | 'sell';
  qty: number;
  price: number;
  fee: number;
  pnl?: number;
  how: string; // «рыночный», «лимитный», «стоп-лосс», «тейк-профит»
}

export type BotType = 'dca' | 'grid' | 'trend';
export interface Bot {
  id: number;
  type: BotType;
  coin: CoinId;
  cash: number;
  qty: number;
  invested: number;
  trades: number;
  created: number;
  // DCA
  slice?: number;
  nextBuy?: number;
  // Сетка
  low?: number;
  high?: number;
  levels?: number;
  lastLevel?: number;
  // Тренд
  inPos?: boolean;
}

export interface Scam { kind: number; until: number }

export interface Stats {
  taps: number;
  tapEarned: number;
  trades: number;
  buys: number;
  sells: number;
  boughtUsd: number;
  profitable: number;
  realized: number;
  bestTrade: number;
  limitBuyFilled: number;
  limitSellFilled: number;
  stopPlaced: number;
  stopFilled: number;
  tf1h: number;
  maxHeld: number;
  botsLaunched: Record<BotType, number>;
  botRealized: number;
  scamsRejected: number;
  scamsAccepted: number;
  maxWorth: number;
  repProfit: number; // прибыль от сделок и ботов для репутации
  playSec: number;
}

export interface GameState {
  v: 1;
  lastTickAt: number;
  cash: number;
  knowledge: number;
  items: Record<string, number>;
  baseLevel: number;
  skills: Record<string, boolean>;
  holdings: Record<CoinId, Holding>;
  orders: Order[];
  trades: Trade[];
  bots: Bot[];
  market: MarketState;
  news: NewsItem[];
  features: Partial<Record<Feature, boolean>>;
  chapter: number; // индекс текущей главы
  lessonSeen: Record<number, boolean>;
  claimed: Record<string, boolean>;
  quiz: Record<string, number>; // id вопроса -> выбранный ответ
  stats: Stats;
  scam: Scam | null;
  nextScamIn: number;
  coin: CoinId;
  tf: number; // таймфрейм в базовых свечах (1 = 5м)
  sound: boolean;
  nextId: number;
}

export function newGame(now = Date.now()): GameState {
  const holdings = {} as Record<CoinId, Holding>;
  for (const id of COIN_IDS) holdings[id] = { qty: 0, cost: 0 };
  return {
    v: 1,
    lastTickAt: now,
    cash: 0,
    knowledge: 0,
    items: {},
    baseLevel: 0,
    skills: {},
    holdings,
    orders: [],
    trades: [],
    bots: [],
    market: createMarket((now % 2147483647) | 0),
    news: [],
    features: {},
    chapter: 0,
    lessonSeen: {},
    claimed: {},
    quiz: {},
    stats: {
      taps: 0, tapEarned: 0, trades: 0, buys: 0, sells: 0, boughtUsd: 0, profitable: 0, realized: 0, bestTrade: 0,
      limitBuyFilled: 0, limitSellFilled: 0, stopPlaced: 0, stopFilled: 0, tf1h: 0, maxHeld: 0,
      botsLaunched: { dca: 0, grid: 0, trend: 0 }, botRealized: 0, scamsRejected: 0, scamsAccepted: 0, maxWorth: 0, repProfit: 0, playSec: 0,
    },
    scam: null,
    nextScamIn: 240,
    coin: 'BTC',
    tf: 1,
    sound: true,
    nextId: 1,
  };
}
