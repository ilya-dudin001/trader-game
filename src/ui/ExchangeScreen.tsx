import React, { useState } from 'react';
import { game } from '../game/engine';
import { fees } from '../game/economy';
import { bidAsk, candlesFor, change24, coinDef, COINS, REGIMES, type CoinId } from '../game/market';
import { fmtPct, fmtPrice, fmtQty, fmtUsd, slippage } from '../game/trading';
import { CoinIcon } from './art';
import { Chart, type ChartLine } from './Chart';
import { useGame } from './useGame';
import { sfx } from './sound';

const TFS = [
  { tf: 1, label: '5м' },
  { tf: 3, label: '15м' },
  { tf: 12, label: '1ч' },
];

type Kind = 'market' | 'limit' | 'stop';

export function ExchangeScreen() {
  const s = useGame();
  const coin = s.coin;
  const m = s.market;
  const { bid, ask } = bidAsk(m, coin);
  const price = m.coins[coin].price;
  const ch = change24(m, coin);
  const h = s.holdings[coin];
  const coins = COINS.filter((c) => c.id === 'BTC' || s.features.alts);
  const tf = s.features.charts ? s.tf : 1;

  const lines: ChartLine[] = [];
  if (h.qty > 0) lines.push({ price: h.cost / h.qty, color: 'accent', label: 'Вход' });
  for (const o of s.orders.filter((x) => x.coin === coin)) {
    lines.push({ price: o.price, color: o.kind === 'stop' ? 'down' : o.side === 'buy' ? 'up' : 'up', label: o.kind === 'stop' ? 'Стоп' : o.side === 'buy' ? 'Лимит' : 'Тейк' });
  }

  return (
    <div className="screen">
      {coins.length > 1 && (
        <div className="coin-tabs">
          {coins.map((c) => {
            const chg = change24(m, c.id);
            return (
              <button key={c.id} className={'coin-tab' + (c.id === coin ? ' on' : '')} onClick={() => game.setCoin(c.id)}>
                <CoinIcon id={c.id} size={22} />
                <span><b>{c.id}</b><small className={chg >= 0 ? 'up' : 'down'}>{fmtPct(chg, 1)}</small></span>
              </button>
            );
          })}
        </div>
      )}

      <div className="card chart-card">
        <div className="price-head">
          <CoinIcon id={coin} size={34} />
          <div className="grow">
            <div className="coin-name">{coinDef(coin).name} <span className="muted">{coin}/USDT</span></div>
            <div className="price num">{fmtPrice(price)} <small className={ch >= 0 ? 'up' : 'down'}>{fmtPct(ch)} за 24ч</small></div>
          </div>
          {s.skills.eye && (
            <div className={'regime regime-' + m.regime} title={REGIMES[m.regime].hint}>{REGIMES[m.regime].label}</div>
          )}
        </div>
        {s.skills.eye && <div className="regime-hint">{REGIMES[m.regime].hint}</div>}
        <div className="chart-tools">
          {s.features.charts ? (
            <div className="seg">
              {TFS.map((t) => (
                <button key={t.tf} className={tf === t.tf ? 'on' : ''} onClick={() => game.setTf(t.tf)}>{t.label}</button>
              ))}
            </div>
          ) : <span className="muted small">Свечи по 5 минут рынка</span>}
          {s.features.ma && <span className="legend"><i className="ma7" />MA7 <i className="ma25" />MA25</span>}
        </div>
        <Chart candles={candlesFor(m, coin, tf, 48)} lines={lines} showMa={!!s.features.ma} />
        <div className="bidask">
          <span>Bid <b className="num down">{fmtPrice(bid)}</b></span>
          <span className="muted">спред {fmtPct((ask - bid) / price, 3).replace('+', '')}</span>
          <span>Ask <b className="num up">{fmtPrice(ask)}</b></span>
        </div>
      </div>

      <TradeForm coin={coin} />

      {s.features.orders && <OrderBook coin={coin} />}

      <Holdings />
      <OpenOrders />
      {s.features.news && <News />}
      <History />
    </div>
  );
}

