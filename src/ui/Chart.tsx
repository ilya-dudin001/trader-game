import React, { useEffect, useRef } from 'react';
import type { Candle } from '../game/market';
import { fmtPrice } from '../game/trading';

export interface ChartLine { price: number; color: 'accent' | 'up' | 'down' | 'muted'; label: string }

function sma(vals: number[], n: number) {
  return vals.map((_, i) => (i < n - 1 ? NaN : vals.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n));
}

export function Chart({ candles, lines, showMa, height = 230 }: { candles: Candle[]; lines: ChartLine[]; showMa: boolean; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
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
    const C = { up: col('--up'), down: col('--down'), grid: col('--line'), muted: col('--muted'), accent: col('--accent'), ink: col('--ink'), surface: col('--surface'), gold: col('--gold') };
    if (!candles.length) return;

    const axisW = 64;
    const volH = 28;
    const plotW = w - axisW;
    const plotH = h - volH - 10;
    const closes = candles.map((c) => c.c);
    const ma7 = showMa ? sma(closes, 7) : [];
    const ma25 = showMa ? sma(closes, 25) : [];
    let lo = Math.min(...candles.map((c) => c.l));
    let hi = Math.max(...candles.map((c) => c.h));
    for (const l of lines) {
      // линии ордеров показываем, только если они рядом с графиком, чтобы не «сплющить» свечи
      if (l.price > lo * 0.94 && l.price < hi * 1.06) { lo = Math.min(lo, l.price); hi = Math.max(hi, l.price); }
    }
    const pad = (hi - lo) * 0.08 || hi * 0.01;
    lo -= pad; hi += pad;
    const y = (p: number) => 6 + (1 - (p - lo) / (hi - lo)) * plotH;
    const step = plotW / candles.length;
    const bw = Math.max(1.5, step * 0.62);

    // сетка и шкала
    g.font = '600 10.5px Nunito, system-ui, sans-serif';
    g.textBaseline = 'middle';
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const p = lo + ((hi - lo) * i) / ticks;
      const yy = Math.round(y(p)) + 0.5;
      g.strokeStyle = C.grid; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, yy); g.lineTo(plotW, yy); g.stroke();
      g.fillStyle = C.muted;
      g.fillText(fmtPrice(p), plotW + 6, yy);
    }

    // объём
    const vmax = Math.max(...candles.map((c) => c.v)) || 1;
    candles.forEach((c, i) => {
      const x = i * step + step / 2;
      const vh = (c.v / vmax) * volH;
      g.fillStyle = c.c >= c.o ? C.up : C.down;
      g.globalAlpha = 0.25;
      g.fillRect(x - bw / 2, h - vh, bw, vh);
      g.globalAlpha = 1;
    });

    // свечи
    candles.forEach((c, i) => {
      const x = i * step + step / 2;
      const up = c.c >= c.o;
      g.strokeStyle = g.fillStyle = up ? C.up : C.down;
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, y(c.h)); g.lineTo(x, y(c.l)); g.stroke();
      const top = y(Math.max(c.o, c.c));
      const bh = Math.max(1.2, Math.abs(y(c.o) - y(c.c)));
      const r = Math.min(2, bw / 3);
      g.beginPath();
      g.roundRect ? g.roundRect(x - bw / 2, top, bw, bh, r) : g.rect(x - bw / 2, top, bw, bh);
      g.fill();
    });

    const drawMa = (vals: number[], color: string) => {
      g.strokeStyle = color; g.lineWidth = 1.6; g.beginPath();
      let started = false;
      vals.forEach((v, i) => {
        if (isNaN(v)) return;
        const x = i * step + step / 2;
        if (!started) { g.moveTo(x, y(v)); started = true; } else g.lineTo(x, y(v));
      });
      g.stroke();
    };
    if (showMa) { drawMa(ma7, C.gold); drawMa(ma25, C.accent); }

    // линии: средняя цена входа и ордера
    const label = (yy: number, text: string, bg: string) => {
      g.font = '700 10px Nunito, system-ui, sans-serif';
      const tw = g.measureText(text).width + 10;
      g.fillStyle = bg;
      g.beginPath();
      g.roundRect ? g.roundRect(4, yy - 8, tw, 16, 5) : g.rect(4, yy - 8, tw, 16);
      g.fill();
      g.fillStyle = C.surface;
      g.fillText(text, 9, yy);
    };
    for (const l of lines) {
      if (l.price < lo || l.price > hi) continue;
      const yy = Math.round(y(l.price)) + 0.5;
      const c = C[l.color];
      g.strokeStyle = c; g.lineWidth = 1.2; g.setLineDash([5, 4]);
      g.beginPath(); g.moveTo(0, yy); g.lineTo(plotW, yy); g.stroke();
      g.setLineDash([]);
      label(yy, l.label, c);
    }

    // текущая цена
    const last = candles[candles.length - 1];
    const py = Math.round(y(last.c)) + 0.5;
    const pc = last.c >= last.o ? C.up : C.down;
    g.strokeStyle = pc; g.lineWidth = 1; g.setLineDash([2, 3]);
    g.beginPath(); g.moveTo(0, py); g.lineTo(plotW, py); g.stroke(); g.setLineDash([]);
    g.fillStyle = pc;
    g.beginPath();
    g.roundRect ? g.roundRect(plotW + 2, py - 9, axisW - 4, 18, 6) : g.rect(plotW + 2, py - 9, axisW - 4, 18);
    g.fill();
    g.fillStyle = '#fff';
    g.font = '800 10.5px Nunito, system-ui, sans-serif';
    g.fillText(fmtPrice(last.c), plotW + 6, py);
  });

  return <canvas ref={ref} className="chart" style={{ height }} aria-label="График цены" />;
}
