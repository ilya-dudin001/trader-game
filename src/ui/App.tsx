import React, { useEffect, useState } from 'react';
import { game, type AwaySummary } from '../game/engine';
import { CHAPTERS, SCAMS } from '../game/chapters';
import { incomePerSec } from '../game/economy';
import { fmtUsd, netWorth, fmtPct, fmtPrice } from '../game/trading';
import { bidAsk, change24, COIN_IDS } from '../game/market';
import { Icon, Owl } from './art';
import { BaseScreen } from './BaseScreen';
import { ExchangeScreen } from './ExchangeScreen';
import { BotsScreen } from './BotsScreen';
import { LearnScreen } from './LearnScreen';
import { useGame } from './useGame';
import { sfx } from './sound';

type Tab = 'base' | 'exchange' | 'bots' | 'learn';

export function App() {
  const s = useGame();
  const [tab, setTab] = useState<Tab>('base');
  const [reread, setReread] = useState<number | null>(null);
  const [settings, setSettings] = useState(false);
  const pending = game.pendingLesson();
  const lessonIdx = reread ?? pending;
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  const tabs: { id: Tab; label: string; icon: React.ReactNode; open: boolean }[] = [
    { id: 'base', label: 'База', icon: <Icon.home />, open: true },
    { id: 'exchange', label: 'Биржа', icon: <Icon.chart />, open: !!s.features.exchange },
    { id: 'bots', label: 'Боты', icon: <Icon.bot />, open: !!s.features.bots },
    { id: 'learn', label: 'Учёба', icon: <Icon.book />, open: true },
  ];

  return (
    <div className="app">
      <TopBar onSettings={() => setSettings(true)} />
      <QuestBar onOpen={() => setTab('learn')} />
      <main className="content">
        {tab === 'base' && <BaseScreen />}
        {tab === 'exchange' && <ExchangeScreen />}
        {tab === 'bots' && <BotsScreen />}
        {tab === 'learn' && <LearnScreen onReread={setReread} />}
      </main>
      <nav className="nav">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={'nav-btn' + (tab === t.id ? ' on' : '') + (t.open ? '' : ' locked')}
            onClick={() => (t.open ? setTab(t.id) : game.toast('Откроется по ходу обучения', 'info'))}
          >
            {t.open ? t.icon : <Icon.lock size={22} />}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {lessonIdx !== null && (
        <LessonModal
          idx={lessonIdx}
          onClose={() => {
            game.finishLesson(lessonIdx);
            setReread(null);
            const unlock = CHAPTERS[lessonIdx].unlocks;
            if (reread === null && unlock.includes('exchange')) setTab('exchange');
            if (reread === null && unlock.includes('bots')) setTab('bots');
          }}
        />
      )}
      {game.away && lessonIdx === null && <AwayModal a={game.away} />}
      {s.scam && lessonIdx === null && !game.away && <ScamModal />}
      {settings && <Settings onClose={() => setSettings(false)} />}
      <Toasts />
    </div>
  );
}

function TopBar({ onSettings }: { onSettings: () => void }) {
  const s = useGame();
  const worth = netWorth(s);
  let upnl = 0;
  for (const c of COIN_IDS) {
    const h = s.holdings[c];
    if (h.qty > 0) upnl += h.qty * bidAsk(s.market, c).bid - h.cost;
  }
  return (
    <header className="top">
      <div className="top-row">
        <div className="brand"><Owl size={26} blink={false} /><b>OWLEX</b><span>учебная биржа</span></div>
        <div className="top-pills">
          <span className="pill num" title="Свободные деньги"><em>USDT</em>{fmtUsd(s.cash).replace('$', '')}</span>
          <span className="pill pill-gold num" title="Знания"><Icon.brain size={14} />{s.knowledge}</span>
          <button className="icon-btn" onClick={onSettings} aria-label="Настройки"><Icon.gear /></button>
        </div>
      </div>
      <div className="top-row equity">
        <div>
          <span className="label">Капитал, USDT</span>
          <b className="worth num">{fmtUsd(worth).replace('$', '')}</b>
        </div>
        {upnl !== 0 && (
          <div className="right">
            <span className="label">Нереализ. PnL</span>
            <b className={'num upnl ' + (upnl >= 0 ? 'up' : 'down')}>{upnl >= 0 ? '+' : ''}{fmtUsd(upnl)}</b>
          </div>
        )}
      </div>
      <Ticker />
    </header>
  );
}

function Ticker() {
  const s = useGame();
  const items = COIN_IDS.map((c) => {
    const ch = change24(s.market, c);
    return (
      <span key={c} className="tk">
        <b>{c}</b>
        <span className="num">{fmtPrice(s.market.coins[c].price).replace('$', '')}</span>
        <span className={'num ' + (ch >= 0 ? 'up' : 'down')}>{fmtPct(ch)}</span>
      </span>
    );
  });
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-track">{items}{items.map((x) => React.cloneElement(x, { key: 'b' + x.key }))}{items.map((x) => React.cloneElement(x, { key: 'c' + x.key }))}</div>
    </div>
  );
}

