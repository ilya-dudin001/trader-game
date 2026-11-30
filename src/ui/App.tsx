import React, { useEffect, useState } from 'react';
import { game, type AwaySummary } from '../game/engine';
import { has, title, unlockLevel, UNLOCKS, xpFor } from '../game/economy';
import { CARDS, taskProgress, taskText, TUTORIAL } from '../game/events';
import { change24, COIN_IDS } from '../game/market';
import { fmtPct, fmtPrice, fmtUsd, netWorth, positionPnl } from '../game/trading';
import { Gem, Icon, Owl } from './art';
import { BaseScreen } from './BaseScreen';
import { TradeScreen } from './TradeScreen';
import { BoostsScreen, GoalsScreen, TeamScreen } from './MetaScreens';
import { useGame } from './useGame';
import { sfx } from './sound';

type Tab = 'base' | 'trade' | 'team' | 'goals' | 'boosts';

export function App() {
  const s = useGame();
  const [tab, setTab] = useState<Tab>('base');
  const [settings, setSettings] = useState(false);
  const [welcome, setWelcome] = useState(s.stats.taps === 0 && s.tutorial === 0);
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  const tabs: { id: Tab; label: string; icon: React.ReactNode; open: boolean; lockText?: string }[] = [
    { id: 'base', label: 'База', icon: <Icon.home />, open: true },
    { id: 'trade', label: 'Торговля', icon: <Icon.chart />, open: true },
    { id: 'team', label: 'Команда', icon: <Icon.bot />, open: has(s, 'team'), lockText: `Команда откроется на ${unlockLevel('team')} уровне` },
    { id: 'goals', label: 'Цели', icon: <Icon.flag />, open: true },
    { id: 'boosts', label: 'Бусты', icon: <Gem size={22} />, open: true },
  ];
  const levelUp = s.level > s.levelSeen;

  return (
    <div className="app">
      <TopBar onSettings={() => setSettings(true)} onLevel={() => setTab('goals')} />
      <GoalBar go={setTab} />
      {s.pump && tab !== 'trade' && (
        <button className="pump-banner" onClick={() => setTab('trade')}>
          <span className="pump-badge">ПАМП</span> ${s.pump.name} ×{(s.pump.price / s.pump.history[0]).toFixed(1).replace('.', ',')} — успей на вкладке «Торговля»
        </button>
      )}
      <main className="content">
        {tab === 'base' && <BaseScreen />}
        {tab === 'trade' && <TradeScreen />}
        {tab === 'team' && <TeamScreen />}
        {tab === 'goals' && <GoalsScreen />}
        {tab === 'boosts' && <BoostsScreen />}
      </main>
      <nav className="nav">
        {tabs.map((t) => (
          <button key={t.id} className={'nav-btn' + (tab === t.id ? ' on' : '') + (t.open ? '' : ' locked')}
            onClick={() => (t.open ? setTab(t.id) : game.toast(t.lockText!, 'info'))}>
            {t.open ? t.icon : <Icon.lock size={22} />}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {welcome && <Welcome onClose={() => setWelcome(false)} />}
      {!welcome && levelUp && <LevelUp />}
      {!welcome && !levelUp && game.away && <AwayModal a={game.away} />}
      {!welcome && !levelUp && !game.away && game.cardResult && <CardResult />}
      {!welcome && !levelUp && !game.away && !game.cardResult && s.card !== null && <CardModal />}
      {settings && <Settings onClose={() => setSettings(false)} />}
      <Toasts />
    </div>
  );
}

function TopBar({ onSettings, onLevel }: { onSettings: () => void; onLevel: () => void }) {
  const s = useGame();
  const worth = netWorth(s);
  const open = s.positions.reduce((a, p) => a + positionPnl(s, p), 0);
  return (
    <header className="top">
      <div className="top-row">
        <div className="brand"><Owl size={26} blink={false} /><b>OWLEX</b></div>
        <div className="top-pills">
          <span className="pill num" title="Свободные деньги">{fmtUsd(s.cash)}</span>
          <span className="pill pill-gem num" title="Алмазы"><Gem size={13} />{s.gems}</span>
          <button className="icon-btn" onClick={onSettings} aria-label="Настройки"><Icon.gear /></button>
        </div>
      </div>
      <div className="top-row equity">
        <div>
          <span className="label">Капитал</span>
          <b className="worth num">{fmtUsd(worth)}</b>
          {s.positions.length > 0 && <span className={'num upnl ' + (open >= 0 ? 'up' : 'down')}> {open >= 0 ? '+' : ''}{fmtUsd(open)}</span>}
        </div>
        <button className="lvl" onClick={onLevel} title={title(s.level)}>
          <span className="lvl-num num">{s.level}</span>
          <span className="lvl-info">
            <span>{title(s.level)}</span>
            <span className="bar thin"><i style={{ width: `${(s.xp / xpFor(s.level)) * 100}%` }} /></span>
          </span>
        </button>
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

/** Совет Совы: сначала первые шаги, потом ближайшее задание смены. */
function GoalBar({ go }: { go: (t: Tab) => void }) {
  const s = useGame();
  const step = TUTORIAL[s.tutorial];
  let text: string;
  let pct = 0;
  let ready = false;
  let target: Tab = 'goals';
  if (step) {
    text = step.text;
    target = s.tutorial === 2 || s.tutorial === 3 ? 'trade' : s.tutorial === 4 ? 'goals' : 'base';
    pct = s.tutorial === 0 ? Math.min(1, s.stats.taps / 15) : 0;
  } else {
    const t = s.tasks.find((x) => !x.claimed && taskProgress(s, x) >= x.n) ?? s.tasks.find((x) => !x.claimed);
    if (!t) return null;
    text = taskText(t);
    pct = Math.max(0, taskProgress(s, t)) / t.n;
    ready = pct >= 1;
  }
  return (
    <button className={'questbar' + (ready ? ' ready' : '')} onClick={() => go(target)}>
      <span className="qb-owl"><Owl size={30} blink={false} /></span>
      <span className="grow">
        <span className="qb-ch">{step ? `Первые шаги · ${s.tutorial + 1} из ${TUTORIAL.length}` : 'Задание смены'}</span>
        <span className="qb-text">{text}</span>
        <span className="bar thin"><i style={{ width: `${Math.min(1, pct) * 100}%` }} /></span>
      </span>
      {ready && <span className="qb-claim">Забрать</span>}
    </button>
  );
}

function Welcome({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-wrap">
      <div className="modal">
        <div className="lesson-body">
          <div className="owl-side"><Owl size={76} /></div>
          <div className="bubble">
            <h3>Добро пожаловать на OWLEX!</h3>
            <p>Я Сова, хозяйка этой биржи. Ты — хомяк с большими планами. Подрабатывай, торгуй, лови пампы, собирай команду и обгони всех в рейтинге.</p>
          </div>
        </div>
        <button className="btn btn-accent btn-big" onClick={onClose}>Поехали!</button>
      </div>
    </div>
  );
}

function LevelUp() {
  const s = useGame();
  const got = UNLOCKS.filter((u) => u.level > s.levelSeen && u.level <= s.level);
  const gems = Array.from({ length: s.level - s.levelSeen }, (_, i) => 3 + s.levelSeen + i + 1).reduce((a, b) => a + b, 0);
  return (
    <div className="modal-wrap">
      <div className="modal levelup">
        <div className="lvl-big num">{s.level}</div>
        <h3 className="center">Новый уровень: {title(s.level)}</h3>
        <div className="center muted">Награда: +{gems} <Gem size={13} /> и +3% к пассивному доходу</div>
        {got.length > 0 && (
          <div className="unlocks">
            {got.map((u) => <div key={u.key} className="unlock"><Icon.check size={14} /> {u.text}</div>)}
          </div>
        )}
        <button className="btn btn-accent btn-big" onClick={() => { game.seeLevel(); sfx.reward(); }}>Отлично!</button>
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
            <p>Тебя не было {h ? `${h} ч ` : ''}{m} мин. Вот что произошло.</p>
          </div>
        </div>
        <div className="away-rows">
          <div><span>Пассивный доход</span><b className="num up">+{fmtUsd(a.income)}</b></div>
          {a.teamDelta !== 0 && <div><span>Команда заработала</span><b className={'num ' + (a.teamDelta >= 0 ? 'up' : 'down')}>{a.teamDelta >= 0 ? '+' : ''}{fmtUsd(a.teamDelta)}</b></div>}
          {a.liqs > 0 && <div><span>Ликвидаций</span><b className="num down">{a.liqs}</b></div>}
          <div><span>Капитал</span><b className={'num ' + (delta >= 0 ? 'up' : 'down')}>{fmtUsd(a.worthAfter)} ({fmtPct(a.worthBefore ? delta / a.worthBefore : 0)})</b></div>
        </div>
        {a.capped && <p className="muted small">Прогресс без игры копится до 8 часов.</p>}
        <button className="btn btn-accent btn-big" onClick={() => game.dismissAway()}>Забрать</button>
      </div>
    </div>
  );
}

function CardModal() {
  const s = useGame();
  const c = CARDS[s.card!];
  return (
    <div className="modal-wrap">
      <div className="modal event">
        <div className="eyebrow">Событие</div>
        <h3>{c.title}</h3>
        <p className="scam-text">{c.text}</p>
        <div className="choices">
          {c.choices.map((ch, i) => (
            <button key={i} className="btn btn-ghost choice" onClick={() => { game.chooseCard(i); sfx.tap(); }}>
              <b>{ch.label}</b>{ch.hint && <span>{ch.hint}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function CardResult() {
  const r = game.cardResult!;
  return (
    <div className="modal-wrap">
      <div className={'modal event ' + (r.good ? 'good' : 'bad')}>
        <div className="eyebrow">{r.good ? 'Удача' : 'Не повезло'}</div>
        <p className="result-text">{r.text}</p>
        <button className="btn btn-accent btn-big" onClick={() => { game.dismissCardResult(); (r.good ? sfx.reward : sfx.error)(); }}>Дальше</button>
      </div>
    </div>
  );
}

function Settings({ onClose }: { onClose: () => void }) {
  const s = useGame();
  const [confirm, setConfirm] = useState(false);
  const st = s.stats;
  const hrs = Math.floor(st.playSec / 3600);
  return (
    <div className="modal-wrap" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="card-head"><h3>Настройки и статистика</h3><button className="icon-btn" onClick={onClose} aria-label="Закрыть"><Icon.close /></button></div>
        <label className="toggle"><input id="sound-toggle" type="checkbox" checked={s.sound} onChange={() => game.toggleSound()} /> Звуки</label>
        <div className="away-rows">
          <div><span>Время в игре</span><b className="num">{hrs} ч {Math.floor((st.playSec % 3600) / 60)} мин</b></div>
          <div><span>Сделок / в плюс</span><b className="num">{st.trades} / {st.wins}</b></div>
          <div><span>Лучшая сделка</span><b className="num">{fmtUsd(st.bestTrade)}</b></div>
          <div><span>Ликвидаций</span><b className="num">{st.liqs}</b></div>
          <div><span>Лучшая серия в «Прогнозе»</span><b className="num">{st.predBestStreak}</b></div>
          <div><span>Пампов с прибылью</span><b className="num">{st.pumpsWon} из {st.pumpsJoined}</b></div>
          <div><span>Тапов</span><b className="num">{st.taps}</b></div>
          <div><span>Алмазов заработано</span><b className="num">{st.gemsEarned}</b></div>
        </div>
        <p className="muted small">Игра. Цены генерирует симулятор и не связаны с реальным рынком.</p>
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
