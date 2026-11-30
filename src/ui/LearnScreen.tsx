import React, { useState } from 'react';
import { game } from '../game/engine';
import { SKILLS } from '../game/economy';
import { CHAPTERS, GLOSSARY, NEXT_CHAPTER_TEASER, unlockedTerms, type QuizQ } from '../game/chapters';
import { fmtUsd } from '../game/trading';
import { Icon } from './art';
import { useGame } from './useGame';
import { sfx } from './sound';

export function LearnScreen({ onReread }: { onReread: (i: number) => void }) {
  const s = useGame();
  const [tab, setTab] = useState<'ch' | 'skills' | 'terms'>('ch');
  return (
    <div className="screen">
      <div className="seg seg-wide">
        <button className={tab === 'ch' ? 'on' : ''} onClick={() => setTab('ch')}>Главы</button>
        {s.features.skills && <button className={tab === 'skills' ? 'on' : ''} onClick={() => setTab('skills')}>Навыки</button>}
        <button className={tab === 'terms' ? 'on' : ''} onClick={() => setTab('terms')}>Словарь</button>
      </div>
      {tab === 'ch' && <Chapters onReread={onReread} />}
      {tab === 'skills' && <Skills />}
      {tab === 'terms' && <Terms />}
    </div>
  );
}

export function QuestList() {
  const s = useGame();
  const ch = CHAPTERS[s.chapter];
  return (
    <div className="quests">
      {ch.quests.map((q) => {
        const [v, t] = q.progress(s);
        const done = v >= t;
        const claimed = s.claimed[q.id];
        return (
          <div key={q.id} className={'quest' + (claimed ? ' claimed' : '')}>
            <div className="grow">
              <div className="q-text">{claimed && <Icon.check size={14} />} {q.text}</div>
              {!claimed && (
                <div className="bar"><i style={{ width: `${(v / t) * 100}%` }} /><span>{q.money ? `${fmtUsd(v)} / ${fmtUsd(t)}` : `${Math.floor(v)} / ${t}`}</span></div>
              )}
            </div>
            {!claimed && (
              <button className="btn btn-gold" disabled={!done} onClick={() => { game.claim(q.id); sfx.reward(); }}>
                +{q.know}<Icon.brain size={14} />{q.cash ? ` +$${q.cash}` : ''}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Quiz({ qs }: { qs: QuizQ[] }) {
  const s = useGame();
  return (
    <div className="quiz">
      {qs.map((q) => {
        const ans = s.quiz[q.id];
        return (
          <div key={q.id} className="quiz-q">
            <div className="q">{q.q}</div>
            <div className="opts">
              {q.options.map((o, i) => {
                const cls = ans === undefined ? '' : i === q.correct ? ' right' : i === ans ? ' wrong' : ' dim';
                return (
                  <button key={i} className={'opt' + cls} disabled={ans !== undefined} onClick={() => { game.answer(q.id, i); (i === q.correct ? sfx.reward : sfx.error)(); }}>{o}</button>
                );
              })}
            </div>
            {ans !== undefined && <div className={'why ' + (ans === q.correct ? 'up' : 'down')}>{ans === q.correct ? 'Верно, +5 знаний. ' : 'Не совсем. '}<span>{q.why}</span></div>}
          </div>
        );
      })}
    </div>
  );
}

function Chapters({ onReread }: { onReread: (i: number) => void }) {
  const s = useGame();
  return (
    <div className="chapters">
      {CHAPTERS.map((ch, i) => {
        const state = i < s.chapter ? 'done' : i === s.chapter ? 'now' : 'locked';
        return (
          <div key={i} className={'card chapter ' + state}>
            <div className="ch-head">
              <div className="ch-num">{state === 'done' ? <Icon.check size={18} /> : state === 'locked' ? <Icon.lock /> : i + 1}</div>
              <div className="grow">
                <div className="title">{ch.title}</div>
                <div className="sub">{ch.subtitle}</div>
              </div>
              {state !== 'locked' && <button className="btn btn-ghost" onClick={() => onReread(i)}>Урок</button>}
            </div>
            {state === 'now' && (
              <>
                <QuestList />
                <div className="eyebrow">Проверь себя</div>
                <Quiz qs={ch.quiz} />
              </>
            )}
            {state === 'done' && <details><summary>Ответы на квиз</summary><Quiz qs={ch.quiz} /></details>}
          </div>
        );
      })}
      <div className="card chapter locked">
        <div className="ch-head">
          <div className="ch-num"><Icon.lock /></div>
          <div className="grow"><div className="title">{NEXT_CHAPTER_TEASER.title}</div><div className="sub">{NEXT_CHAPTER_TEASER.subtitle}</div></div>
        </div>
      </div>
    </div>
  );
}

function Skills() {
  const s = useGame();
  return (
    <div className="list">
      <p className="muted small">Знания дают за задания, квизы и пойманных мошенников. У тебя: <b>{s.knowledge}</b></p>
      {SKILLS.map((d) => {
        const owned = !!s.skills[d.id];
        const blocked = d.req && !s.skills[d.req];
        return (
          <div key={d.id} className={'item' + (owned ? ' owned' : '') + (blocked ? ' locked' : '')}>
            <div className="item-ico">{owned ? <Icon.check /> : <Icon.brain />}</div>
            <div className="grow">
              <div className="title">{d.name}</div>
              <div className="sub">{d.desc}{blocked ? ` · нужен «${SKILLS.find((x) => x.id === d.req)!.name}»` : ''}</div>
            </div>
            {!owned && (
              <button className="btn btn-gold" disabled={!!blocked || s.knowledge < d.cost} onClick={() => { if (game.buySkill(d.id)) sfx.reward(); }}>
                {d.cost}<Icon.brain size={14} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Terms() {
  const s = useGame();
  const open = unlockedTerms(s);
  const all = Object.entries(GLOSSARY);
  return (
    <div className="terms">
      <p className="muted small">Открыто {open.size} из {all.length}. Новые термины появляются с уроками.</p>
      <div className="term-grid">
        {all.map(([id, t]) => open.has(id) ? (
          <div key={id} className="term"><b>{t.term}</b><span>{t.text}</span></div>
        ) : (
          <div key={id} className="term locked"><Icon.lock /><span>???</span></div>
        ))}
      </div>
    </div>
  );
}