function QuestBar({ onOpen }: { onOpen: () => void }) {
  const s = useGame();
  const ch = CHAPTERS[s.chapter];
  const q = ch.quests.find((x) => !s.claimed[x.id]);
  const quizLeft = ch.quiz.filter((x) => s.quiz[x.id] === undefined).length;
  let text: string;
  let pct = 0;
  let done = false;
  if (q) {
    const [v, t] = q.progress(s);
    text = q.text;
    pct = v / t;
    done = v >= t;
  } else if (quizLeft) {
    text = `Ответь на квиз главы (${quizLeft})`;
  } else {
    text = 'Все главы пройдены! Новая глава — в следующем обновлении.';
    pct = 1;
  }
  return (
    <button className={'questbar' + (done ? ' ready' : '')} onClick={() => (q && done ? (game.claim(q.id), sfx.reward()) : onOpen())}>
      <span className="qb-owl"><Owl size={30} blink={false} /></span>
      <span className="grow">
        <span className="qb-ch">Задание · Глава {s.chapter + 1}. {ch.title}</span>
        <span className="qb-text">{text}</span>
        <span className="bar thin"><i style={{ width: `${Math.min(1, pct) * 100}%` }} /></span>
      </span>
      {done && <span className="qb-claim">Забрать</span>}
    </button>
  );
}

function LessonArt({ art }: { art?: string }) {
  if (art === 'candles') {
    return (
      <svg viewBox="0 0 220 110" className="lesson-art">
        <path d="M60 10v90" stroke="var(--up)" strokeWidth="3" /><rect x="46" y="30" width="28" height="50" rx="4" fill="var(--up)" />
        <path d="M150 10v90" stroke="var(--down)" strokeWidth="3" /><rect x="136" y="25" width="28" height="45" rx="4" fill="var(--down)" />
        <g fontSize="10" fill="var(--muted)" fontFamily="Inter, sans-serif" fontWeight="700">
          <text x="80" y="14">максимум</text><text x="80" y="100">минимум</text>
          <text x="80" y="34">закрытие</text><text x="80" y="80">открытие</text>
          <text x="170" y="29">открытие</text><text x="170" y="70">закрытие</text>
        </g>
      </svg>
    );
  }
  if (art === 'spread') {
    return (
      <svg viewBox="0 0 220 90" className="lesson-art">
        <rect x="20" y="14" width="180" height="26" rx="8" fill="var(--up-soft)" /><text x="30" y="31" fontSize="12" fontWeight="800" fill="var(--up)" fontFamily="Inter, sans-serif">Ask 64 010 — ты покупаешь</text>
        <rect x="20" y="50" width="180" height="26" rx="8" fill="var(--down-soft)" /><text x="30" y="67" fontSize="12" fontWeight="800" fill="var(--down)" fontFamily="Inter, sans-serif">Bid 63 990 — ты продаёшь</text>
      </svg>
    );
  }
  if (art === 'regimes') {
    return (
      <svg viewBox="0 0 220 80" className="lesson-art">
        <g fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 60l14-10 10 4 16-22" stroke="var(--up)" />
          <path d="M62 22l12 12 12-4 14 24" stroke="var(--down)" />
          <path d="M114 40l8-6 8 6 8-6 8 6 8-6" stroke="var(--accent)" />
          <path d="M168 40l6-24 6 40 6-34 6 30 6-22 6 10" stroke="var(--gold)" />
        </g>
        <g fontSize="9.5" fill="var(--muted)" fontFamily="Inter, sans-serif" fontWeight="700" textAnchor="middle">
          <text x="28" y="76">рост</text><text x="82" y="76">падение</text><text x="138" y="76">боковик</text><text x="190" y="76">шторм</text>
        </g>
      </svg>
    );
  }
  return null;
}

function LessonModal({ idx, onClose }: { idx: number; onClose: () => void }) {
  const ch = CHAPTERS[idx];
  const [page, setPage] = useState(0);
  const l = ch.lessons[page];
  const last = page === ch.lessons.length - 1;
  return (
    <div className="modal-wrap">
      <div className="modal lesson">
        <div className="eyebrow">Глава {idx + 1} · {ch.title}</div>
        <div className="lesson-body">
          <div className="owl-side"><Owl size={76} /></div>
          <div className="bubble">
            <h3>{l.title}</h3>
            <p>{l.text}</p>
          </div>
        </div>
        <LessonArt art={l.art} />
        <div className="dots">{ch.lessons.map((_, i) => <i key={i} className={i === page ? 'on' : ''} />)}</div>
        <div className="row-gap">
          {page > 0 && <button className="btn btn-ghost" onClick={() => setPage(page - 1)}>Назад</button>}
          <button className="btn btn-accent grow" onClick={() => (last ? onClose() : setPage(page + 1))}>{last ? 'Понятно!' : 'Дальше'}</button>
        </div>
      </div>
    </div>
  );
}

