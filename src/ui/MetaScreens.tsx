import React, { useState } from 'react';
import { game } from '../game/engine';
import { BASES, BOOSTS, has, title, unlockLevel, UNLOCKS, xpFor } from '../game/economy';
import { expectedHourly, hireCost, MAX_TRAINER_LEVEL, STYLES, teamSlots, trainCost } from '../game/team';
import { rankOf, TASK_TICKS, taskMoney, taskProgress, taskText } from '../game/events';
import { fmtPct, fmtUsd } from '../game/trading';
import { Animal, Gem, Icon } from './art';
import { useGame } from './useGame';
import { sfx } from './sound';

const Stars = ({ n }: { n: number }) => (
  <span className="stars" aria-label={`${n} из 5`}>{'★'.repeat(n)}<i>{'★'.repeat(5 - n)}</i></span>
);

function Mini({ pts }: { pts: number[] }) {
  if (pts.length < 2) return <span className="muted small">график появится скоро</span>;
  const w = 120, h = 30;
  const max = Math.max(...pts), min = Math.min(...pts);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * w).toFixed(1)} ${(h - 2 - ((p - min) / (max - min || 1)) * (h - 4)).toFixed(1)}`).join(' ');
  const up = pts[pts.length - 1] >= pts[0];
  return <svg viewBox={`0 0 ${w} ${h}`} className="mini-spark" preserveAspectRatio="none"><path d={d} fill="none" stroke={up ? 'var(--up)' : 'var(--down)'} strokeWidth="1.6" /></svg>;
}

// ---------- команда ----------
export function TeamScreen() {
  const s = useGame();
  const slots = teamSlots(s);
  const total = s.hires.reduce((a, h) => a + h.capital - h.deposit, 0);
  return (
    <div className="screen">
      <div className="card bots-summary">
        <div><span className="label">Места</span><b className="num">{s.hires.length} / {slots}</b></div>
        <div><span className="label">Прибыль команды</span><b className={'num ' + (total >= 0 ? 'up' : 'down')}>{total >= 0 ? '+' : ''}{fmtUsd(total)}</b></div>
      </div>
      {s.hires.length === 0 && <p className="empty card">Трейдеры торгуют выданным капиталом сами, даже когда игра закрыта. Найми первого из кандидатов ниже.</p>}
      {s.hires.map((h) => <HireCard key={h.id} id={h.id} />)}

      <div className="section-head">
        <h2>Кандидаты</h2>
        <button className="btn btn-ghost btn-xs" onClick={() => game.refreshCandidates()}>Обновить · 3 <Gem size={11} /></button>
      </div>
      <div className="list">
        {s.candidates.map((c, i) => {
          const st = STYLES[c.style];
          const cost = hireCost(s, c.stars);
          return (
            <div key={i} className="item">
              <Animal kind={c.animal} size={40} />
              <div className="grow">
                <div className="title">{c.name}</div>
                <div className="sub"><Stars n={c.stars} /> · {st.name}: {st.desc.toLowerCase()}</div>
              </div>
              <button className="btn btn-buy" disabled={s.cash < cost || s.hires.length >= slots} onClick={() => { if (game.hire(i)) sfx.reward(); }}>{fmtUsd(cost)}</button>
            </div>
          );
        })}
      </div>
      {s.hires.length >= slots && <p className="muted small">Все места заняты. {BASES[s.baseLevel + 1] ? `После переезда в «${BASES[s.baseLevel + 1].name}» мест станет ${BASES[s.baseLevel + 1].slots}.` : ''}</p>}
    </div>
  );
}

function HireCard({ id }: { id: number }) {
  const s = useGame();
  const h = s.hires.find((x) => x.id === id)!;
  const [confirm, setConfirm] = useState(false);
  const st = STYLES[h.style];
  const pnl = h.capital - h.deposit;
  const cost = trainCost(h);
  const amt = Math.floor(s.cash * 0.5 * 100) / 100;
  return (
    <div className="card bot-card">
      <div className="bot-top">
        <Animal kind={h.animal} size={44} />
        <div className="grow">
          <div className="title">{h.name} <span className="chip">ур. {h.level}</span></div>
          <div className="sub"><Stars n={h.stars} /> · {st.name} · ~{fmtPct(expectedHourly(h), 1)}/ч</div>
        </div>
        <div className="right">
          <div className="num"><b>{fmtUsd(h.capital)}</b></div>
          <div className={'num small ' + (pnl >= 0 ? 'up' : 'down')}>{pnl >= 0 ? '+' : ''}{fmtUsd(pnl)}</div>
        </div>
      </div>
      <Mini pts={h.history} />
      <div className="btn-grid">
        <button className="btn btn-up" disabled={amt < 1} onClick={() => game.fund(h.id, amt)}>Дать {fmtUsd(amt)}</button>
        <button className="btn btn-ghost" disabled={h.capital <= 0} onClick={() => { game.fund(h.id, -h.capital); sfx.sell(); }}>Забрать всё</button>
        <button className="btn btn-gold" disabled={h.level >= MAX_TRAINER_LEVEL || s.cash < cost} onClick={() => { if (game.train(h.id)) sfx.reward(); }}>
          {h.level >= MAX_TRAINER_LEVEL ? 'Макс. уровень' : `Обучить · ${fmtUsd(cost)}`}
        </button>
        {confirm
          ? <button className="btn btn-down" onClick={() => game.fire(h.id)}>Точно уволить?</button>
          : <button className="btn btn-ghost" onClick={() => setConfirm(true)}>Уволить</button>}
      </div>
    </div>
  );
}

// ---------- цели: задания, уровень, рейтинг ----------
export function GoalsScreen() {
  const s = useGame();
  const left = Math.max(0, TASK_TICKS - (s.market.tick - s.tasksAt));
  const { rank, total, list, w } = rankOf(s);
  const rows = [...list.map((n) => ({ name: n.name, worth: n.worth, me: false })), { name: 'Ты', worth: w, me: true }]
    .sort((a, b) => b.worth - a.worth);
  const meIdx = rows.findIndex((r) => r.me);
  const around = rows.map((r, i) => ({ ...r, place: i + 1 })).filter((_, i) => i < 3 || Math.abs(i - meIdx) <= 2);
  const next = UNLOCKS.filter((u) => u.level > s.level).slice(0, 3);

  return (
    <div className="screen">
      <div className="card level-card">
        <div className="lvl-badge num">{s.level}</div>
        <div className="grow">
          <div className="title">{title(s.level)}</div>
          <div className="bar"><i style={{ width: `${(s.xp / xpFor(s.level)) * 100}%` }} /><span>{s.xp} / {xpFor(s.level)} опыта</span></div>
          {next.length > 0 && <div className="sub">Дальше: {next.map((u) => `${u.text} (ур. ${u.level})`).join(', ')}</div>}
        </div>
      </div>

      <div className="section-head">
        <h2>Задания смены</h2>
        <span className="muted small num">новые через {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
      </div>
      <div className="quests">
        {s.tasks.map((t) => {
          const v = taskProgress(s, t);
          const done = v >= t.n;
          return (
            <div key={t.id} className={'quest' + (t.claimed ? ' claimed' : '')}>
              <div className="grow">
                <div className="q-text">{t.claimed && <Icon.check size={14} />} {taskText(t)}</div>
                {!t.claimed && <div className="bar"><i style={{ width: `${(v / t.n) * 100}%` }} /><span>{taskMoney(t) ? `${fmtUsd(Math.max(0, v))} / ${fmtUsd(t.n)}` : `${Math.max(0, v)} / ${t.n}`}</span></div>}
              </div>
              {!t.claimed && (
                <button className="btn btn-gold" disabled={!done} onClick={() => { game.claimTask(t.id); sfx.reward(); }}>
                  +{t.gems}<Gem size={13} />
                </button>
              )}
            </div>
          );
        })}
        <button className="btn btn-ghost btn-xs self-end" onClick={() => game.rerollTasks()}>Другие задания · 2 <Gem size={11} /></button>
      </div>

      <div className="section-head">
        <h2>Рейтинг трейдеров</h2>
        <span className="muted small">место <b className="num">{rank}</b> из {total}</span>
      </div>
      <div className="list rank">
        {around.map((r, i) => (
          <React.Fragment key={r.name}>
            {i > 0 && r.place - around[i - 1].place > 1 && <div className="item gap">…</div>}
            <div className={'item' + (r.me ? ' me' : '')}>
              <span className="place num">{r.place}</span>
              <span className="grow">{r.name}</span>
              <b className="num">{fmtUsd(r.worth)}</b>
            </div>
          </React.Fragment>
        ))}
      </div>
      <p className="muted small">Обгоняешь соперника — +2 алмаза. Соперники тоже не стоят на месте.</p>
    </div>
  );
}

// ---------- бусты ----------
export function BoostsScreen() {
  const s = useGame();
  return (
    <div className="screen">
      <div className="card bots-summary">
        <div><span className="label">Алмазы</span><b className="num gem-num"><Gem size={16} /> {s.gems}</b></div>
        <div className="sub right">Алмазы дают за задания, уровни, серии в «Прогнозе», события и обгон в рейтинге</div>
      </div>
      <div className="list">
        {BOOSTS.map((b) => {
          const left = game.boostLeft(b.id);
          return (
            <div key={b.id} className="item">
              <div className="item-ico"><Gem size={18} /></div>
              <div className="grow">
                <div className="title">{b.name}{left > 0 && <span className="chip">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}{b.id === 'shield' && s.shields > 0 && <span className="chip">есть: {s.shields}</span>}</div>
                <div className="sub">{b.desc}{b.ticks ? ` · ${b.ticks / 60} мин` : ''}</div>
              </div>
              <button className="btn btn-gold" disabled={s.gems < b.gems} onClick={() => { if (game.buyBoost(b.id)) sfx.reward(); }}>{b.gems}<Gem size={13} /></button>
            </div>
          );
        })}
      </div>
      <div className="section-head"><h2>Что открывают уровни</h2></div>
      <div className="list">
        {UNLOCKS.map((u) => (
          <div key={u.key} className={'item' + (s.level >= u.level ? ' owned' : '')}>
            <span className="place num">{u.level}</span>
            <span className="grow">{u.text}</span>
            {s.level >= u.level ? <span className="up"><Icon.check /></span> : <Icon.lock />}
          </div>
        ))}
      </div>
      {!has(s, 'team') && <p className="muted small">Команда откроется на {unlockLevel('team')} уровне.</p>}
    </div>
  );
}
