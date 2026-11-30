import React from 'react';
import type { GameState } from '../game/state';
import type { CoinId } from '../game/market';
import { Owl } from './art';

const UP = '#16C784';
const DOWN = '#F0475C';
const AMBER = '#F5B843';

/** Мини-график свечами на экране монитора. */
function Screen({ s, coin, x, y, w, h, label }: { s: GameState; coin: CoinId; x: number; y: number; w: number; h: number; label?: boolean }) {
  const cs = s.market.coins[coin].candles.slice(-Math.max(10, Math.floor(w / 4)));
  const all = [...cs, s.market.coins[coin].cur];
  const lo = Math.min(...all.map((c) => c.l));
  const hi = Math.max(...all.map((c) => c.h));
  const pad = 4;
  const top = y + (label ? 9 : 3);
  const ch = h - (label ? 12 : 6);
  const Y = (p: number) => top + (1 - (p - lo) / (hi - lo || 1)) * ch;
  const step = (w - pad * 2) / all.length;
  const last = all[all.length - 1];
  const up = last.c >= all[0].o;
  return (
    <g>
      <rect x={x - 2} y={y - 2} width={w + 4} height={h + 4} rx="3" fill="#2A3245" />
      <rect x={x} y={y} width={w} height={h} rx="2" fill="#080B12" />
      {[0.33, 0.66].map((k) => <line key={k} x1={x} x2={x + w} y1={top + ch * k} y2={top + ch * k} stroke="#141B28" strokeWidth="0.6" />)}
      {label && (
        <text x={x + 3} y={y + 7} fontSize="5" fontFamily="JetBrains Mono, monospace" fontWeight="700" fill={up ? UP : DOWN}>{coin}/USDT</text>
      )}
      {all.map((c, i) => {
        const cx = x + pad + i * step + step / 2;
        const col = c.c >= c.o ? UP : DOWN;
        return (
          <g key={i}>
            <line x1={cx} x2={cx} y1={Y(c.h)} y2={Y(c.l)} stroke={col} strokeWidth="0.5" />
            <rect x={cx - step * 0.3} y={Y(Math.max(c.o, c.c))} width={step * 0.6} height={Math.max(0.6, Math.abs(Y(c.o) - Y(c.c)))} fill={col} />
          </g>
        );
      })}
      <line x1={x} x2={x + w} y1={Y(last.c)} y2={Y(last.c)} stroke={up ? UP : DOWN} strokeWidth="0.4" strokeDasharray="1.5 1.5" />
    </g>
  );
}

/** Экран со стаканом BTC: полосы заявок продавцов и покупателей. */
function BookScreen({ s, x, y, w, h }: { s: GameState; x: number; y: number; w: number; h: number }) {
  const t = s.market.tick;
  const rows = 6;
  const rh = (h - 12) / (rows * 2);
  const bar = (i: number, k: number) => 0.25 + Math.abs(Math.sin(t * 0.7 + i * 1.9 + k)) * 0.7;
  return (
    <g>
      <rect x={x - 2} y={y - 2} width={w + 4} height={h + 4} rx="3" fill="#2A3245" />
      <rect x={x} y={y} width={w} height={h} rx="2" fill="#080B12" />
      <text x={x + 3} y={y + 7} fontSize="5" fontFamily="JetBrains Mono, monospace" fontWeight="700" fill={AMBER}>СТАКАН BTC</text>
      {Array.from({ length: rows }).map((_, i) => (
        <g key={i}>
          <rect x={x + w - 3 - (w - 6) * bar(i, 0)} y={y + 10 + i * rh} width={(w - 6) * bar(i, 0)} height={rh - 0.6} fill={DOWN} opacity=".45" />
          <rect x={x + w - 3 - (w - 6) * bar(i, 3)} y={y + 10 + (rows + i) * rh} width={(w - 6) * bar(i, 3)} height={rh - 0.6} fill={UP} opacity=".45" />
        </g>
      ))}
    </g>
  );
}

/** Хомяк со спины: смотрит в мониторы. */
function HamsterBack({ headset, typing }: { headset: boolean; typing: boolean }) {
  return (
    <g transform="translate(180 168)" className="hamster">
      <ellipse cx="0" cy="34" rx="34" ry="5" fill="#000" opacity=".35" />
      <g className={'hamster-body' + (typing ? ' typing' : '')}>
        <path d="M-30 14c0-26 13-40 30-40s30 14 30 40c0 16-13 22-30 22S-30 30-30 14z" fill="#E4AE7F" />
        <path d="M-18 24c4 6 32 6 36 0" stroke="#C98F62" strokeWidth="2" fill="none" strokeLinecap="round" />
        <circle cx="-19" cy="-24" r="9" fill="#E4AE7F" />
        <circle cx="19" cy="-24" r="9" fill="#E4AE7F" />
        <circle cx="-19" cy="-24" r="4.5" fill="#D1966C" />
        <circle cx="19" cy="-24" r="4.5" fill="#D1966C" />
        <ellipse cx="-31" cy="8" rx="5" ry="7" fill="#F2CFA8" className="paw-l" />
        <ellipse cx="31" cy="8" rx="5" ry="7" fill="#F2CFA8" className="paw-r" />
        <ellipse cx="0" cy="30" rx="5" ry="4" fill="#F2CFA8" />
        {headset && (
          <g>
            <path d="M-26 -8C-26 -36 26 -36 26 -8" stroke="#1D2433" strokeWidth="4" fill="none" />
            <rect x="-31" y="-12" width="8" height="13" rx="3" fill="#1D2433" />
            <rect x="23" y="-12" width="8" height="13" rx="3" fill="#1D2433" />
            <rect x="24.5" y="-9" width="2" height="7" rx="1" fill={AMBER} />
          </g>
        )}
      </g>
    </g>
  );
}