function AwayModal({ a }: { a: AwaySummary }) {
  const h = Math.floor(a.seconds / 3600);
  const m = Math.floor((a.seconds % 3600) / 60);
  const delta = a.worthAfter - a.worthBefore;
  return (
    <div className="modal-wrap">
      <div className="modal">
        <div className="lesson-body">
          <div className="owl-side"><Owl size={64} /></div>
          <div className="bubble">
            <h3>С возвращением!</h3>
            <p>Тебя не было {h ? `${h} ч ` : ''}{m} мин. На рынке прошло {Math.round(a.seconds / 60)} ч.</p>
          </div>
        </div>
        <div className="away-rows">
          <div><span>Пассивный доход</span><b className="num up">+{fmtUsd(a.income)}</b></div>
          {a.botsDelta !== 0 && <div><span>Изменение стоимости ботов</span><b className={'num ' + (a.botsDelta >= 0 ? 'up' : 'down')}>{a.botsDelta >= 0 ? '+' : ''}{fmtUsd(a.botsDelta)}</b></div>}
          {a.filled > 0 && <div><span>Исполнено ордеров</span><b className="num">{a.filled}</b></div>}
          <div><span>Капитал</span><b className={'num ' + (delta >= 0 ? 'up' : 'down')}>{fmtUsd(a.worthAfter)} ({fmtPct(a.worthBefore ? delta / a.worthBefore : 0)})</b></div>
        </div>
        {a.capped && <p className="muted small">Прогресс без игры копится ограниченное время. Навык «Ночная смена» увеличит лимит.</p>}
        <button className="btn btn-accent btn-big" onClick={() => game.dismissAway()}>Забрать</button>
      </div>
    </div>
  );
}

function ScamModal() {
  const s = useGame();
  const d = SCAMS[s.scam!.kind];
  return (
    <div className="modal-wrap">
      <div className="modal scam">
        <div className="eyebrow">Новое сообщение</div>
        <h3>{d.title}</h3>
        <p className="scam-text">{d.text}</p>
        <div className="row-gap">
          <button className="btn btn-ghost grow" onClick={() => { game.resolveScam(true); sfx.error(); }}>{d.accept}</button>
          <button className="btn btn-accent grow" onClick={() => { game.resolveScam(false); sfx.reward(); }}>{d.reject}</button>
        </div>
      </div>
    </div>
  );
}

function Settings({ onClose }: { onClose: () => void }) {
  const s = useGame();
  const [confirm, setConfirm] = useState(false);
  const hrs = Math.floor(s.stats.playSec / 3600);
  return (
    <div className="modal-wrap" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="card-head"><h3>Настройки</h3><button className="icon-btn" onClick={onClose} aria-label="Закрыть"><Icon.close /></button></div>
        <label className="toggle"><input id="sound-toggle" type="checkbox" checked={s.sound} onChange={() => game.toggleSound()} /> Звуки</label>
        <div className="away-rows">
          <div><span>Время в игре</span><b className="num">{hrs} ч {Math.floor((s.stats.playSec % 3600) / 60)} мин</b></div>
          <div><span>Тапов</span><b className="num">{s.stats.taps}</b></div>
          <div><span>Сделок</span><b className="num">{s.stats.trades}</b></div>
          <div><span>Прибыль на сделках</span><b className="num">{fmtUsd(s.stats.realized)}</b></div>
          <div><span>Лучшая сделка</span><b className="num">{fmtUsd(s.stats.bestTrade)}</b></div>
          <div><span>Пассивный доход</span><b className="num">{fmtUsd(incomePerSec(s))}/сек</b></div>
          <div><span>Мошенников распознано</span><b className="num">{s.stats.scamsRejected}</b></div>
        </div>
        <p className="muted small">Это учебная игра. Цены генерирует симулятор, они не связаны с реальным рынком. Ничто здесь не является финансовым советом.</p>
        {confirm ? (
          <div className="row-gap">
            <button className="btn btn-ghost grow" onClick={() => setConfirm(false)}>Оставить</button>
            <button className="btn btn-down grow" onClick={() => { game.reset(); onClose(); }}>Стереть прогресс</button>
          </div>
        ) : (
          <button className="btn btn-ghost" onClick={() => setConfirm(true)}>Начать заново…</button>
        )}
      </div>
    </div>
  );
}

function Toasts() {
  useGame();
  return (
    <div className="toasts" aria-live="polite">
      {game.toasts.map((t) => <div key={t.id} className={'toast toast-' + t.kind}>{t.text}</div>)}
    </div>
  );
}
