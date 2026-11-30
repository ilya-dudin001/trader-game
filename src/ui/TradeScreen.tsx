import React, { useState } from 'react';
import { game } from '../game/engine';
import { BOOSTS, boostOn, has, LEVERAGES, levAllowed, posSlots, unlockLevel } from '../game/economy';
import { candlesFor, change24, COINS, CANDLE_TICKS, REGIMES } from '../game/market';
import { hype, hypeFalling, pumpCap, pumpLeft } from '../game/events';
import { fmtPct, fmtPrice, fmtUsd, liqPrice, positionPnl } from '../game/trading';
import { Chart, clock, type ChartLine } from './Chart';
import { CoinIcon, Gem } from './art';
import { useGame } from './useGame';
import { sfx } from './sound';

const bare = (p: number) => fmtPrice(p).replace('$', '');
const STAKES = [0.1, 0.25, 0.5, 1];

export function TradeScreen() {
  const s = useGame();
  const coin = s.coin;
  const m = s.market;
  const tf = s.tf;
  const lines: ChartLine[] = [];
  for (const p of s.positions.filter((x) => x.coin === coin)) {
    lines.push({ price: p.entry, color: 'accent', label: p.side === 'long' ? 'ЛОНГ' : 'ШОРТ' });
    if (p.lev > 1) lines.push({ price: liqPrice(p), color: 'down', label: 'ЛИКВ' });
  }

  return (
    <div className="screen trade">
      {s.pump && <PumpCard />}
      <div className="market-list">
        {COINS.map((c) => {
          const open = has(s, c.id);
          const chg = change24(m, c.id);
          return (
            <button key={c.id} className={'mkt' + (c.id === coin ? ' on' : '') + (open ? '' : ' locked')}
              onClick={() => (open ? game.setCoin(c.id) : game.toast(`${c.id} откроется на ${unlockLevel(c.id)} уровне`, 'info'))}>
              <span className="mkt-sym">{c.id}{open ? <em>/USDT</em> : <em> · ур. {unlockLevel(c.id)}</em>}</span>
              <span className="mkt-px num">{bare(m.coins[c.id].price)}</span>
              <span className={'mkt-chg num ' + (chg >= 0 ? 'up' : 'down')}>{fmtPct(chg)}</span>
            </button>
          );
        })}
      </div>

      <div className="ex-grid">
        <div className="panel chart-panel">
          <div className="panel-tabs">
            {[{ tf: 1, l: '5м' }, { tf: 3, l: '15м' }, { tf: 12, l: '1ч' }].map((t) => (
              <button key={t.tf} className={tf === t.tf ? 'on' : ''} onClick={() => game.setTf(t.tf)}>{t.l}</button>
            ))}
            <span className="grow" />
            <Mood />
          </div>
          <Chart candles={candlesFor(m, coin, tf, 48)} lines={lines} showMa={false} tick={m.tick} period={tf * CANDLE_TICKS} height={230} />
        </div>
        <div className="side-col">
          <QuickTrade />
          {has(s, 'predict') && <Predict />}
        </div>
        <div className="main-col">
          <Positions />
          <Closed />
        </div>
      </div>
    </div>
  );
}

function Mood() {
  const s = useGame();
  if (boostOn(s, 'insight')) {
    return <span className={'regime regime-' + s.market.regime} title={REGIMES[s.market.regime].hint}>{REGIMES[s.market.regime].label}</span>;
  }
  const cost = BOOSTS.find((b) => b.id === 'insight')!.gems;
  return (
    <button className="regime regime-hidden" onClick={() => game.buyBoost('insight')} title="Показывает, куда сейчас дует рынок">
      Рынок: ??? · чуйка {cost}<Gem size={11} />
    </button>
  );
}

