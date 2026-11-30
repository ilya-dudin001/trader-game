import React, { useState } from 'react';
import { game } from '../game/engine';
import { fees } from '../game/economy';
import { bidAsk, candlesFor, change24, coinDef, COINS, CANDLE_TICKS, REGIMES, type CoinId, type MarketState } from '../game/market';
import { fmtPct, fmtPrice, fmtQty, fmtUsd, slippage } from '../game/trading';
import { CoinIcon } from './art';
import { Chart, clock, type ChartLine } from './Chart';
import { useGame } from './useGame';
import { sfx } from './sound';

const TFS = [
  { tf: 1, label: '5м' },
  { tf: 3, label: '15м' },
  { tf: 12, label: '1ч' },
];

type Kind = 'market' | 'limit' | 'stop';
const bare = (p: number) => fmtPrice(p).replace('$', '');

function hash(n: number) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// ---------- лента сделок рынка (генерируется по тикам) ----------
interface Print { id: number; t: number; price: number; usd: number; buy: boolean }
const tapes = new Map<CoinId, { tick: number; items: Print[] }>();
function useTape(m: MarketState, coin: CoinId): Print[] {
  let tp = tapes.get(coin);
  if (!tp) { tp = { tick: m.tick - 20, items: [] }; tapes.set(coin, tp); }
  const ci = COINS.findIndex((c) => c.id === coin);
  const price = m.coins[coin].price;
  for (let t = Math.max(tp.tick + 1, m.tick - 20); t <= m.tick; t++) {
    const n = 1 + Math.floor(hash(t * 3 + ci) * 3);
    for (let k = 0; k < n; k++) {
      const h = hash(t * 17 + k * 7 + ci * 101);
      const buy = h > 0.48;
      tp.items.unshift({
        id: t * 10 + k, t,
        price: price * (1 + (buy ? 1 : -1) * coinDef(coin).spread * (0.5 + hash(t + k) * 0.6)),
        usd: (coinDef(coin).liquidity / 400) * (0.2 + h * h * 4),
        buy,
      });
    }
  }
  tp.tick = m.tick;
  tp.items.length = Math.min(tp.items.length, 30);
  return tp.items;
}

export function ExchangeScreen() {
  const s = useGame();
  const coin = s.coin;
  const m = s.market;
  const [px, setPx] = useState('');
  const tf = s.features.charts ? s.tf : 1;
  const h = s.holdings[coin];

  const lines: ChartLine[] = [];
  if (h.qty > 0) lines.push({ price: h.cost / h.qty, color: 'accent', label: 'ВХОД' });
  for (const o of s.orders.filter((x) => x.coin === coin)) {
    lines.push({ price: o.price, color: o.kind === 'stop' ? 'down' : 'up', label: o.kind === 'stop' ? 'СТОП' : o.side === 'buy' ? 'ЛИМИТ' : 'ТЕЙК' });
  }

  return (
    <div className="screen exchange">
      <MarketList />
      <PairHeader />
      <div className="ex-grid">
        <div className="panel chart-panel">
          <div className="panel-tabs">
            {s.features.charts ? TFS.map((t) => (
              <button key={t.tf} className={tf === t.tf ? 'on' : ''} onClick={() => game.setTf(t.tf)}>{t.label}</button>
            )) : <span className="muted small">Свечи 5м</span>}
            <span className="grow" />
            {s.skills.eye && <span className={'regime regime-' + m.regime} title={REGIMES[m.regime].hint}>{REGIMES[m.regime].label}</span>}
          </div>
          <Chart candles={candlesFor(m, coin, tf, 48)} lines={lines} showMa={!!s.features.ma} tick={m.tick} period={tf * CANDLE_TICKS} />
          {s.skills.eye && <div className="regime-hint">{REGIMES[m.regime].hint}</div>}
        </div>
        <div className="trade-row">
          <TradeForm coin={coin} px={px} setPx={setPx} />
          <OrderBook coin={coin} onPick={(p) => s.features.orders && setPx(bare(p).replace(/\s/g, ''))} />
        </div>
        <BottomPanel coin={coin} />
      </div>
    </div>
  );
}

function MarketList() {
  const s = useGame();
  const m = s.market;
  return (
    <div className="market-list">
      {COINS.map((c) => {
        const open = c.id === 'BTC' || s.features.alts;
        const chg = change24(m, c.id);
        return (
          <button
            key={c.id}
            className={'mkt' + (c.id === s.coin ? ' on' : '') + (open ? '' : ' locked')}
            onClick={() => (open ? game.setCoin(c.id) : game.toast('Альткоины откроются в главе «Портфель»', 'info'))}
          >
            <span className="mkt-sym">{c.id}<em>/USDT</em></span>
            <span className="mkt-px num">{bare(m.coins[c.id].price)}</span>
            <span className={'mkt-chg num ' + (chg >= 0 ? 'up' : 'down')}>{fmtPct(chg)}</span>
          </button>
        );
      })}
    </div>
  );
}

