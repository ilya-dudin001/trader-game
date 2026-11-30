import React, { useRef, useState } from 'react';
import { game } from '../game/engine';
import { BASES, incomePerSec, ITEMS, itemCost, milestoneMult, nextMilestone, reputation, tapValue } from '../game/economy';
import { CHAPTERS, unlockedChapter } from '../game/chapters';
import { fmtUsd } from '../game/trading';
import { useGame } from './useGame';
import { Scene } from './Scene';
import { sfx } from './sound';

interface Pop { id: number; x: number; y: number; text: string }
let popId = 0;

export function BaseScreen() {
  const s = useGame();
  const [pops, setPops] = useState<Pop[]>([]);
  const [typing, setTyping] = useState(false);
  const [mult, setMult] = useState<1 | 10>(1);
  const tRef = useRef<number>();
  const ips = incomePerSec(s);

  const onTap = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const v = game.tap();
    sfx.tap();
    const p = { id: ++popId, x: e.clientX - r.left + (Math.random() - 0.5) * 40, y: e.clientY - r.top - Math.random() * 20, text: '+' + fmtUsd(v) };
    setPops((arr) => [...arr.slice(-8), p]);
    setTimeout(() => setPops((arr) => arr.filter((x) => x.id !== p.id)), 900);
    setTyping(true);
    window.clearTimeout(tRef.current);
    tRef.current = window.setTimeout(() => setTyping(false), 180);
  };

  const next = BASES[s.baseLevel + 1];
  const moveLocked = next && unlockedChapter(s) < next.chapter;

  return (
    <div className="screen base-grid">
      <div className="base-col">
      <div className="scene" onPointerDown={onTap} role="button" aria-label="Работать: тап приносит деньги">
        <Scene s={s} typing={typing} />
        {pops.map((p) => (
          <span key={p.id} className="pop" style={{ left: p.x, top: p.y }}>{p.text}</span>
        ))}
        {s.stats.taps < 5 && <div className="tap-hint">Тапай по комнате — это подработка</div>}
        <div className="scene-label">{BASES[s.baseLevel].name}</div>
      </div>

      <div className="income-row">
        <div><span className="label">За тап</span><b className="num">{fmtUsd(tapValue(s))}</b></div>
        <div><span className="label">Пассивно</span><b className="num">{fmtUsd(ips)}/с</b></div>
        <div title="Растёт от прибыли на сделках и ботах. Умножает доход блога, курсов, консалтинга и подкаста."><span className="label">Репутация</span><b className="num">×{reputation(s).toFixed(2).replace('.', ',')}</b></div>
      </div>

      {next && (
        <div className="card move-card">
          <div className="grow">
            <div className="eyebrow">Переезд</div>
            <div className="title">{next.name}</div>
            <div className="sub">
              {moveLocked
                ? next.chapter >= CHAPTERS.length ? 'Откроется после всех глав обучения' : `Откроется в главе ${next.chapter + 1} «${CHAPTERS[next.chapter].title}»`
                : `Доход ×${next.mult}, слотов для ботов: ${next.slots}, новые улучшения`}
            </div>
          </div>
          <button className="btn btn-accent" disabled={moveLocked || s.cash < next.cost} onClick={() => { if (game.upgradeBase()) sfx.reward(); }}>
            {fmtUsd(next.cost)}
          </button>
        </div>
      )}
      </div>

      <div className="base-col">
      <div className="section-head">
        <h2>Улучшения</h2>
        <div className="seg">
          <button className={mult === 1 ? 'on' : ''} onClick={() => setMult(1)}>×1</button>
          <button className={mult === 10 ? 'on' : ''} onClick={() => setMult(10)}>×10</button>
        </div>
      </div>
      <div className="list">
        {ITEMS.map((d) => {
          const lvl = s.items[d.id] ?? 0;
          const locked = d.baseReq > s.baseLevel;
          const cost = itemCost(d, lvl, mult);
          const ms = nextMilestone(lvl);
          const m = milestoneMult(lvl);
          const out = d.tap ? `+${fmtUsd(d.tap * m * BASES[s.baseLevel].mult)} за тап` : `${fmtUsd((d.ips ?? 0) * m * BASES[s.baseLevel].mult)}/сек за уровень`;
          if (locked) {
            return (
              <div key={d.id} className="item locked">
                <div className="item-ico">?</div>
                <div className="grow"><div className="title">{d.name}</div><div className="sub">Откроется после переезда: {BASES[d.baseReq].name}</div></div>
              </div>
            );
          }
          return (
            <div key={d.id} className="item">
              <div className="item-ico">{lvl}</div>
              <div className="grow">
                <div className="title">{d.name}{m > 1 && <span className="chip">×{m}</span>}</div>
                <div className="sub">{d.desc} · {out}</div>
                {ms && <div className="ms"><i style={{ width: `${(lvl / ms) * 100}%` }} /><span>до ×{m * 2}: {lvl}/{ms}</span></div>}
              </div>
              <button className="btn btn-buy" disabled={s.cash < cost} onClick={() => { if (game.buyItem(d.id, mult)) sfx.buy(); }}>
                {fmtUsd(cost)}
              </button>
            </div>
          );
        })}
      </div>
    </div>
    </div>
  );
}
