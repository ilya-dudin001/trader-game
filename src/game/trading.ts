// Быстрые сделки: лонг и шорт с плечом.
import { bidAsk, type CoinId } from './market';
import { has, levAllowed, posSlots } from './economy';
import type { GameState, Position, Side } from './state';

export type Result = { ok: true; msg: string } | { ok: false; msg: string };
export const FEE = 0.0005; // комиссия от объёма сделки
const LIQ_AT = 0.9; // ликвидация при потере 90% маржи

export const dirOf = (side: Side) => (side === 'long' ? 1 : -1);

/** Цена, по которой позицию можно закрыть прямо сейчас. */
export function exitPrice(s: GameState, p: Position) {
  const { bid, ask } = bidAsk(s.market, p.coin);
  return p.side === 'long' ? bid : ask;
}

export function positionPnl(s: GameState, p: Position, price = exitPrice(s, p)) {
  const notional = p.margin * p.lev;
  const move = (price / p.entry - 1) * dirOf(p.side);
  return notional * move - notional * FEE;
}

export function liqPrice(p: Position) {
  return p.entry * (1 - dirOf(p.side) * (LIQ_AT / p.lev));
}

export function openPosition(s: GameState, coin: CoinId, side: Side, margin: number, lev: number): Result {
  if (!has(s, coin)) return { ok: false, msg: 'Монета ещё закрыта' };
  if (side === 'short' && !has(s, 'short')) return { ok: false, msg: 'Шорт откроется на 3 уровне' };
  if (!levAllowed(s, lev)) return { ok: false, msg: `Плечо ×${lev} пока недоступно` };
  if (s.positions.length >= posSlots(s)) return { ok: false, msg: 'Все слоты позиций заняты — закрой одну' };
  margin = Math.min(margin, s.cash);
  if (margin < 1) return { ok: false, msg: 'Нужно хотя бы $1' };
  const { bid, ask } = bidAsk(s.market, coin);
  const fee = margin * lev * FEE;
  if (margin <= fee * 2) return { ok: false, msg: 'Слишком маленькая сумма' };
  s.cash -= margin;
  s.positions.push({ id: s.nextId++, coin, side, margin: margin - fee, lev, entry: side === 'long' ? ask : bid, tick: s.market.tick });
  s.stats.opened++;
  return { ok: true, msg: `${side === 'long' ? 'Лонг' : 'Шорт'} ${coin}${lev > 1 ? ` ×${lev}` : ''} открыт` };
}

/** Закрывает позицию, возвращает прибыль. */
export function closePosition(s: GameState, id: number, how: 'закрыта' | 'ликвидация' | 'страховка' = 'закрыта'): number {
  const i = s.positions.findIndex((p) => p.id === id);
  if (i < 0) return 0;
  const p = s.positions[i];
  let pnl = positionPnl(s, p);
  if (how === 'ликвидация') pnl = -p.margin;
  if (how === 'страховка') pnl = 0;
  s.cash += p.margin + pnl;
  s.positions.splice(i, 1);
  s.closed.unshift({ id: p.id, coin: p.coin, side: p.side, lev: p.lev, pnl, pct: pnl / p.margin, how, tick: s.market.tick });
  if (s.closed.length > 20) s.closed.length = 20;
  const st = s.stats;
  st.trades++;
  if (p.lev > 1) st.levTrades++;
  if (pnl > 0) {
    st.wins++;
    st.profit += pnl;
    st.bestTrade = Math.max(st.bestTrade, pnl);
    if (p.side === 'short') st.shortsWon++;
  }
  if (how !== 'закрыта') st.liqs++;
  return pnl;
}

/** Ликвидации. Возвращает закрытые позиции. */
export function checkLiquidations(s: GameState) {
  const out: { p: Position; how: 'ликвидация' | 'страховка' }[] = [];
  for (const p of [...s.positions]) {
    if (positionPnl(s, p) <= -p.margin * LIQ_AT) {
      const how = s.shields > 0 ? 'страховка' : 'ликвидация';
      if (how === 'страховка') s.shields--;
      closePosition(s, p.id, how);
      out.push({ p, how });
    }
  }
  return out;
}

export function positionsValue(s: GameState) {
  return s.positions.reduce((sum, p) => sum + Math.max(0, p.margin + positionPnl(s, p)), 0);
}
export function teamValue(s: GameState) {
  return s.hires.reduce((sum, h) => sum + h.capital, 0);
}
export function pumpValue(s: GameState) {
  return s.pump ? s.pump.qty * s.pump.price : 0;
}
export function netWorth(s: GameState) {
  return s.cash + positionsValue(s) + teamValue(s) + pumpValue(s);
}

// ---------- форматирование ----------
const nf = (d: number) => new Intl.NumberFormat('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
export function fmtUsd(v: number, compact = true): string {
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (compact && a >= 1e12) return `${sign}$${nf(2).format(a / 1e12)} трлн`;
  if (compact && a >= 1e9) return `${sign}$${nf(2).format(a / 1e9)} млрд`;
  if (compact && a >= 1e6) return `${sign}$${nf(2).format(a / 1e6)} млн`;
  return `${sign}$${nf(a < 100 ? 2 : 0).format(a)}`;
}
export function fmtPrice(v: number): string {
  if (v >= 1000) return '$' + nf(0).format(v);
  if (v >= 10) return '$' + nf(2).format(v);
  if (v >= 1) return '$' + nf(3).format(v);
  if (v >= 0.01) return '$' + nf(5).format(v);
  return '$' + nf(7).format(v);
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
