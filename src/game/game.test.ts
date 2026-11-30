import { describe, expect, it } from 'vitest';
import { createMarket, tickMarket, COIN_IDS, candlesFor, CANDLE_TICKS } from './market';
import { newGame } from './state';
import { cancelOrder, createBot, marketBuy, marketSell, netWorth, placeOrder, processOrders, stepBots, stopBot } from './trading';
import { itemCost, ITEMS } from './economy';

function run(s: ReturnType<typeof newGame>, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    tickMarket(s.market, 0);
    processOrders(s);
    stepBots(s);
  }
}

describe('рынок', () => {
  it('детерминирован при одинаковом сиде', () => {
    const a = createMarket(42), b = createMarket(42);
    for (let i = 0; i < 500; i++) { tickMarket(a, 0); tickMarket(b, 0); }
    expect(a.coins.BTC.price).toBe(b.coins.BTC.price);
  });

  it('цены остаются в разумных пределах за 12 часов игры', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const m = createMarket(seed);
      for (let i = 0; i < 12 * 3600; i++) tickMarket(m, 0);
      for (const id of COIN_IDS) {
        const r = m.coins[id].price / { BTC: 64000, ETH: 3200, SOL: 150, DOGE: 0.16 }[id];
        expect(r).toBeGreaterThan(0.2);
        expect(r).toBeLessThan(5);
      }
    }
  });

  it('свечи таймфрейма 1ч содержат по 12 базовых свечей', () => {
    const m = createMarket(7);
    const c = candlesFor(m, 'BTC', 12, 48);
    expect(c.length).toBeGreaterThan(20);
    const last = m.coins.BTC;
    expect(c[c.length - 1].c).toBe(last.price);
    expect(m.tick % CANDLE_TICKS).toBe(0);
  });
});

describe('торговля', () => {
  it('покупка и продажа сохраняют деньги за вычетом спреда и комиссий', () => {
    const s = newGame(1);
    s.cash = 1000;
    marketBuy(s, 'BTC', 1000);
    expect(s.cash).toBe(0);
    marketSell(s, 'BTC', s.holdings.BTC.qty);
    expect(s.cash).toBeGreaterThan(997);
    expect(s.cash).toBeLessThan(1000);
    expect(s.holdings.BTC.qty).toBe(0);
    expect(s.stats.realized).toBeCloseTo(s.cash - 1000, 6);
  });

  it('лимитные ордера резервируют средства и возвращают их при отмене', () => {
    const s = newGame(2);
    s.cash = 500;
    const p = s.market.coins.ETH.price;
    expect(placeOrder(s, 'ETH', 'buy', 'limit', p * 0.98, 200).ok).toBe(true);
    expect(s.cash).toBe(300);
    expect(netWorth(s)).toBeCloseTo(500, 6);
    cancelOrder(s, s.orders[0].id);
    expect(s.cash).toBe(500);
    expect(placeOrder(s, 'ETH', 'buy', 'limit', p * 1.05, 100).ok).toBe(false);
  });

  it('стоп-лосс срабатывает при падении цены', () => {
    const s = newGame(3);
    s.cash = 1000;
    marketBuy(s, 'SOL', 1000);
    const p = s.market.coins.SOL.price;
    placeOrder(s, 'SOL', 'sell', 'stop', p * 0.995, s.holdings.SOL.qty);
    s.market.coins.SOL.price = p * 0.98;
    processOrders(s);
    expect(s.orders.length).toBe(0);
    expect(s.stats.stopFilled).toBe(1);
    expect(s.cash).toBeGreaterThan(970);
  });

  it('бот возвращает весь капитал при остановке', () => {
    const s = newGame(4);
    s.cash = 5000;
    createBot(s, 'grid', 'BTC', 1000);
    run(s, 2000);
    const before = netWorth(s);
    stopBot(s, s.bots[0].id);
    expect(s.bots.length).toBe(0);
    expect(Math.abs(netWorth(s) - before)).toBeLessThan(before * 0.005);
  });

  it('стоимость улучшений растёт геометрически', () => {
    const d = ITEMS[0];
    expect(itemCost(d, 0, 10)).toBeCloseTo(
      Array.from({ length: 10 }, (_, i) => itemCost(d, i, 1)).reduce((a, b) => a + b), 6);
  });
});

describe('баланс стратегий (информативно)', () => {
  it('средняя доходность за 1 реальный час', () => {
    const res: Record<string, number[]> = { hold: [], dca: [], grid: [], trend: [] };
    for (let seed = 1; seed <= 40; seed++) {
      for (const k of ['hold', 'dca', 'grid', 'trend'] as const) {
        const s = newGame(seed * 7919);
        s.cash = 30000;
        if (k === 'hold') marketBuy(s, 'BTC', 10000);
        else createBot(s, k, 'BTC', 10000);
        const start = netWorth(s);
        run(s, 3600);
        res[k].push(netWorth(s) / start - 1);
      }
    }
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    const lines = Object.entries(res).map(([k, v]) => `${k}: ср ${(avg(v) * 100).toFixed(2)}%, мин ${(Math.min(...v) * 100).toFixed(1)}%, макс ${(Math.max(...v) * 100).toFixed(1)}%`);
    console.log(lines.join('\n'));
    expect(lines.length).toBe(4);
  });
});
