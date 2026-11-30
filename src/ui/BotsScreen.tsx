import React, { useState } from 'react';
import { game } from '../game/engine';
import { BASES } from '../game/economy';
import { COINS, REGIMES, type CoinId } from '../game/market';
import type { BotType } from '../game/state';
import { BOT_DEFS, botValue, fmtPct, fmtPrice, fmtQty, fmtUsd, botProfitTotal } from '../game/trading';
import { CoinIcon } from './art';
import { useGame } from './useGame';
import { sfx } from './sound';

export function BotsScreen() {
  const s = useGame();
  const slots = BASES[s.baseLevel].slots;
  const [setup, setSetup] = useState<BotType | null>(null);
  const types = (['dca', 'grid', 'trend'] as BotType[]).filter((t) => s.features[t]);
  const lockedTypes = (['dca', 'grid', 'trend'] as BotType[]).filter((t) => !s.features[t]);
  const total = botProfitTotal(s);

  return (
    <div className="screen">
      <div className="card bots-summary">
        <div><span className="label">Слоты</span><b className="num">{s.bots.length} / {slots}</b></div>
        <div><span className="label">Прибыль ботов</span><b className={'num ' + (total >= 0 ? 'up' : 'down')}>{total >= 0 ? '+' : ''}{fmtUsd(total)}</b></div>
        {s.skills.eye && <div><span className="label">Рынок</span><b>{REGIMES[s.market.regime].label}</b></div>}
      </div>

      {s.bots.map((b) => {
        const v = botValue(s, b);
        const pnl = v - b.invested;
        const def = BOT_DEFS[b.type];
        const price = s.market.coins[b.coin].price;
        let status = '';
        if (b.type === 'dca') status = b.cash > 0.01 ? `Купил ${Math.round((1 - b.cash / b.invested) * 24)} из 24 частей` : 'Капитал вложен, держит монеты';
        if (b.type === 'grid') status = price < b.low! ? 'Цена ниже коридора: бот ждёт' : price > b.high! ? 'Цена выше коридора: бот ждёт' : `Коридор ${fmtPrice(b.low!)} – ${fmtPrice(b.high!)}`;
        if (b.type === 'trend') status = b.inPos ? 'В позиции: тренд вверх' : 'Ждёт сигнала: тренда вверх нет';
        return (
          <div key={b.id} className="card bot-card">
            <div className="bot-top">
              <CoinIcon id={b.coin} size={32} />
              <div className="grow">
                <div className="title">{def.name} · {b.coin}</div>
                <div className="muted small">{status}</div>
              </div>
              <div className="right">
                <div className="num"><b>{fmtUsd(v)}</b></div>
                <div className={'num small ' + (pnl >= 0 ? 'up' : 'down')}>{fmtPct(pnl / b.invested)}</div>
              </div>
            </div>
            <div className="bot-stats muted small">
              <span>Вложено {fmtUsd(b.invested)}</span>
              <span>Монеты {fmtQty(b.qty)}</span>
              <span>Сделок {b.trades}</span>
            </div>
            <button className="btn btn-ghost" onClick={() => { if (game.removeBot(b.id)) sfx.sell(); }}>Остановить и забрать деньги</button>
          </div>
        );
      })}

      {s.bots.length === 0 && (
        <p className="empty card">Боты работают и тогда, когда игра закрыта. Выбери стратегию ниже и выдели боту капитал.</p>
      )}

      <div className="section-head"><h2>Стратегии</h2></div>
      {types.map((t) => {
        const d = BOT_DEFS[t];
        return (
          <div key={t} className="card strat">
            <div className="title">{d.name}</div>
            <div className="sub">{d.desc}</div>
            <div className="likes">Любит: <b>{d.likes}</b></div>
            {setup === t ? (
              <BotSetup type={t} onDone={() => setSetup(null)} />
            ) : (
              <button className="btn btn-accent" disabled={s.bots.length >= slots} onClick={() => setSetup(t)}>
                {s.bots.length >= slots ? 'Нет свободных слотов — переезжай' : `Настроить · лицензия ${fmtUsd(d.price)}`}
              </button>
            )}
          </div>
        );
      })}
      {lockedTypes.map((t) => (
        <div key={t} className="card strat locked">
          <div className="title">{BOT_DEFS[t].name}</div>
          <div className="sub">Откроется в следующих главах обучения</div>
        </div>
      ))}
    </div>
  );
}

function BotSetup({ type, onDone }: { type: BotType; onDone: () => void }) {
  const s = useGame();
  const coins = COINS.filter((c) => c.id === 'BTC' || s.features.alts);
  const [coin, setCoin] = useState<CoinId>(s.coin);
  const [share, setShare] = useState(0.5);
  const price = BOT_DEFS[type].price;
  const free = Math.max(0, s.cash - price);
  const capital = Math.floor(free * share * 100) / 100;
  return (
    <div className="bot-setup">
      <div className="coin-tabs small-tabs">
        {coins.map((c) => (
          <button key={c.id} className={'coin-tab' + (coin === c.id ? ' on' : '')} onClick={() => setCoin(c.id)}>
            <CoinIcon id={c.id} size={20} /><b>{c.id}</b>
          </button>
        ))}
      </div>
      <label className="field">
        <span>Капитал бота: <b className="num">{fmtUsd(capital)}</b> <em className="muted">({Math.round(share * 100)}% свободных денег)</em></span>
        <input id={`bot-share-${type}`} type="range" min="0.05" max="1" step="0.05" value={share} onChange={(e) => setShare(parseFloat(e.target.value))} />
      </label>
      <div className="row-gap">
        <button className="btn btn-ghost" onClick={onDone}>Отмена</button>
        <button className="btn btn-accent grow" disabled={capital < 20} onClick={() => { if (game.launchBot(type, coin, capital)) { sfx.reward(); onDone(); } }}>
          Запустить за {fmtUsd(price + capital)}
        </button>
      </div>
    </div>
  );
}