function PairHeader() {
  const s = useGame();
  const m = s.market;
  const coin = s.coin;
  const c = m.coins[coin];
  const day = [...c.candles.slice(-288), c.cur];
  const hi = Math.max(...day.map((x) => x.h));
  const lo = Math.min(...day.map((x) => x.l));
  const vol = day.reduce((a, x) => a + x.v, 0) * (coinDef(coin).liquidity / 2000);
  const ch = change24(m, coin);
  const prev = c.cur.o;
  return (
    <div className="pair">
      <CoinIcon id={coin} size={30} />
      <div className="pair-main">
        <div className="pair-sym">{coin}<span>/USDT</span></div>
        <div className="pair-name">{coinDef(coin).name}</div>
      </div>
      <div className="pair-px">
        <div className={'px num ' + (c.price >= prev ? 'up' : 'down')}>{bare(c.price)}</div>
        <div className={'num small ' + (ch >= 0 ? 'up' : 'down')}>{fmtPct(ch)} <span className="muted">24ч</span></div>
      </div>
      <div className="pair-stats">
        <div><span>Макс 24ч</span><b className="num">{bare(hi)}</b></div>
        <div><span>Мин 24ч</span><b className="num">{bare(lo)}</b></div>
        <div><span>Объём 24ч</span><b className="num">{fmtUsd(vol).replace('$', '')}</b></div>
        <div><span>Время</span><b className="num">{clock(m.tick)}</b></div>
      </div>
    </div>
  );
}

function TradeForm({ coin, px, setPx }: { coin: CoinId; px: string; setPx: (v: string) => void }) {
  const s = useGame();
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [kind, setKind] = useState<Kind>('market');
  const [usd, setUsd] = useState('');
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
  const pct = avail > 0 ? amount / avail : 0;

  const submit = () => {
    if (amount <= 0) { game.toast('Укажи сумму', 'bad'); sfx.error(); return; }
    let ok: boolean;
    const all = amount >= avail * 0.999;
    if (k === 'market') ok = side === 'buy' ? game.buy(coin, amount) : game.sell(coin, all ? h.qty : amount / bid);
    else ok = game.order(coin, side, k, limitPx, side === 'buy' ? amount : all ? h.qty : amount / bid);
    if (ok) { (side === 'buy' ? sfx.buy : sfx.sell)(); setUsd(''); setPx(''); } else sfx.error();
  };

  const kinds: { k: Kind; label: string; hint: string }[] = [{ k: 'market', label: 'Рынок', hint: 'Сразу по лучшей цене' }];
  if (s.features.orders) {
    kinds.push({ k: 'limit', label: side === 'buy' ? 'Лимит' : 'Тейк', hint: side === 'buy' ? 'Купить дешевле, когда цена опустится' : 'Продать дороже: тейк-профит' });
    if (side === 'sell') kinds.push({ k: 'stop', label: 'Стоп', hint: 'Стоп-лосс: продать, если цена упадёт' });
  }
  const hint = kinds.find((x) => x.k === k)?.hint;

  return (
    <div className="panel form">
      <div className="side-switch">
        <button className={side === 'buy' ? 'on buy' : ''} onClick={() => setSide('buy')}>Купить</button>
        <button className={side === 'sell' ? 'on sell' : ''} onClick={() => setSide('sell')}>Продать</button>
      </div>
      {kinds.length > 1 && (
        <div className="type-tabs">
          {kinds.map((x) => (
            <button key={x.k} className={k === x.k ? 'on' : ''} onClick={() => { setKind(x.k); setPx(''); }}>{x.label}</button>
          ))}
        </div>
      )}
      <div className="form-hint">{hint}</div>
      {k === 'market' ? (
        <div className="inp disabled"><span>Цена</span><b>Рыночная</b><em>USDT</em></div>
      ) : (
        <label className="inp">
          <span>{k === 'stop' ? 'Стоп' : 'Цена'}</span>
          <input id="order-price" inputMode="decimal" placeholder={bare(defaultPx).replace(/\s/g, '')} value={px} onChange={(e) => setPx(e.target.value)} />
          <em>USDT</em>
        </label>
      )}
      <label className="inp">
        <span>Сумма</span>
        <input id="order-amount" inputMode="decimal" placeholder="0" value={usd} onChange={(e) => setUsd(e.target.value)} />
        <em>USDT</em>
      </label>
      <div className="pct-track">
        {[0.25, 0.5, 0.75, 1].map((p) => (
          <button key={p} className={pct >= p - 0.001 ? 'on' : ''} onClick={() => setUsd((Math.floor(avail * p * 100) / 100).toString())} aria-label={`${p * 100}%`}>
            <i /><span>{p * 100}%</span>
          </button>
        ))}
      </div>
      <div className="kv"><span>Доступно</span><b className="num">{side === 'buy' ? `${fmtUsd(avail).replace('$', '')} USDT` : `${fmtQty(h.qty)} ${coin}`}</b></div>
      <div className="kv"><span>{side === 'buy' ? 'Получишь' : 'Продашь'}</span><b className="num">{fmtQty(qty)} {coin}</b></div>
      <div className="kv"><span>Комиссия</span><b className="num">{amount > 0 ? fmtUsd(amount * feeRate) : `${(feeRate * 100).toFixed(2).replace('.', ',')}% ${k === 'limit' ? 'мейкер' : 'тейкер'}`}</b></div>
      {s.features.orders && k === 'market' && amount > 0 && <div className="kv"><span>Проскальзывание</span><b className="num">{fmtPct(slip, 3).replace('+', '')}</b></div>}
      <button className={'btn btn-big ' + (side === 'buy' ? 'btn-up' : 'btn-down')} onClick={submit}>
        {k === 'stop' ? 'Поставить стоп' : `${side === 'buy' ? 'Купить' : 'Продать'} ${coin}`}
      </button>
    </div>
  );
}