function TradeForm({ coin }: { coin: CoinId }) {
  const s = useGame();
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [kind, setKind] = useState<Kind>('market');
  const [usd, setUsd] = useState('');
  const [px, setPx] = useState('');
  const { bid, ask } = bidAsk(s.market, coin);
  const h = s.holdings[coin];
  const f = fees(s);
  const avail = side === 'buy' ? s.cash : h.qty * bid;
  const amount = Math.min(parseFloat(usd.replace(',', '.')) || 0, avail);
  const k: Kind = side === 'buy' && kind === 'stop' ? 'market' : kind;
  const defaultPx = k === 'limit' ? (side === 'buy' ? ask * 0.99 : bid * 1.02) : bid * 0.97;
  const limitPx = parseFloat(px.replace(',', '.')) || defaultPx;
  const execPx = k === 'market' ? (side === 'buy' ? ask : bid) : limitPx;
  const feeRate = k === 'limit' ? f.maker : f.taker;
  const slip = k === 'market' ? slippage(coin, amount) : 0;
  const qty = side === 'buy' ? (amount * (1 - feeRate)) / (execPx * (1 + slip)) : amount / bid;

  const submit = () => {
    if (amount <= 0) { game.toast('Укажи сумму', 'bad'); sfx.error(); return; }
    let ok: boolean;
    if (k === 'market') ok = side === 'buy' ? game.buy(coin, amount) : game.sell(coin, amount >= avail * 0.999 ? h.qty : amount / bid);
    else {
      const amt = side === 'buy' ? amount : amount >= avail * 0.999 ? h.qty : amount / bid;
      ok = game.order(coin, side, k, limitPx, amt);
    }
    if (ok) { (side === 'buy' ? sfx.buy : sfx.sell)(); setUsd(''); setPx(''); } else sfx.error();
  };

  const kinds: { k: Kind; label: string }[] = [{ k: 'market', label: 'Рыночный' }];
  if (s.features.orders) {
    kinds.push({ k: 'limit', label: side === 'buy' ? 'Лимитный' : 'Тейк-профит' });
    if (side === 'sell') kinds.push({ k: 'stop', label: 'Стоп-лосс' });
  }

  return (
    <div className="card trade">
      <div className="side-switch">
        <button className={side === 'buy' ? 'on buy' : ''} onClick={() => setSide('buy')}>Купить</button>
        <button className={side === 'sell' ? 'on sell' : ''} onClick={() => setSide('sell')}>Продать</button>
      </div>
      {kinds.length > 1 && (
        <div className="seg seg-wide">
          {kinds.map((x) => (
            <button key={x.k} className={k === x.k ? 'on' : ''} onClick={() => { setKind(x.k); setPx(''); }}>{x.label}</button>
          ))}
        </div>
      )}
      {k !== 'market' && (
        <label className="field">
          <span>{k === 'stop' ? 'Продать, если цена упадёт до' : side === 'buy' ? 'Купить, если цена опустится до' : 'Продать, если цена вырастет до'}</span>
          <input id="order-price" inputMode="decimal" placeholder={fmtPrice(defaultPx).replace('$', '')} value={px} onChange={(e) => setPx(e.target.value)} />
        </label>
      )}
      <label className="field">
        <span>Сумма, $ <em className="muted">доступно {fmtUsd(avail)}</em></span>
        <input id="order-amount" inputMode="decimal" placeholder="0" value={usd} onChange={(e) => setUsd(e.target.value)} />
      </label>
      <div className="pcts">
        {[0.25, 0.5, 0.75, 1].map((p) => (
          <button key={p} onClick={() => setUsd((Math.floor(avail * p * 100) / 100).toString())}>{p === 1 ? 'Всё' : `${p * 100}%`}</button>
        ))}
      </div>
      <div className="preview">
        <div><span>{side === 'buy' ? 'Получишь' : 'Продашь'}</span><b className="num">≈ {fmtQty(qty)} {coin}</b></div>
        <div><span>Цена</span><b className="num">{k === 'market' ? (side === 'buy' ? 'Ask ' : 'Bid ') : ''}{fmtPrice(execPx)}</b></div>
        <div><span>Комиссия {k === 'limit' ? '(мейкер)' : '(тейкер)'}</span><b className="num">{fmtUsd(amount * feeRate)} · {(feeRate * 100).toFixed(2).replace('.', ',')}%</b></div>
        {s.features.orders && k === 'market' && <div><span>Проскальзывание</span><b className="num">{fmtPct(slip, 3).replace('+', '')}</b></div>}
      </div>
      <button className={'btn btn-big ' + (side === 'buy' ? 'btn-up' : 'btn-down')} onClick={submit}>
        {k === 'market' ? (side === 'buy' ? `Купить ${coin}` : `Продать ${coin}`) : k === 'stop' ? 'Поставить стоп-лосс' : side === 'buy' ? 'Выставить лимит' : 'Поставить тейк-профит'}
      </button>
    </div>
  );
}

function hash(n: number) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function OrderBook({ coin }: { coin: CoinId }) {
  const s = useGame();
  const { bid, ask } = bidAsk(s.market, coin);
  const price = s.market.coins[coin].price;
  const liq = coinDef(coin).liquidity;
  const stepP = price * 0.0006 * coinDef(coin).vol;
  const t = s.market.tick;
  const rows = (dir: 1 | -1) =>
    Array.from({ length: 5 }, (_, i) => {
      const p = dir === 1 ? ask + i * stepP : bid - i * stepP;
      const usd = (liq / 40) * (0.4 + hash(t * 7 + i * 13 + (dir === 1 ? 3 : 5)) * (1 + i * 0.5));
      return { p, usd };
    });
  const asks = rows(1).reverse();
  const bids = rows(-1);
  const max = Math.max(...asks.map((r) => r.usd), ...bids.map((r) => r.usd));
  return (
    <div className="card book">
      <div className="card-head"><h3>Стакан</h3><span className="muted small">заявки рядом с ценой</span></div>
      <div className="book-rows">
        {asks.map((r, i) => (
          <div key={'a' + i} className="book-row ask"><i style={{ width: `${(r.usd / max) * 100}%` }} /><span className="num">{fmtPrice(r.p)}</span><span className="num">{fmtUsd(r.usd)}</span></div>
        ))}
        <div className="book-mid num">{fmtPrice(price)}</div>
        {bids.map((r, i) => (
          <div key={'b' + i} className="book-row bid"><i style={{ width: `${(r.usd / max) * 100}%` }} /><span className="num">{fmtPrice(r.p)}</span><span className="num">{fmtUsd(r.usd)}</span></div>
        ))}
      </div>
    </div>
  );
}

