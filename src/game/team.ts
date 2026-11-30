// Команда: нанятые трейдеры торгуют выделенным капиталом сами, в том числе пока игра закрыта.
import { gauss, rand, REGIMES } from './market';
import { BASES, boostOn } from './economy';
import type { Candidate, GameState, Hire, StyleId } from './state';

export interface StyleDef { name: string; desc: string; mu: number; sigma: number; sens: number }
export const STYLES: Record<StyleId, StyleDef> = {
  careful: { name: 'Консерватор', desc: 'Медленно, но почти без просадок', mu: 0.9, sigma: 0.35, sens: 0.2 },
  scalper: { name: 'Скальпер', desc: 'Много мелких сделок, ровный доход', mu: 1.25, sigma: 0.7, sens: 0 },
  hype: { name: 'Хайпожор', desc: 'Взлетает на росте рынка, тонет на падении', mu: 0.8, sigma: 1.6, sens: 1.6 },
  bear: { name: 'Шортист', desc: 'Любит, когда рынок падает', mu: 1.7, sigma: 0.9, sens: -1.4 },
};

const NAMES = ['Барсук Борис', 'Лиса Алиса', 'Ёж Жора', 'Енот Тимур', 'Белка Стелла', 'Крот Матвей', 'Бобр Тоша', 'Сурок Гена',
  'Выдра Ника', 'Кот Василий', 'Панда Лин', 'Заяц Петя', 'Мышь Соня', 'Волк Арсений', 'Сова Ирма', 'Тюлень Кеша', 'Олень Даня', 'Хорёк Фил'];
export const ANIMALS = 6; // вариантов мордочек в art.tsx

const BASE_MU = 0.000012; // ~4%/час при множителе 1
const BASE_SIG = 0.0006;

export function hireCost(s: GameState, stars: number) {
  return Math.round(150 * 3 ** (stars - 1) * (1 + 0.25 * (s.level - 1)));
}
export function trainCost(h: Hire) {
  return Math.round(120 * 2 ** h.level * h.stars);
}
export const MAX_TRAINER_LEVEL = 10;

export function expectedHourly(h: Hire) {
  const st = STYLES[h.style];
  return BASE_MU * st.mu * (0.6 + 0.3 * h.stars) * (1 + 0.15 * (h.level - 1)) * 3600;
}

export function rollCandidates(s: GameState): Candidate[] {
  const m = s.market; // общий генератор случайных чисел
  const styles = Object.keys(STYLES) as StyleId[];
  return Array.from({ length: 3 }, () => {
    const r = rand(m);
    const maxStars = Math.min(5, 1 + Math.floor(s.level / 3));
    const stars = Math.max(1, Math.min(maxStars, 1 + Math.floor(r * maxStars * 0.75 + rand(m) * 0.6)));
    return {
      name: NAMES[Math.floor(rand(m) * NAMES.length)],
      animal: Math.floor(rand(m) * ANIMALS),
      style: styles[Math.floor(rand(m) * styles.length)],
      stars,
    };
  });
}

export const teamSlots = (s: GameState) => BASES[s.baseLevel].slots;

export function stepTeam(s: GameState) {
  const m = s.market;
  const reg = REGIMES[m.regime];
  const boost = boostOn(s, 'team') ? 2 : 1;
  for (const h of s.hires) {
    if (h.capital <= 0) continue;
    const st = STYLES[h.style];
    const mu = BASE_MU * st.mu * (0.6 + 0.3 * h.stars) * (1 + 0.15 * (h.level - 1)) * boost;
    const ret = mu + st.sens * reg.mu * 0.6 + st.sigma * BASE_SIG * Math.max(0.5, 1.15 - 0.05 * h.level) * gauss(m);
    const before = h.capital;
    h.capital = Math.max(0, h.capital * (1 + ret));
    s.stats.teamProfit += h.capital - before;
    if (m.tick % 15 === 0) {
      h.history.push(h.capital);
      if (h.history.length > 40) h.history.shift();
    }
  }
}
