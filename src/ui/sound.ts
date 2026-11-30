// Мягкие синтезированные звуки без файлов.
import { game } from '../game/engine';

let ctx: AudioContext | null = null;
function ac() {
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function blip(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.08, slide = 1.4) {
  if (!game.state.sound) return;
  try {
    const a = ac();
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, a.currentTime);
    o.frequency.exponentialRampToValueAtTime(freq * slide, a.currentTime + dur);
    g.gain.setValueAtTime(vol, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + dur);
  } catch { /* звук необязателен */ }
}

export const sfx = {
  tap: () => blip(520 + Math.random() * 80, 0.09, 'sine', 0.06, 1.5),
  buy: () => { blip(660, 0.08, 'triangle', 0.07, 1.2); setTimeout(() => blip(880, 0.12, 'triangle', 0.07, 1.2), 70); },
  sell: () => { blip(880, 0.08, 'triangle', 0.07, 0.9); setTimeout(() => blip(660, 0.12, 'triangle', 0.07, 0.9), 70); },
  reward: () => [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.14, 'triangle', 0.07, 1.05), i * 90)),
  error: () => blip(220, 0.15, 'square', 0.03, 0.8),
};