// Окна ночного города рассчитываются один раз (детерминированно).
const CITY = Array.from({ length: 9 }, (_, i) => {
  const h = 20 + ((i * 37) % 45);
  const lights = Array.from({ length: 10 }, (_, j) => ((i * 7 + j * 13) % 5 === 0 ? j : -1)).filter((j) => j >= 0);
  return { x: i * 7, h, lights };
});

export function Scene({ s, typing }: { s: GameState; typing: boolean }) {
  const lvl = s.baseLevel;
  const it = (id: string) => (s.items[id] ?? 0) > 0;
  const rack = it('consult');
  const bots = Math.min(s.bots.length, 4);
  const winW = lvl >= 2 ? 64 : 52;
  const led = lvl >= 3 ? AMBER : '#4C8DFF';
  const tickerText = (['BTC', 'ETH', 'SOL', 'DOGE'] as CoinId[])
    .map((c) => {
      const cm = s.market.coins[c];
      const prev = cm.candles[cm.candles.length - 12]?.c ?? cm.price;
      return `${c} ${cm.price >= 100 ? Math.round(cm.price) : cm.price.toFixed(cm.price < 1 ? 4 : 2)} ${cm.price >= prev ? '▲' : '▼'}`;
    })
    .join('   ');

  return (
    <svg viewBox="0 0 360 210" className="scene-svg" role="img" aria-label="Твоя трейдерская: хомяк смотрит в мониторы">
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#161C2C" />
          <stop offset="1" stopColor="#0D1220" />
        </linearGradient>
        <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lvl === 4 ? '#2A1F4A' : '#111A33'} />
          <stop offset="1" stopColor={lvl === 4 ? '#5A3460' : '#1D2B4D'} />
        </linearGradient>
        <filter id="glow" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="3" /></filter>
        <radialGradient id="screenlight" cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#4C8DFF" stopOpacity=".22" />
          <stop offset="1" stopColor="#4C8DFF" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="360" height="210" fill="url(#wall)" />
      {/* LED-подсветка под потолком */}
      <rect x="0" y="4" width="360" height="2" fill={led} opacity=".9" />
      <rect x="0" y="2" width="360" height="6" fill={led} opacity=".5" filter="url(#glow)" />

      {/* окно с ночным городом */}
      <g>
        <rect x="12" y="22" width={winW + 6} height="92" rx="3" fill="#232B3D" />
        <rect x="15" y="25" width={winW} height="86" rx="2" fill="url(#night)" />
        <circle cx={15 + winW - 12} cy="38" r="5" fill="#F4E7C1" opacity=".9" />
        <g>
          {CITY.map((b, i) => (
            <g key={i}>
              <rect x={15 + b.x} y={111 - b.h} width="6" height={b.h} fill="#0A1020" />
              {b.lights.map((j) => <rect key={j} x={16.5 + b.x} y={111 - b.h + 3 + j * 4} width="1.6" height="1.6" fill="#F5D27A" opacity=".8" />)}
            </g>
          ))}
        </g>
        <line x1={15 + winW / 2} x2={15 + winW / 2} y1="25" y2="111" stroke="#232B3D" strokeWidth="2" />
      </g>

      {/* LED-табло с котировками */}
      {lvl >= 3 && (
        <g>
          <rect x="214" y="44" width="80" height="14" rx="2" fill="#05070C" stroke="#2A3245" />
          <svg x="216" y="44" width="76" height="14">
            <text y="10" fontSize="7" fontFamily="JetBrains Mono, monospace" fontWeight="700" fill={AMBER} className="led-text">{tickerText}   {tickerText}</text>
          </svg>
        </g>
      )}

      {/* серверная стойка для ботов */}
      {rack && (
        <g>
          <rect x="302" y="58" width="42" height="100" rx="3" fill="#151B29" stroke="#2A3245" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <g key={i}>
              <rect x="306" y={64 + i * 15} width="34" height="11" rx="1.5" fill="#0B0F19" />
              <circle cx="311" cy={69.5 + i * 15} r="1.3" fill={i % 2 ? UP : '#4C8DFF'} className="blink" style={{ animationDelay: `${i * 0.37}s` }} />
              <rect x="316" y={68.5 + i * 15} width="20" height="2" rx="1" fill="#1E2638" />
            </g>
          ))}
        </g>
      )}

      {/* сова: на стойке или на полке */}
      {rack ? (
        <g transform="translate(301 14) scale(.44)"><Owl size={100} /></g>
      ) : (
        <g>
          <rect x="294" y="74" width="54" height="4" rx="2" fill="#232B3D" />
          <g transform="translate(299 30) scale(.44)"><Owl size={100} /></g>
        </g>
      )}

      {/* свечение мониторов */}
      <ellipse cx="180" cy="100" rx="130" ry="70" fill="url(#screenlight)" />

      {/* мониторы: их становится больше с каждым переездом */}
      {s.features.exchange || lvl > 0 ? (
        <g>
          {lvl >= 4 && <BookScreen s={s} x={86} y={36} w={52} h={36} />}
          {lvl >= 3 && (
            <g>
              <rect x="178" y="62" width="4" height="8" fill="#2A3245" />
              <Screen s={s} coin="DOGE" x={152} y={24} w={56} h={36} label />
            </g>
          )}
          {lvl >= 1 && (
            <g>
              <rect x="108" y="122" width="6" height="18" fill="#2A3245" />
              <Screen s={s} coin="ETH" x={84} y={84} w={54} h={38} label />
            </g>
          )}
          {lvl >= 2 && (
            <g>
              <rect x="246" y="122" width="6" height="18" fill="#2A3245" />
              <Screen s={s} coin="SOL" x={222} y={84} w={54} h={38} label />
            </g>
          )}
          <rect x="176" y="118" width="8" height="22" fill="#2A3245" />
          <rect x="166" y="137" width="28" height="4" rx="2" fill="#2A3245" />
          <Screen s={s} coin="BTC" x={142} y={72} w={76} h={48} label />
        </g>
      ) : (
        <g>
          <rect x="150" y="96" width="60" height="40" rx="3" fill="#2A3245" />
          <rect x="153" y="99" width="54" height="34" rx="2" fill="#080B12" />
          <text x="180" y="119" textAnchor="middle" fontSize="6" fontFamily="JetBrains Mono, monospace" fill="#4D5669">нет подключения</text>
          <rect x="176" y="136" width="8" height="4" fill="#2A3245" />
        </g>
      )}

      {/* стол */}
      <rect x="40" y="140" width="280" height="7" rx="2" fill="#232B3D" />
      <rect x="40" y="140" width="280" height="1.5" fill="#3A4560" />
      <rect x="50" y="147" width="260" height="2" fill={led} opacity=".7" />
      <rect x="50" y="146" width="260" height="6" fill={led} opacity=".35" filter="url(#glow)" />
      <rect x="54" y="149" width="6" height="45" fill="#1A2030" />
      <rect x="300" y="149" width="6" height="45" fill="#1A2030" />

      {/* предметы на столе */}
      {it('laptop') && (
        <g>
          <path d="M60 140l5-16h38l5 16z" fill="#3A4560" />
          <path d="M67 126h34l-3 12h-28z" fill="#0B0F19" />
          <path d="M70 135l6-4 5 2 7-5 6 3" stroke={UP} strokeWidth="1" fill="none" />
        </g>
      )}
      {it('freelance') && (
        <g>
          <rect x="268" y="128" width="11" height="12" rx="2" fill="#E9EDF5" />
          <path d="M279 131q5 0 5 3.5t-5 3.5" stroke="#E9EDF5" strokeWidth="2" fill="none" />
          <path d="M271 123q2-3 0-6M276 123q2-3 0-6" stroke="#7F8AA0" strokeWidth="1.2" fill="none" strokeLinecap="round" className="steam" />
        </g>
      )}
      {it('course') && (
        <g>
          <rect x="286" y="134" width="22" height="6" rx="1" fill="#4C8DFF" />
          <rect x="288" y="129" width="19" height="5" rx="1" fill={AMBER} />
          <rect x="287" y="124" width="20" height="5" rx="1" fill={UP} />
        </g>
      )}
      {it('blog') && (
        <g>
          <rect x="118" y="138" width="14" height="2.5" rx="1" fill="#3A4560" />
          <path d="M125 138v-6" stroke="#3A4560" strokeWidth="2" />
          <rect x="121" y="120" width="8" height="13" rx="4" fill="#59647D" />
          <circle cx="125" cy="123" r="1" fill="#F0475C" className="blink" />
        </g>
      )}

      {/* боты на полу */}
      {Array.from({ length: bots }).map((_, i) => (
        <g key={i} transform={`translate(${rack ? 252 - i * 22 : 268 - i * 22} 198)`}>
          <g className="mini-bot" style={{ animationDelay: `${i * 0.3}s` }}>
            <rect x="-9" y="-16" width="18" height="14" rx="4" fill="#232B3D" stroke="#3A4560" />
            <rect x="-6" y="-12" width="12" height="5" rx="2" fill="#05070C" />
            <circle cx="-3" cy="-9.5" r="1.3" fill={UP} /><circle cx="3" cy="-9.5" r="1.3" fill={UP} />
            <path d="M0 -16v-4" stroke="#3A4560" strokeWidth="1.6" /><circle cx="0" cy="-21" r="1.8" fill={AMBER} className="blink" />
          </g>
        </g>
      ))}

      <HamsterBack headset={lvl >= 1} typing={typing} />
    </svg>
  );
}
