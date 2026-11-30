// Биржа: рыночные и отложенные ордера, учёт позиций, боты.
import { bidAsk, coinDef, COIN_IDS, type CoinId } from './market';
import { fees } from './economy';
import type { Bot, BotType, GameState, Order, Trade } from './state';

export type Result = { ok: true; msg: string } | { ok: false; msg: string };

/** Проскальзывание: крупная заявка «съедает» стакан и исполняется по худшей цене. */
export const slippage = (coin: CoinId, usd: number) => Math.min(0.05, usd / coinDef(coin).liquidity / 2);

function logTrade(s: GameState, t: Omit<Trade, 'id' | 'tick'>) {
  s.trades.unshift({ ...t, id: s.nextId++, tick: s.market.tick });
  if (s.trades.length > 40) s.trades.length = 40;
  s.stats.trades++;
  if (t.side === 'buy') {
    s.stats.buys++;
    s.stats.boughtUsd += t.qty * t.price + t.fee;
  } else {
    s.stats.sells++;
    if (t.pnl !== undefined) {
      s.stats.realized += t.pnl;
      if (t.pnl > 0) s.stats.profitable++;
      s.stats.bestTrade = Math.max(s.stats.bestTrade, t.pnl);
    }
  }
  updateHeld(s);
}

export function updateHeld(s: GameState) {
  const n = COIN_IDS.filter((id) => s.holdings[id].qty * s.market.coins[id].price > 1).length;
  s.stats.maxHeld = Math.max(s.stats.maxHeld, n);
}

/** Исполнение покупки на сумму usd (включая комиссию). */
function execBuy(s: GameState, coin: CoinId, usd: number, price: number, feeRate: number, how: string) {
  const fee = usd * feeRate;
  const qty = (usd - fee) / price;
  const h = s.holdings[coin];
  h.qty += qty;
  h.cost += usd;
  logTrade(s, { coin, side: 'buy', qty, price, fee, how });
  return qty;
}

/** Исполнение продажи qty монет с известной себестоимостью cost. */
function execSell(s: GameState, coin: CoinId, qty: number, cost: number, price: number, feeRate: number, how: string) {
  const gross = qty * price;
  const fee = gross * feeRate;
  const net = gross - fee;
  s.cash += net;
  logTrade(s, { coin, side: 'sell', qty, price, fee, pnl: net - cost, how });
  return net;
}

export function marketBuy(s: GameState, coin: CoinId, usd: number): Result {
  usd = Math.min(usd, s.cash);
  if (usd < 1) return { ok: false, msg: 'Минимальная сделка — $1' };
  const { ask } = bidAsk(s.market, coin);
  const price = ask * (1 + slippage(coin, usd));
  s.cash -= usd;
  const qty = execBuy(s, coin, usd, price, fees(s).taker, 'рыночный');
  return { ok: true, msg: `Куплено ${fmtQty(qty)} ${coin}` };
}

export function marketSell(s: GameState, coin: CoinId, qty: number): Result {
  const h = s.holdings[coin];
  qty = Math.min(qty, h.qty);
  const { bid } = bidAsk(s.market, coin);
  if (qty * bid < 0.5) return { ok: false, msg: 'Слишком маленькая сумма' };
  const cost = h.qty > 0 ? (h.cost * qty) / h.qty : 0;
  h.cost -= cost;
  h.qty -= qty;
  if (h.qty < 1e-12) { h.qty = 0; h.cost = 0; }
  const price = bid * (1 - slippage(coin, qty * bid));
  const net = execSell(s, coin, qty, cost, price, fees(s).taker, 'рыночный');
  return { ok: true, msg: `Продано на ${fmtUsd(net)}` };
}

export function placeOrder(s: GameState, coin: CoinId, side: 'buy' | 'sell', kind: 'limit' | 'stop', price: number, amount: number): Result {
  if (!(price > 0)) return { ok: false, msg: 'Укажи цену' };
  const { bid, ask } = bidAsk(s.market, coin);
  const base: Omit<Order, 'qty' | 'reserved' | 'cost'> = { id: s.nextId++, coin, side, kind, price, tick: s.market.tick };
  if (side === 'buy') {
    if (kind !== 'limit') return { ok: false, msg: 'Стоп бывает только на продажу' };
    if (price >= ask) return { ok: false, msg: 'Лимит на покупку ставят ниже текущей цены. Для покупки сразу используй рыночный ордер' };
    const usd = Math.min(amount, s.cash);
    if (usd < 1) return { ok: false, msg: 'Не хватает денег' };
    s.cash -= usd;
    s.orders.push({ ...base, qty: (usd * (1 - fees(s).maker)) / price, reserved: usd, cost: 0 });
    return { ok: true, msg: `Лимитная заявка на покупку по ${fmtPrice(price)}` };
  }
  const h = s.holdings[coin];
  const qty = Math.min(amount, h.qty);
  if (qty * bid < 0.5) return { ok: false, msg: `Нет ${coin} для продажи` };
  if (kind === 'limit' && price <= bid) return { ok: false, msg: 'Тейк-профит ставят выше текущей цены' };
  if (kind === 'stop' && price >= bid) return { ok: false, msg: 'Стоп-лосс ставят ниже текущей цены' };
  const cost = (h.cost * qty) / h.qty;
  h.qty -= qty;
  h.cost -= cost;
  if (h.qty < 1e-12) { h.qty = 0; h.cost = 0; }
  s.orders.push({ ...base, qty, reserved: qty, cost });
  if (kind === 'stop') s.stats.stopPlaced++;
  return { ok: true, msg: kind === 'stop' ? `Стоп-лосс на ${fmtPrice(price)}` : `Тейк-профит на ${fmtPrice(price)}` };
}