function Holdings() {
  const s = useGame();
  const rows = COINS.filter((c) => s.holdings[c.id].qty > 0);
  return (
    <div className="card">
      <div className="card-head"><h3>Мои монеты</h3><span className="muted small">свободно {fmtUsd(s.cash)}</span></div>
      {rows.length === 0 && <p className="empty">Пока пусто. Купи немного монет, и они появятся здесь со средней ценой входа и прибылью.</p>}
      {rows.map((c) => {
        const h = s.holdings[c.id];
        const { bid } = bidAsk(s.market, c.id);
        const val = h.qty * bid;
        const pnl = val - h.cost;
        return (
          <div key={c.id} className="hold-row" onClick={() => game.setCoin(c.id)}>
            <CoinIcon id={c.id} size={28} />
            <div className="grow">
              <div><b>{fmtQty(h.qty)} {c.id}</b></div>
              <div className="muted small">вход {fmtPrice(h.cost / h.qty)}</div>
            </div>
            <div className="right">
              <div className="num"><b>{fmtUsd(val)}</b></div>
              <div className={'num small ' + (pnl >= 0 ? 'up' : 'down')}>{pnl >= 0 ? '+' : ''}{fmtUsd(pnl)} ({fmtPct(pnl / h.cost)})</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function OpenOrders() {
  const s = useGame();
  if (!s.orders.length) return null;
  return (
    <div className="card">
      <div className="card-head"><h3>Открытые ордера</h3></div>
      {s.orders.map((o) => (
        <div key={o.id} className="order-row">
          <span className={'tag ' + (o.kind === 'stop' ? 'tag-down' : 'tag-up')}>{o.kind === 'stop' ? 'Стоп' : o.side === 'buy' ? 'Лимит' : 'Тейк'}</span>
          <div className="grow">
            <b>{o.coin}</b> {o.side === 'buy' ? 'покупка' : 'продажа'} {fmtQty(o.qty)} по {fmtPrice(o.price)}
            <div className="muted small">сейчас {fmtPrice(s.market.coins[o.coin].price)} · до цены {fmtPct(o.price / s.market.coins[o.coin].price - 1)}</div>
          </div>
          <button className="btn btn-ghost" onClick={() => game.cancel(o.id)}>Отменить</button>
        </div>
      ))}
    </div>
  );
}

function News() {
  const s = useGame();
  return (
    <div className="card">
      <div className="card-head"><h3>Новости</h3>{!s.skills.news && <span className="muted small">с задержкой</span>}</div>
      {s.news.length === 0 && <p className="empty">Новостей пока нет. Важные события появятся здесь и всплывут уведомлением.</p>}
      {s.news.slice(0, 6).map((n) => (
        <div key={n.id} className="news-row">
          <span className={'dot ' + (n.good ? 'up-bg' : 'down-bg')} />
          <div className="grow">{n.title}</div>
          <span className="muted small num">{agoLabel(s.market.tick - n.tick)}</span>
        </div>
      ))}
    </div>
  );
}

function History() {
  const s = useGame();
  if (!s.trades.length) return null;
  return (
    <div className="card">
      <div className="card-head"><h3>История сделок</h3></div>
      {s.trades.slice(0, 8).map((t) => (
        <div key={t.id} className="trade-row">
          <span className={'tag ' + (t.side === 'buy' ? 'tag-up' : 'tag-down')}>{t.side === 'buy' ? 'Покупка' : 'Продажа'}</span>
          <div className="grow">
            {fmtQty(t.qty)} {t.coin} по {fmtPrice(t.price)}
            <div className="muted small">{t.how} · комиссия {fmtUsd(t.fee)}</div>
          </div>
          {t.pnl !== undefined && <b className={'num ' + (t.pnl >= 0 ? 'up' : 'down')}>{t.pnl >= 0 ? '+' : ''}{fmtUsd(t.pnl)}</b>}
        </div>
      ))}
    </div>
  );
}

/** Сколько рыночного времени прошло: 1 тик = 1 минута. */
export function agoLabel(ticks: number) {
  if (ticks < 60) return `${ticks} мин`;
  if (ticks < 1440) return `${Math.floor(ticks / 60)} ч`;
  return `${Math.floor(ticks / 1440)} д`;
}