function QuickTrade() {
  const s = useGame();
  const [share, setShare] = useState(0.25);
  const [lev, setLev] = useState(1);
  const margin = Math.floor(s.cash * share * 100) / 100;
  const slotsFull = s.positions.length >= posSlots(s);
  const useLev = levAllowed(s, lev) ? lev : 1;
  const go = (side: 'long' | 'short') => {
    if (game.open(s.coin, side, margin, useLev)) sfx.buy(); else sfx.error();
  };
  return (
    <div className="panel quick">
      <div className="quick-head">
        <span className="label">Сумма сделки</span>
        <b className="num">{fmtUsd(margin)}</b>
      </div>
      <div className="chips">
        {STAKES.map((p) => (
          <button key={p} className={share === p ? 'on' : ''} onClick={() => setShare(p)}>{p === 1 ? 'Всё' : `${p * 100}%`}</button>
        ))}
      </div>
      <div className="quick-head"><span className="label">Плечо</span><span className="muted small">прибыль и убыток ×{useLev}</span></div>
      <div className="chips">
        {LEVERAGES.map((l) => {
          const ok = levAllowed(s, l);
          return (
            <button key={l} className={(useLev === l ? 'on ' : '') + (ok ? '' : 'locked')}
              onClick={() => (ok ? setLev(l) : game.toast(`Плечо ×${l} откроется на ${unlockLevel('x' + l)} уровне`, 'info'))}>
              ×{l}
            </button>
          );
        })}
      </div>
      <div className="ls">
        <button className="btn btn-up btn-ls" disabled={slotsFull} onClick={() => go('long')}>
          <b>ЛОНГ ▲</b><span>заработать на росте</span>
        </button>
        {has(s, 'short') ? (
          <button className="btn btn-down btn-ls" disabled={slotsFull} onClick={() => go('short')}>
            <b>ШОРТ ▼</b><span>заработать на падении</span>
          </button>
        ) : (
          <button className="btn btn-ghost btn-ls" onClick={() => game.toast(`Шорт откроется на ${unlockLevel('short')} уровне`, 'info')}>
            <b>ШОРТ</b><span>с {unlockLevel('short')} уровня</span>
          </button>
        )}
      </div>
      <div className="muted small center">Позиции: {s.positions.length} из {posSlots(s)}{s.shields ? ` · страховок: ${s.shields}` : ''}</div>
    </div>
  );
}