export function cancelOrder(s: GameState, id: number) {
  const i = s.orders.findIndex((o) => o.id === id);
  if (i < 0) return;
  const o = s.orders[i];
  if (o.side === 'buy') s.cash += o.reserved;
  else {
    s.holdings[o.coin].qty += o.reserved;
    s.holdings[o.coin].cost += o.cost;
  }
  s.orders.splice(i, 1);
}

/** Проверка отложенных ордеров. Возвращает исполненные. */
export function processOrders(s: GameState): Order[] {
  const filled: Order[] = [];
  const f = fees(s);
  s.orders = s.orders.filter((o) => {
    const { bid, ask } = bidAsk(s.market, o.coin);
    if (o.side === 'buy' && ask <= o.price) {
      execBuy(s, o.coin, o.reserved, o.price, f.maker, 'лимитный');
      s.stats.limitBuyFilled++;
    } else if (o.side === 'sell' && o.kind === 'limit' && bid >= o.price) {
      execSell(s, o.coin, o.qty, o.cost, o.price, f.maker, 'тейк-профит');
      s.stats.limitSellFilled++;
    } else if (o.side === 'sell' && o.kind === 'stop' && bid <= o.price) {
      // стоп превращается в рыночный ордер: исполняется по текущей цене, а не по цене стопа
      execSell(s, o.coin, o.qty, o.cost, bid * (1 - slippage(o.coin, o.qty * bid)), f.taker, 'стоп-лосс');
      s.stats.stopFilled++;
    } else return true;
    filled.push(o);
    return false;
  });
  return filled;
}

// ---------- Боты ----------
export const BOT_DEFS: Record<BotType, { name: string; price: number; short: string; desc: string; likes: string }> = {
  dca: {
    name: 'DCA-бот', price: 300, likes: 'любой рынок на длинной дистанции',
    short: 'Покупает понемногу через равные промежутки',
    desc: 'Делит капитал на 24 части и покупает одну часть каждые 30 минут рынка. Не угадывает дно, зато сглаживает цену входа.',
  },
  grid: {
    name: 'Сеточный бот', price: 1500, likes: 'боковик',
    short: 'Покупает дешевле и продаёт дороже в коридоре',
    desc: 'Строит сетку из 10 уровней в коридоре ±5% от текущей цены (шаг 1%). На каждом шаге вниз покупает, на каждом шаге вверх продаёт. Если цена выходит из коридора, бот ждёт.',
  },
  trend: {
    name: 'Трендовый бот', price: 5000, likes: 'сильный рост',
    short: 'Следует за трендом по скользящим средним',
    desc: 'Покупает на весь капитал, когда быстрая средняя поднимается выше медленной, и продаёт всё, когда опускается ниже. В боковике теряет на ложных сигналах.',
  },
};

const botFee = (s: GameState) => fees(s).taker * (s.skills.botopt ? 0.5 : 1);

export function botValue(s: GameState, b: Bot) {
  return b.cash + b.qty * bidAsk(s.market, b.coin).bid;
}

export function createBot(s: GameState, type: BotType, coin: CoinId, capital: number): Result {
  const def = BOT_DEFS[type];
  if (s.cash < def.price + capital) return { ok: false, msg: 'Не хватает денег на бота и капитал' };
  if (capital < 20) return { ok: false, msg: 'Дай боту хотя бы $20' };
  s.cash -= def.price + capital;
  const price = s.market.coins[coin].price;
  const b: Bot = { id: s.nextId++, type, coin, cash: capital, qty: 0, invested: capital, trades: 0, created: s.market.tick };
  if (type === 'dca') { b.slice = capital / 24; b.nextBuy = s.market.tick; }
  if (type === 'grid') {
    b.low = price * 0.95; b.high = price * 1.05; b.levels = 10;
    b.lastLevel = gridLevel(b, price);
    botBuy(s, b, capital / 2); // половина в монете, половина в деньгах
  }
  if (type === 'trend') b.inPos = false;
  s.bots.push(b);
  s.stats.botsLaunched[type]++;
  return { ok: true, msg: `${def.name} запущен` };
}