function OrderBook({ coin, onPick }: { coin: CoinId; onPick: (p: number) => void }) {
  const s = useGame();
  const { bid, ask } = bidAsk(s.market, coin);
  const c = s.market.coins[coin];
  const liq = coinDef(coin).liquidity;
  const stepP = c.price * 0.0005 * coinDef(coin).vol;
  const t = s.market.tick;
  const rows = (dir: 1 | -1) =>
    Array.from({ length: 7 }, (_, i) => {
      const p = dir === 1 ? ask + i * stepP : bid - i * stepP;
      const usd = (liq / 40) * (0.3 + hash(t * 7 + i * 13 + (dir === 1 ? 3 : 5)) * (1 + i * 0.45));
      return { p, usd };
    });
  const withTotals = (r: { p: number; usd: number }[]) => { let acc = 0; return r.map((x) => ({ ...x, tot: (acc += x.usd) })); };
  const asks = withTotals(rows(1)).reverse();
  const bids = withTotals(rows(-1));
  const max = Math.max(asks[0].tot, bids[bids.length - 1].tot);
  const up = c.price >= c.cur.o;
  return (
    <div className="panel book">
      <div className="book-head"><span>Цена</span><span>Сумма $</span></div>
      {asks.map((r, i) => (
        <button key={'a' + i} className="book-row ask" onClick={() => onPick(r.p)}>
          <i style={{ width: `${(r.tot / max) * 100}%` }} /><span className="num">{bare(r.p)}</span><span className="num">{fmtUsd(r.usd).replace('$', '')}</span>
        </button>
      ))}
      <div className={'book-mid num ' + (up ? 'up' : 'down')}>{bare(c.price)} <small>{up ? '▲' : '▼'}</small></div>
      {bids.map((r, i) => (
        <button key={'b' + i} className="book-row bid" onClick={() => onPick(r.p)}>
          <i style={{ width: `${(r.tot / max) * 100}%` }} /><span className="num">{bare(r.p)}</span><span className="num">{fmtUsd(r.usd).replace('$', '')}</span>
        </button>
      ))}
      <div className="book-foot muted">спред {fmtPct((ask - bid) / c.price, 3).replace('+', '')}</div>
    </div>
  );
}

type BTab = 'pos' | 'ord' | 'hist' | 'tape' | 'news';
function BottomPanel({ coin }: { coin: CoinId }) {
  const s = useGame();
  const [tab, setTab] = useState<BTab>('pos');
  const tabs: { id: BTab; label: string; show: boolean }[] = [
    { id: 'pos', label: 'Позиции', show: true },
    { id: 'ord', label: `Ордера (${s.orders.length})`, show: true },
    { id: 'hist', label: 'История', show: true },
    { id: 'tape', label: 'Лента', show: true },
    { id: 'news', label: 'Новости', show: !!s.features.news },
  ];
  return (
    <div className="panel bottom">
      <div className="panel-tabs scroll">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      {tab === 'pos' && <Positions />}
      {tab === 'ord' && <Orders />}
      {tab === 'hist' && <History />}
      {tab === 'tape' && <Tape coin={coin} />}
      {tab === 'news' && <News />}
    </div>
  );
}

