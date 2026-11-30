import { describe, expect, it } from 'vitest';
import { createMarket, tickMarket, COIN_IDS, candlesFor, CANDLE_TICKS } from './market';
import { newGame, type GameState, type StyleId } from './state';
import { checkLiquidations, closePosition, liqPrice, netWorth, openPosition, positionPnl } from './trading';
import { itemCost, ITEMS, posSlots, xpFor } from './economy';
import { stepTeam, STYLES } from './team';
import { createPump, hype, rollTasks, stepPump, taskProgress } from './events';

const lvl = (s: GameState, n: number) => { s.level = n; return s; };

describe('рынок', () => {
  it('детерминирован при одинаковом сиде', () => {
    const a = createMarket(42), b = createMarket(42);
    for (let i = 0; i < 500; i++) { tickMarket(a, 0); tickMarket(b, 0); }
    expect(a.coins.BTC.price).toBe(b.coins.BTC.price);
  });

  it('цены остаются в разумных пределах за 8 часов', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const m = createMarket(seed);
      for (let i = 0; i < 8 * 3600; i++) tickMarket(m, 0);
      for (const id of COIN_IDS) {
        const r = m.coins[id].price / { BTC: 64000, ETH: 3200, SOL: 150, DOGE: 0.16 }[id];
        expect(r).toBeGreaterThan(0.2);
        expect(r).toBeLessThan(5);
      }
    }
  });

  it('последняя свеча часового графика совпадает с текущей ценой', () => {
    const m = createMarket(7);
    const c = candlesFor(m, 'BTC', 12, 48);
    expect(c[c.length - 1].c).toBe(m.coins.BTC.price);
    expect(m.tick % CANDLE_TICKS).toBe(0);
  });
});

describe('сделки', () => {
  it('лонг зарабатывает на росте, шорт — на падении, с учётом плеча', () => {
    const s = lvl(newGame(1), 12);
    s.cash = 2000;
    expect(openPosition(s, 'BTC', 'long', 1000, 5).ok).toBe(true);
    expect(openPosition(s, 'BTC', 'short', 1000, 1).ok).toBe(true);
    s.market.coins.BTC.price *= 1.02;
    const [long, short] = s.positions;
    expect(positionPnl(s, long)).toBeGreaterThan(90); // ~+10% от маржи
    expect(positionPnl(s, short)).toBeLessThan(-15);
    closePosition(s, long.id);
    closePosition(s, short.id);
    expect(s.cash).toBeGreaterThan(2060);
    expect(s.stats.trades).toBe(2);
    expect(s.stats.wins).toBe(1);
  });

  it('ликвидация забирает маржу, страховка её возвращает', () => {
    const s = lvl(newGame(2), 12);
    s.cash = 200;
    openPosition(s, 'BTC', 'long', 100, 10);
    openPosition(s, 'BTC', 'long', 100, 10);
    s.shields = 1;
    s.market.coins.BTC.price = liqPrice(s.positions[0]) * 0.99;
    const out = checkLiquidations(s);
    expect(out.map((x) => x.how).sort()).toEqual(['ликвидация', 'страховка']);
    expect(s.cash).toBeGreaterThan(95);
    expect(s.cash).toBeLessThan(101);
    expect(s.positions.length).toBe(0);
  });

  it('уровень ограничивает шорт, плечо и число позиций', () => {
    const s = newGame(3);
    s.cash = 1000;
    expect(openPosition(s, 'BTC', 'short', 10, 1).ok).toBe(false);
    expect(openPosition(s, 'BTC', 'long', 10, 2).ok).toBe(false);
    expect(openPosition(s, 'ETH', 'long', 10, 1).ok).toBe(false);
    expect(openPosition(s, 'BTC', 'long', 10, 1).ok).toBe(true);
    expect(openPosition(s, 'BTC', 'long', 10, 1).ok).toBe(false);
    expect(posSlots(lvl(s, 9))).toBe(3);
  });

  it('стоимость улучшений и опыта растёт', () => {
    const d = ITEMS[0];
    expect(itemCost(d, 0, 10)).toBeCloseTo(Array.from({ length: 10 }, (_, i) => itemCost(d, i, 1)).reduce((a, b) => a + b), 6);
    expect(xpFor(5)).toBeGreaterThan(xpFor(4));
  });
});

describe('пампы и задания', () => {
  it('памп растёт до пика, потом обваливается, хайп падает заранее', () => {
    const s = newGame(5);
    s.pump = createPump(s);
    const p = s.pump;
    let hypeBeforePeak = 0;
    for (let t = 1; t <= p.life; t++) {
      s.market.tick++;
      stepPump(s);
      if (t === p.peakAt - 1) hypeBeforePeak = hype(s);
    }
    expect(Math.max(...p.history)).toBeGreaterThan(p.history[0] * 1.5);
    expect(p.price).toBeLessThan(p.peakPrice * 0.2);
    expect(hypeBeforePeak).toBeLessThan(100);
  });

  it('прогресс заданий считается от момента выдачи', () => {
    const s = newGame(6);
    s.stats.taps = 500;
    const tasks = rollTasks(s);
    expect(tasks.length).toBe(3);
    for (const t of tasks) expect(taskProgress(s, t)).toBe(0);
  });
});

describe('баланс (информативно)', () => {
  it('доходность команды за реальный час по стилям', () => {
    const lines: string[] = [];
    for (const style of Object.keys(STYLES) as StyleId[]) {
      const res: number[] = [];
      for (let seed = 1; seed <= 30; seed++) {
        const s = newGame(seed * 7919);
        s.hires.push({ id: 1, name: 'x', animal: 0, style, stars: 3, level: 1, capital: 1000, deposit: 1000, history: [] });
        for (let i = 0; i < 3600; i++) { tickMarket(s.market, 0); stepTeam(s); }
        res.push(s.hires[0].capital / 1000 - 1);
      }
      const avg = res.reduce((a, b) => a + b, 0) / res.length;
      lines.push(`${STYLES[style].name}: ср ${(avg * 100).toFixed(1)}%, мин ${(Math.min(...res) * 100).toFixed(1)}%, макс ${(Math.max(...res) * 100).toFixed(1)}%`);
    }
    console.log(lines.join('\n'));
    expect(netWorth(newGame(1))).toBe(0);
  });
});
