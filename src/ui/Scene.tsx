import React from 'react';
import type { GameState } from '../game/state';
import { Hamster, Owl } from './art';

const ROOMS = [
  { wall: '#DCE4F8', wall2: '#CBD5F2', floor: '#C9B8A6', sky: '#9FC3F0' },
  { wall: '#FBE3D3', wall2: '#F4D2BD', floor: '#C79F7E', sky: '#A8D3F5' },
  { wall: '#D5F0E5', wall2: '#BFE6D6', floor: '#B8A893', sky: '#B3E0F7' },
  { wall: '#E6DEF8', wall2: '#D5C9F1', floor: '#9F8FB5', sky: '#8DB5EE' },
  { wall: '#2E3357', wall2: '#262A4A', floor: '#4B4470', sky: '#F7A98B' },
];

function Spark({ pts, x, y, w, h }: { pts: number[]; x: number; y: number; w: number; h: number }) {
  if (pts.length < 2) return null;
  const min = Math.min(...pts), max = Math.max(...pts);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(x + (i / (pts.length - 1)) * w).toFixed(1)} ${(y + h - ((p - min) / (max - min || 1)) * h).toFixed(1)}`).join(' ');
  const up = pts[pts.length - 1] >= pts[0];
  return <path d={d} fill="none" stroke={up ? '#4ED69E' : '#FF8593'} strokeWidth="1.6" strokeLinejoin="round" />;
}

export function Scene({ s, typing }: { s: GameState; typing: boolean }) {
  const r = ROOMS[s.baseLevel];
  const it = (id: string) => (s.items[id] ?? 0) > 0;
  const btc = s.market.coins.BTC.candles.slice(-30).map((c) => c.c);
  const bots = Math.min(s.bots.length, 6);
  return (
    <svg viewBox="0 0 360 220" className="scene-svg" role="img" aria-label={`Твоя база: хомяк за рабочим столом`}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={r.sky} />
          <stop offset="1" stopColor={s.baseLevel === 4 ? '#FCD5A5' : '#E9F4FF'} />
        </linearGradient>
      </defs>
      {/* стена и пол */}
      <rect width="360" height="220" fill={r.wall} />
      <rect y="150" width="360" height="70" fill={r.floor} />
      <rect y="148" width="360" height="4" fill={r.wall2} />

      {/* окно */}
      {s.baseLevel < 2 && (
        <g>
          <rect x="232" y="26" width="92" height="74" rx="10" fill="#fff" />
          <rect x="237" y="31" width="82" height="64" rx="7" fill="url(#sky)" />
          <circle cx="300" cy="50" r="9" fill="#FFE9A8" />
          <path d="M237 82q20-14 40-4t42-6v23h-82z" fill="#BFE3C8" />
          <path d="M278 31v64M237 63h82" stroke="#fff" strokeWidth="3" />
        </g>
      )}
      {s.baseLevel >= 2 && (
        <g>
          <rect x="150" y="16" width="200" height="110" rx="8" fill="#fff" opacity=".9" />
          <rect x="155" y="21" width="190" height="100" rx="5" fill="url(#sky)" />
          {s.baseLevel >= 3 && (
            <g fill={s.baseLevel === 4 ? '#6B5B95' : '#A9B6DD'}>
              <rect x="160" y="70" width="18" height="51" /><rect x="182" y="55" width="22" height="66" /><rect x="208" y="78" width="14" height="43" />
              <rect x="226" y="45" width="20" height="76" /><rect x="250" y="66" width="24" height="55" /><rect x="278" y="58" width="16" height="63" />
              <rect x="298" y="74" width="22" height="47" /><rect x="324" y="62" width="18" height="59" />
            </g>
          )}
          {s.baseLevel === 2 && <path d="M155 95q40-20 80-6t110-8v40H155z" fill="#BFE3C8" />}
          {s.baseLevel === 4 && <circle cx="300" cy="44" r="14" fill="#FFE1A8" opacity=".9" />}
          <path d="M218 21v100M282 21v100" stroke="#fff" strokeWidth="3" />
        </g>
      )}

      {/* сова на полке */}
      <rect x="40" y="58" width="78" height="6" rx="3" fill={r.wall2} />
      <g transform="translate(46 14) scale(.48)"><Owl size={100} /></g>

      {/* постер или доска */}
      {it('course') ? (
        <g>
          <rect x="84" y="78" width="70" height="46" rx="5" fill="#fff" stroke={r.wall2} strokeWidth="3" />
          <path d="M92 114l12-10 10 6 12-16 14 6" stroke="#6C7CF5" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : (
        <g transform="rotate(-4 96 96)">
          <rect x="78" y="78" width="40" height="36" rx="4" fill="#FFF4E0" />
          <text x="98" y="100" textAnchor="middle" fontFamily="Fredoka, sans-serif" fontSize="11" fontWeight="700" fill="#E8913A">HODL</text>
        </g>
      )}

      {/* книжный шкаф */}
      {it('consult') && (
        <g>
          <rect x="6" y="70" width="48" height="82" rx="4" fill="#B98C6A" />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <rect x="10" y={76 + i * 25} width="40" height="21" fill="#8E6A50" />
              <rect x="12" y={80 + i * 25} width="6" height="17" fill="#F7B267" /><rect x="19" y={78 + i * 25} width="5" height="19" fill="#8C9EFF" />
              <rect x="25" y={81 + i * 25} width="7" height="16" fill="#6FD3B8" /><rect x="33" y={79 + i * 25} width="5" height="18" fill="#F06C7B" />
            </g>
          ))}
        </g>
      )}
      {/* кровать в общаге */}
      {s.baseLevel === 0 && !it('consult') && (
        <g><rect x="-10" y="120" width="70" height="40" rx="8" fill="#AFC0EC" /><rect x="-10" y="112" width="34" height="16" rx="7" fill="#fff" /></g>
      )}
      {/* растение */}
      {s.baseLevel >= 1 && (
        <g transform="translate(330 150)">
          <path d="M-12 0h24l-4 22h-16z" fill="#E59A73" />
          <path d="M0 0c-2-16-14-18-18-28 10 2 16 10 18 20 1-14 6-22 16-26-2 12-8 18-16 34z" fill="#6FC59C" />
        </g>
      )}
      {/* кольцевая лампа блогера */}
      {it('blog') && (
        <g>
          <path d="M296 160V96" stroke="#5B5F7A" strokeWidth="3" />
          <circle cx="296" cy="88" r="16" fill="none" stroke="#FFF2C9" strokeWidth="6" />
          <path d="M286 160l10-12 10 12" stroke="#5B5F7A" strokeWidth="3" fill="none" />
        </g>
      )}

      {/* хомяк за столом */}
      <Hamster x={180} y={112} typing={typing} />

      {/* стол */}
      <rect x="92" y="138" width="190" height="10" rx="4" fill="#E7B98F" />
      <rect x="102" y="148" width="8" height="44" rx="3" fill="#D29F74" />
      <rect x="264" y="148" width="8" height="44" rx="3" fill="#D29F74" />

      {/* монитор с живым графиком BTC */}
      {s.features.exchange && (
        <g>
          <rect x="216" y="92" width="58" height="40" rx="5" fill="#2B2D42" />
          <rect x="219" y="95" width="52" height="34" rx="3" fill="#1E2033" />
          <Spark pts={btc} x={222} y={99} w={46} h={26} />
          <rect x="241" y="132" width="8" height="6" fill="#5B5F7A" />
        </g>
      )}
      {/* ноутбук */}
      {it('laptop') ? (
        <g>
          <path d="M150 138l6-24h48l6 24z" fill="#C8CEE6" />
          <path d="M160 116h40l-4 18h-32z" fill="#E7ECFF" />
          <circle cx="180" cy="124" r="3" fill="#B7C0E8" />
        </g>
      ) : (
        <g><rect x="160" y="132" width="40" height="6" rx="1" fill="#fff" /><rect x="164" y="130" width="32" height="3" fill="#F2F4FB" /></g>
      )}
      {/* кружка */}
      {it('freelance') && (
        <g>
          <rect x="120" y="124" width="14" height="14" rx="3" fill="#F06C7B" />
          <path d="M134 128q6 0 6 4t-6 4" stroke="#F06C7B" strokeWidth="2.4" fill="none" />
          <path d="M124 118q2-4 0-7M130 118q2-4 0-7" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" className="steam" />
        </g>
      )}
      {/* микрофон */}
      {it('podcast') && (
        <g><rect x="256" y="132" width="16" height="6" rx="2" fill="#5B5F7A" /><path d="M264 132v-12" stroke="#5B5F7A" strokeWidth="2.4" /><rect x="258" y="108" width="12" height="16" rx="6" fill="#8A8FB0" /></g>
      )}

      {/* боты на полу */}
      {Array.from({ length: bots }).map((_, i) => (
        <g key={i} transform={`translate(${196 + i * 22} 206)`}><g className="mini-bot" style={{ animationDelay: `${i * 0.3}s` }}>
          <rect x="-9" y="-16" width="18" height="15" rx="5" fill="#A8B4FF" />
          <circle cx="-4" cy="-9" r="2" fill="#2B2D42" /><circle cx="4" cy="-9" r="2" fill="#2B2D42" />
          <path d="M0 -16v-5" stroke="#A8B4FF" strokeWidth="2" /><circle cx="0" cy="-22" r="2" fill="#F7B267" />
          <rect x="-7" y="-1" width="14" height="4" rx="2" fill="#7F8CF0" />
        </g></g>
      ))}
    </svg>
  );
}
