import { createMarket, type CoinId, type MarketState, type NewsItem } from './market';

export type Side = 'long' | 'short';

export interface Position {
  id: number;
  coin: CoinId;
  side: Side;
  margin: number; // свои деньги в сделке
  lev: number; // плечо
  entry: number;
  tick: number;
}

export interface ClosedTrade {
  id: number;
  coin: CoinId;
  side: Side;
  lev: number;
  pnl: number;
  pct: number; // от маржи
  how: 'закрыта' | 'ликвидация' | 'страховка';
  tick: number;
}

export type StyleId = 'careful' | 'scalper' | 'hype' | 'bear';

export interface Hire {
  id: number;
  name: string;
  animal: number;
  style: StyleId;
  stars: number;
  level: number;
  capital: number;
  deposit: number; // сколько всего вложено игроком (минус выведенное)
  history: number[]; // капитал раз в 15 тиков — для мини-графика
}

export interface Candidate { name: string; animal: number; style: StyleId; stars: number }

export interface Pump {
  name: string;
  start: number; // тик начала
  life: number;
  peakAt: number;
  peakMult: number;
  price: number;
  peakPrice: number;
  history: number[];
  qty: number;
  spent: number;
  got: number;
}

export interface Prediction { coin: CoinId; dir: 1 | -1; stake: number; startPrice: number; endTick: number }

export interface Task { id: number; key: keyof Stats; n: number; base: number; gems: number; xp: number; claimed: boolean }

export type BoostId = 'coffee' | 'overtime' | 'team' | 'insight' | 'shield';

export interface Stats {
  taps: number;
  tapEarned: number;
  itemsBought: number;
  opened: number;
  trades: number;
  wins: number;
  shortsWon: number;
  levTrades: number;
  liqs: number;
  profit: number; // сумма прибыльных сделок
  bestTrade: number;
  predPlayed: number;
  predWins: number;
  predBestStreak: number;
  pumpsJoined: number;
  pumpsWon: number;
  pumpProfit: number;
  cardsPlayed: number;
  hiresTotal: number;
  teamProfit: number;
  tasksDone: number;
  gemsEarned: number;
  maxWorth: number;
  playSec: number;
}

export interface GameState {
  v: 2;
  lastTickAt: number;
  cash: number;
  gems: number;
  xp: number;
  level: number;
  items: Record<string, number>;
  baseLevel: number;
  positions: Position[];
  closed: ClosedTrade[];
  market: MarketState;
  news: NewsItem[];
  hires: Hire[];
  candidates: Candidate[];
  candidatesAt: number;
  pump: Pump | null;
  nextPumpIn: number;
  pred: Prediction | null;
  predStreak: number;
  card: number | null;
  nextCardIn: number;
  tasks: Task[];
  tasksAt: number;
  boosts: Partial<Record<BoostId, number>>; // тик окончания
  shields: number;
  npcBeaten: Record<number, boolean>;
  tutorial: number;
  levelSeen: number;
  stats: Stats;
  coin: CoinId;
  tf: number;
  sound: boolean;
  nextId: number;
}

export function newStats(): Stats {
  return {
    taps: 0, tapEarned: 0, itemsBought: 0, opened: 0, trades: 0, wins: 0, shortsWon: 0, levTrades: 0, liqs: 0,
    profit: 0, bestTrade: 0, predPlayed: 0, predWins: 0, predBestStreak: 0, pumpsJoined: 0, pumpsWon: 0, pumpProfit: 0,
    cardsPlayed: 0, hiresTotal: 0, teamProfit: 0, tasksDone: 0, gemsEarned: 0, maxWorth: 0, playSec: 0,
  };
}

export function newGame(now = Date.now()): GameState {
  return {
    v: 2,
    lastTickAt: now,
    cash: 0,
    gems: 0,
    xp: 0,
    level: 1,
    items: {},
    baseLevel: 0,
    positions: [],
    closed: [],
    market: createMarket((now % 2147483647) | 0),
    news: [],
    hires: [],
    candidates: [],
    candidatesAt: -1e9,
    pump: null,
    nextPumpIn: 120,
    pred: null,
    predStreak: 0,
    card: null,
    nextCardIn: 90,
    tasks: [],
    tasksAt: -1e9,
    boosts: {},
    shields: 0,
    npcBeaten: {},
    tutorial: 0,
    levelSeen: 1,
    stats: newStats(),
    coin: 'BTC',
    tf: 1,
    sound: true,
    nextId: 1,
  };
}