function Positions() {
  const s = useGame();
  const rows = COINS.filter((c) => s.holdings[c.id].qty > 0);
  if (!rows.length) return <p className="empty">Открытых позиций нет. Купи монету, и здесь появятся средняя цена входа и PnL.</p>;
  return (
    <div className="table">
      <div className="tr th"><span>Монета</span><span>Вход / цена</span><span>Стоимость</span><span>PnL</span></div>
      {rows.map((c) => {
        const h = s.holdings[c.id];
        const { bid } = bidAsk(s.market, c.id);
        const val = h.qty * bid;
        const pnl = val - h.cost;
        return (
          <button key={c.id} className="tr" onClick={() => game.setCoin(c.id)}>
            <span className="sym"><CoinIcon id={c.id} size={18} />{c.id}<em className="num">{fmtQty(h.qty)}</em></span>
            <span className="num">{bare(h.cost / h.qty)}<em>{bare(bid)}</em></span>
            <span className="num">{fmtUsd(val)}</span>
            <span className={'num ' + (pnl >= 0 ? 'up' : 'down')}>{pnl >= 0 ? '+' : ''}{fmtUsd(pnl)}<em className={pnl >= 0 ? 'up' : 'down'}>{fmtPct(pnl / h.cost)}</em></span>
          </button>
        );
      })}
      <div className="tr foot"><span>Свободно</span><span /><span className="num">{fmtUsd(s.cash)}</span><span>USDT</span></div>
    </div>
  );
}

function Orders() {
  const s = useGame();
  if (!s.orders.length) return <p className="empty">Нет открытых ордеров. {s.features.orders ? 'Лимит, тейк и стоп выставляются в форме сделки.' : 'Отложенные ордера откроются в главе «Умные ордера».'}</p>;
  return (
    <div className="table">
      <div className="tr th"><span>Тип</span><span>Цена</span><span>До цены</span><span /></div>
      {s.orders.map((o) => {
        const cur = s.market.coins[o.coin].price;
        return (
          <div key={o.id} className="tr">
            <span className="sym"><b className={o.kind === 'stop' ? 'down' : 'up'}>{o.kind === 'stop' ? 'Стоп' : o.side === 'buy' ? 'Лимит' : 'Тейк'}</b>{o.coin}<em className="num">{fmtQty(o.qty)}</em></span>
            <span className="num">{bare(o.price)}</span>
            <span className="num">{fmtPct(o.price / cur - 1)}</span>
            <span><button className="btn btn-ghost btn-xs" onClick={() => game.cancel(o.id)}>Отмена</button></span>
          </div>
        );
      })}
    </div>
  );
}

function History() {
  const s = useGame();
  if (!s.trades.length) return <p className="empty">Сделок пока не было.</p>;
  return (
    <div className="table">
      <div className="tr th"><span>Сделка</span><span>Цена</span><span>Комиссия</span><span>PnL</span></div>
      {s.trades.slice(0, 12).map((t) => (
        <div key={t.id} className="tr">
          <span className="sym"><b className={t.side === 'buy' ? 'up' : 'down'}>{t.side === 'buy' ? 'Покупка' : 'Продажа'}</b>{t.coin}<em>{t.how} · {clock(t.tick)}</em></span>
          <span className="num">{bare(t.price)}<em>{fmtQty(t.qty)}</em></span>
          <span className="num">{fmtUsd(t.fee)}</span>
          <span className={'num ' + (t.pnl === undefined ? 'muted' : t.pnl >= 0 ? 'up' : 'down')}>{t.pnl === undefined ? '—' : `${t.pnl >= 0 ? '+' : ''}${fmtUsd(t.pnl)}`}</span>
        </div>
      ))}
    </div>
  );
}

function Tape({ coin }: { coin: CoinId }) {
  const s = useGame();
  const items = useTape(s.market, coin);
  return (
    <div className="table tape">
      <div className="tr th"><span>Цена</span><span>Сумма $</span><span>Время</span></div>
      {items.slice(0, 14).map((p) => (
        <div key={p.id} className="tr">
          <span className={'num ' + (p.buy ? 'up' : 'down')}>{bare(p.price)}</span>
          <span className="num">{fmtUsd(p.usd).replace('$', '')}</span>
          <span className="num muted">{clock(p.t)}</span>
        </div>
      ))}
      <p className="empty small">Зелёные — кто-то купил по ask, красные — продал по bid.</p>
    </div>
  );
}

function News() {
  const s = useGame();
  return (
    <div className="news">
      {!s.skills.news && <p className="empty small">Новости приходят с задержкой. Навык «Нюх на новости» её убирает.</p>}
      {s.news.length === 0 && <p className="empty">Новостей пока нет.</p>}
      {s.news.slice(0, 8).map((n) => (
        <div key={n.id} className="news-row">
          <span className={'tag ' + (n.good ? 'tag-up' : 'tag-down')}>{n.coin === 'ALL' ? 'РЫНОК' : n.coin}</span>
          <div className="grow">{n.title}</div>
          <span className="muted small num">{clock(n.tick)}</span>
        </div>
      ))}
    </div>
  );
}