function gridLevel(b: Bot, price: number) {
  const step = (b.high! - b.low!) / b.levels!;
  return Math.max(0, Math.min(b.levels!, Math.round((price - b.low!) / step)));
}

function botBuy(s: GameState, b: Bot, usd: number) {
  usd = Math.min(usd, b.cash);
  if (usd < 0.01) return;
  const { ask } = bidAsk(s.market, b.coin);
  b.cash -= usd;
  b.qty += (usd * (1 - botFee(s))) / (ask * (1 + slippage(b.coin, usd)));
  b.trades++;
}
function botSell(s: GameState, b: Bot, qty: number) {
  qty = Math.min(qty, b.qty);
  if (qty <= 0) return;
  const { bid } = bidAsk(s.market, b.coin);
  b.qty -= qty;
  b.cash += qty * bid * (1 - slippage(b.coin, qty * bid)) * (1 - botFee(s));
  b.trades++;
}

export function stepBots(s: GameState) {
  const t = s.market.tick;
  for (const b of s.bots) {
    const c = s.market.coins[b.coin];
    if (b.type === 'dca') {
      if (t >= b.nextBuy! && b.cash > 0.01) {
        botBuy(s, b, b.slice!);
        b.nextBuy = t + 30;
      }
    } else if (b.type === 'grid') {
      // lastLevel — линия сетки, у которой была последняя сделка. Покупаем, когда цена опустилась
      // на целый шаг ниже, продаём — на целый шаг выше. Так каждая пара сделок приносит ~1 шаг прибыли.
      const step = (b.high! - b.low!) / b.levels!;
      const slice = b.invested / b.levels!;
      while (b.lastLevel! > 0 && c.price <= b.low! + (b.lastLevel! - 1) * step) { botBuy(s, b, slice); b.lastLevel!--; }
      while (b.lastLevel! < b.levels! && c.price >= b.low! + (b.lastLevel! + 1) * step) { botSell(s, b, slice / c.price); b.lastLevel!++; }
    } else if (b.type === 'trend') {
      if (!b.inPos && c.emaFast > c.emaSlow * 1.0008) { botBuy(s, b, b.cash); b.inPos = true; }
      else if (b.inPos && c.emaFast < c.emaSlow * 0.9992) { botSell(s, b, b.qty); b.inPos = false; }
    }
  }
}

export function stopBot(s: GameState, id: number): Result {
  const i = s.bots.findIndex((b) => b.id === id);
  if (i < 0) return { ok: false, msg: '' };
  const b = s.bots[i];
  botSell(s, b, b.qty);
  s.cash += b.cash;
  s.stats.botRealized += b.cash - b.invested;
  s.bots.splice(i, 1);
  return { ok: true, msg: `Бот остановлен, вернулось ${fmtUsd(b.cash)}` };
}

export function botProfitTotal(s: GameState) {
  return s.stats.botRealized + s.bots.reduce((sum, b) => sum + botValue(s, b) - b.invested, 0);
}

// ---------- Оценка капитала ----------
export function coinsValue(s: GameState) {
  let v = 0;
  for (const id of COIN_IDS) v += s.holdings[id].qty * bidAsk(s.market, id).bid;
  return v;
}
export function ordersValue(s: GameState) {
  return s.orders.reduce((sum, o) => sum + (o.side === 'buy' ? o.reserved : o.reserved * bidAsk(s.market, o.coin).bid), 0);
}
export function botsValue(s: GameState) {
  return s.bots.reduce((sum, b) => sum + botValue(s, b), 0);
}
export function netWorth(s: GameState) {
  return s.cash + coinsValue(s) + ordersValue(s) + botsValue(s);
}

// ---------- Форматирование ----------
const nf = (d: number) => new Intl.NumberFormat('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
export function fmtUsd(v: number, compact = true): string {
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (compact && a >= 1e9) return `${sign}$${nf(2).format(a / 1e9)} млрд`;
  if (compact && a >= 1e6) return `${sign}$${nf(2).format(a / 1e6)} млн`;
  if (compact && a >= 1e5) return `${sign}$${nf(0).format(a)}`;
  return `${sign}$${nf(a < 100 ? 2 : 0).format(a)}`;
}
export function fmtPrice(v: number): string {
  if (v >= 1000) return '$' + nf(0).format(v);
  if (v >= 10) return '$' + nf(2).format(v);
  if (v >= 1) return '$' + nf(3).format(v);
  return '$' + nf(5).format(v);
}
export function fmtQty(v: number): string {
  if (v === 0) return '0';
  if (v >= 1000) return nf(0).format(v);
  if (v >= 1) return nf(3).format(v);
  return nf(Math.min(8, Math.max(4, 2 - Math.floor(Math.log10(v)) + 2))).format(v);
}
export function fmtPct(v: number, digits = 2): string {
  const s = nf(digits).format(Math.abs(v * 100));
  return (v > 0 ? '+' : v < 0 ? '−' : '') + s + '%';
}
