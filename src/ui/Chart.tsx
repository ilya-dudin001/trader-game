import React, { useEffect, useRef, useState } from 'react';
import type { Candle } from '../game/market';
import { fmtPct, fmtPrice } from '../game/trading';

export interface ChartLine { price: number; color: 'accent' | 'up' | 'down' | 'muted'; label: string }

function sma(vals: number[], n: number) {
  return vals.map((_, i) => (i < n - 1 ? NaN : vals.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n));
}

/** Игровые часы: рынок открылся в 09:00, 1 тик = 1 минута. */
export function clock(minute: number) {
  const m = ((minute + 540) % 1440 + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

const AXIS_W = 62;
const TIME_H = 18;
const VOL_H = 34;

interface Props {
  candles: Candle[];
  lines: ChartLine[];
  showMa: boolean;
  height?: number;
  tick: number;
  period: number; // минут в одной свече
}

export function Chart({ candles, lines, showMa, height = 260, tick, period }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const closes = candles.map((c) => c.c);
  const ma7 = showMa ? sma(closes, 7) : [];
  const ma25 = showMa ? sma(closes, 25) : [];
  const lastStart = Math.floor(tick / period) * period;
  const timeOf = (i: number) => lastStart - (candles.length - 1 - i) * period;

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !candles.length) return;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth;
    const h = height;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const css = getComputedStyle(cv);
    const col = (n: string) => css.getPropertyValue(n).trim() || '#888';
    const C = {
      up: col('--up'), down: col('--down'), grid: col('--grid'), muted: col('--muted'), accent: col('--accent'),
      blue: col('--blue'), ink: col('--ink'), panel: col('--panel'), dim: col('--dim'),
    };
    const lineColor = { accent: C.accent, up: C.up, down: C.down, muted: C.muted };
    const mono = (wt: number, px: number) => `${wt} ${px}px "JetBrains Mono", ui-monospace, monospace`;

    const plotW = w - AXIS_W;
    const plotH = h - TIME_H - VOL_H - 8;
    let lo = Math.min(...candles.map((c) => c.l));
    let hi = Math.max(...candles.map((c) => c.h));
    for (const l of lines) if (l.price > lo * 0.94 && l.price < hi * 1.06) { lo = Math.min(lo, l.price); hi = Math.max(hi, l.price); }
    const pad = (hi - lo) * 0.08 || hi * 0.01;
    lo -= pad; hi += pad;
    const y = (p: number) => 4 + (1 - (p - lo) / (hi - lo)) * plotH;
    const step = plotW / candles.length;
    const bw = Math.max(1.5, step * 0.66);
    const xc = (i: number) => i * step + step / 2;

    // водяной знак
    g.fillStyle = C.grid;
    g.font = mono(700, 26);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('OWLEX', plotW / 2, plotH / 2 + 4);
    g.textAlign = 'left';

    // сетка
    g.strokeStyle = C.grid; g.lineWidth = 1;
    g.font = mono(500, 10);
    for (let i = 0; i <= 5; i++) {
      const p = lo + ((hi - lo) * i) / 5;
      const yy = Math.round(y(p)) + 0.5;
      g.beginPath(); g.moveTo(0, yy); g.lineTo(plotW, yy); g.stroke();
      g.fillStyle = C.muted;
      g.fillText(fmtPrice(p).replace('$', ''), plotW + 6, yy);
    }
    const every = Math.max(1, Math.round(candles.length / 4));
    g.textAlign = 'center';
    for (let i = candles.length - 1; i >= 0; i -= every) {
      const xx = Math.round(xc(i)) + 0.5;
      g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, h - TIME_H); g.stroke();
      g.fillStyle = C.muted;
      g.fillText(clock(timeOf(i)), xx, h - TIME_H / 2);
    }
    g.textAlign = 'left';
    g.strokeStyle = C.dim;
    g.beginPath(); g.moveTo(plotW + 0.5, 0); g.lineTo(plotW + 0.5, h - TIME_H); g.stroke();

    // объём
    const vmax = Math.max(...candles.map((c) => c.v)) || 1;
    const volBase = h - TIME_H - 2;
    candles.forEach((c, i) => {
      const vh = (c.v / vmax) * VOL_H;
      g.fillStyle = c.c >= c.o ? C.up : C.down;
      g.globalAlpha = 0.35;
      g.fillRect(xc(i) - bw / 2, volBase - vh, bw, vh);
    });
    g.globalAlpha = 1;

    // свечи
    candles.forEach((c, i) => {
      const x = xc(i);
      const up = c.c >= c.o;
      g.strokeStyle = g.fillStyle = up ? C.up : C.down;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(Math.round(x) + 0.5, y(c.h)); g.lineTo(Math.round(x) + 0.5, y(c.l)); g.stroke();
      const top = y(Math.max(c.o, c.c));
      g.fillRect(x - bw / 2, top, bw, Math.max(1, Math.abs(y(c.o) - y(c.c))));
    });

    const drawMa = (vals: number[], color: string) => {
      g.strokeStyle = color; g.lineWidth = 1.4; g.beginPath();
      let started = false;
      vals.forEach((v, i) => {
        if (isNaN(v)) return;
        if (!started) { g.moveTo(xc(i), y(v)); started = true; } else g.lineTo(xc(i), y(v));
      });
      g.stroke();
    };
    if (showMa) { drawMa(ma7, C.accent); drawMa(ma25, C.blue); }

    const tag = (yy: number, text: string, bg: string, fg: string) => {
      g.font = mono(700, 10);
      g.fillStyle = bg;
      g.fillRect(plotW + 1, yy - 8, AXIS_W - 1, 16);
      g.fillStyle = fg;
      g.textBaseline = 'middle';
      g.fillText(text, plotW + 5, yy);
    };

    // линии входа и ордеров
    for (const l of lines) {
      if (l.price < lo || l.price > hi) continue;
      const yy = Math.round(y(l.price)) + 0.5;
      const c = lineColor[l.color];
      g.strokeStyle = c; g.lineWidth = 1; g.setLineDash([4, 3]);
      g.beginPath(); g.moveTo(0, yy); g.lineTo(plotW, yy); g.stroke();
      g.setLineDash([]);
      g.font = mono(700, 9.5);
      const tw = g.measureText(l.label).width + 8;
      g.fillStyle = c;
      g.fillRect(2, yy - 7, tw, 14);
      g.fillStyle = C.panel;
      g.fillText(l.label, 6, yy);
    }

    // текущая цена
    const last = candles[candles.length - 1];
    const py = Math.round(y(last.c)) + 0.5;
    const pc = last.c >= last.o ? C.up : C.down;
    g.strokeStyle = pc; g.lineWidth = 1; g.setLineDash([2, 2]);
    g.beginPath(); g.moveTo(0, py); g.lineTo(plotW, py); g.stroke(); g.setLineDash([]);
    tag(py, fmtPrice(last.c).replace('$', ''), pc, '#fff');

    // перекрестие
    if (hover !== null && candles[hover]) {
      const xx = Math.round(xc(hover)) + 0.5;
      g.strokeStyle = C.muted; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, h - TIME_H); g.stroke();
      const cy = Math.round(y(candles[hover].c)) + 0.5;
      g.beginPath(); g.moveTo(0, cy); g.lineTo(plotW, cy); g.stroke();
      g.setLineDash([]);
      tag(cy, fmtPrice(candles[hover].c).replace('$', ''), C.dim, C.ink);
      g.font = mono(700, 10);
      const label = clock(timeOf(hover));
      g.fillStyle = C.dim;
      g.fillRect(xx - 22, h - TIME_H, 44, TIME_H);
      g.fillStyle = C.ink;
      g.textAlign = 'center';
      g.fillText(label, xx, h - TIME_H / 2);
      g.textAlign = 'left';
    }
  });

  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const plotW = r.width - AXIS_W;
    if (x > plotW) return setHover(null);
    setHover(Math.max(0, Math.min(candles.length - 1, Math.floor((x / plotW) * candles.length))));
  };

  const shown = candles[hover ?? candles.length - 1];
  const chg = shown ? shown.c / shown.o - 1 : 0;
  return (
    <div className="chart-wrap">
      {shown && (
        <div className="ohlc">
          <span className="muted">{clock(timeOf(hover ?? candles.length - 1))}</span>
          <span>O <b>{fmtPrice(shown.o).replace('$', '')}</b></span>
          <span>H <b>{fmtPrice(shown.h).replace('$', '')}</b></span>
          <span>L <b>{fmtPrice(shown.l).replace('$', '')}</b></span>
          <span>C <b className={chg >= 0 ? 'up' : 'down'}>{fmtPrice(shown.c).replace('$', '')}</b></span>
          <b className={chg >= 0 ? 'up' : 'down'}>{fmtPct(chg)}</b>
          {showMa && <span className="ma-legend"><i className="ma7" />MA7 <i className="ma25" />MA25</span>}
        </div>
      )}
      <canvas
        ref={ref}
        className="chart"
        style={{ height }}
        aria-label="Свечной график цены"
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setHover(null)}
      />
    </div>
  );
}