function Positions() {
  const s = useGame();
  if (!s.positions.length) {
    return <div className="panel"><p className="empty">Открытых сделок нет. Выбери сумму и нажми «Лонг», если думаешь, что цена вырастет.</p></div>;
  }
  return (
    <div className="pos-list">
      {s.positions.map((p) => {
        const pnl = positionPnl(s, p);
        const pct = pnl / p.margin;
        const price = s.market.coins[p.coin].price;
        const danger = p.lev > 1 && Math.abs(price / liqPrice(p) - 1) < 0.25 / p.lev;
        return (
          <div key={p.id} className={'panel pos ' + (pnl >= 0 ? 'pos-up' : 'pos-down') + (danger ? ' danger' : '')}>
            <div className="pos-top">
              <CoinIcon id={p.coin} size={26} />
              <div className="grow">
                <div className="pos-title"><b className={p.side === 'long' ? 'up' : 'down'}>{p.side === 'long' ? 'Лонг' : 'Шорт'}</b> {p.coin}{p.lev > 1 && <span className="chip">×{p.lev}</span>}</div>
                <div className="muted small num">вход {bare(p.entry)} · сейчас {bare(price)}{p.lev > 1 ? ` · ликв. ${bare(liqPrice(p))}` : ''}</div>
              </div>
              <div className="right">
                <div className={'pos-pnl num ' + (pnl >= 0 ? 'up' : 'down')}>{pnl >= 0 ? '+' : ''}{fmtUsd(pnl)}</div>
                <div className={'num small ' + (pnl >= 0 ? 'up' : 'down')}>{fmtPct(pct)}</div>
              </div>
            </div>
            {danger && <div className="warn">Цена близко к ликвидации!</div>}
            <button className="btn btn-ghost" onClick={() => { const v = game.close(p.id); (v >= 0 ? sfx.reward : sfx.sell)(); }}>
              Закрыть {pnl >= 0 ? 'с прибылью' : 'с убытком'} · {fmtUsd(p.margin + pnl)}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Closed() {
  const s = useGame();
  if (!s.closed.length) return null;
  return (
    <div className="panel bottom">
      <div className="panel-tabs"><button className="on">История сделок</button></div>
      <div className="table">
        {s.closed.slice(0, 8).map((t) => (
          <div key={t.id} className="tr tr3">
            <span className="sym"><b className={t.side === 'long' ? 'up' : 'down'}>{t.side === 'long' ? 'Лонг' : 'Шорт'}</b>{t.coin}{t.lev > 1 ? ` ×${t.lev}` : ''}<em>{t.how} · {clock(t.tick)}</em></span>
            <span className={'num ' + (t.pnl >= 0 ? 'up' : 'down')}>{fmtPct(t.pct)}</span>
            <span className={'num ' + (t.pnl >= 0 ? 'up' : 'down')}>{t.pnl >= 0 ? '+' : ''}{fmtUsd(t.pnl)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Predict() {
  const s = useGame();
  const p = s.pred;
  const stake = Math.max(1, Math.floor(s.cash * 0.05 * 100) / 100);
  if (p) {
    const now = s.market.coins[p.coin].price;
    const left = Math.max(0, p.endTick - s.market.tick);
    const winning = (now - p.startPrice) * p.dir > 0;
    return (
      <div className="panel predict">
        <div className="quick-head"><span className="label">Прогноз · {p.coin}</span><b className="num">{left} с</b></div>
        <div className="pred-live">
          <span>Ставка {fmtUsd(p.stake)} на {p.dir === 1 ? <b className="up">рост ▲</b> : <b className="down">падение ▼</b>}</span>
          <span className={'num ' + (winning ? 'up' : 'down')}>{bare(p.startPrice)} → {bare(now)}</span>
        </div>
        <div className="bar thin"><i style={{ width: `${((10 - left) / 10) * 100}%` }} /></div>
        <div className={'pred-state ' + (winning ? 'up' : 'down')}>{winning ? 'Пока угадываешь' : 'Пока мимо'}</div>
      </div>
    );
  }
  return (
    <div className="panel predict">
      <div className="quick-head"><span className="label">Прогноз · 10 секунд</span><span className="muted small">серия: <b className="num">{s.predStreak}</b></span></div>
      <div className="muted small">Куда пойдёт {s.coin}? Угадал — ставка ×1,9. Серия 3, 5 и 10 — алмазы.</div>
      <div className="ls">
        <button className="btn btn-up" onClick={() => { if (game.predict(1, stake)) sfx.tap(); }}>▲ Вверх · {fmtUsd(stake)}</button>
        <button className="btn btn-down" onClick={() => { if (game.predict(-1, stake)) sfx.tap(); }}>▼ Вниз · {fmtUsd(stake)}</button>
      </div>
    </div>
  );
}

function Spark({ pts, w = 300, h = 70 }: { pts: number[]; w?: number; h?: number }) {
  if (pts.length < 2) return <svg viewBox={`0 0 ${w} ${h}`} className="spark" />;
  const max = Math.max(...pts);
  const min = Math.min(...pts);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * w).toFixed(1)} ${(h - 4 - ((p - min) / (max - min || 1)) * (h - 8)).toFixed(1)}`).join(' ');
  const up = pts[pts.length - 1] >= pts[pts.length - 2];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="spark" preserveAspectRatio="none">
      <path d={`${d} L${w} ${h} L0 ${h}z`} fill={up ? 'var(--up-soft)' : 'var(--down-soft)'} />
      <path d={d} fill="none" stroke={up ? 'var(--up)' : 'var(--down)'} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function PumpCard() {
  const s = useGame();
  const p = s.pump!;
  const hp = hype(s);
  const mult = p.price / p.history[0];
  const left = pumpLeft(s);
  const room = Math.max(0, pumpCap(s) - p.spent);
  const buyAmt = Math.min(s.cash, room);
  const value = p.qty * p.price;
  return (
    <div className="panel pump">
      <div className="pump-head">
        <span className="pump-badge">ПАМП</span>
        <b>${p.name}</b>
        <span className={'num ' + (mult >= 1 ? 'up' : 'down')}>×{mult.toFixed(2).replace('.', ',')}</span>
        <span className="grow" />
        <span className="num muted">{left} с</span>
      </div>
      <Spark pts={p.history} />
      <div className="hype">
        <span className="label">Хайп</span>
        <div className="hype-bar"><i style={{ width: `${hp}%` }} className={hypeFalling(s) ? 'cool' : ''} /></div>
        <span className="num small">{Math.round(hp)}%</span>
      </div>
      {hypeFalling(s)
        ? <div className="warn">Хайп падает — скоро обвал! Продавай.</div>
        : <div className="muted small">Хайп растёт. Как только шкала поползёт вниз — продавай, пока не поздно.</div>}
      <div className="pump-stats">
        <span>Вложено <b className="num">{fmtUsd(p.spent)}</b></span>
        <span>Сейчас <b className={'num ' + (value + p.got >= p.spent ? 'up' : 'down')}>{fmtUsd(value)}</b></span>
      </div>
      <div className="ls">
        <button className="btn btn-up" disabled={buyAmt < 1} onClick={() => { if (game.pumpBuy(buyAmt)) sfx.buy(); }}>
          {room < 1 ? 'Лимит исчерпан' : `Купить на ${fmtUsd(buyAmt)}`}
        </button>
        <button className="btn btn-down" disabled={p.qty <= 0} onClick={() => { if (game.pumpSell()) sfx.reward(); }}>Продать всё</button>
      </div>
    </div>
  );
}
