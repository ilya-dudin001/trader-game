// Tycoon-часть: подработка, улучшения базы, навыки.
import type { GameState } from './state';

export interface ItemDef {
  id: string;
  name: string;
  desc: string;
  base: number;
  growth: number;
  tap?: number;
  ips?: number;
  baseReq: number;
  rep?: boolean; // доход зависит от репутации трейдера
}

export const ITEMS: ItemDef[] = [
  { id: 'laptop', name: 'Ноутбук', desc: 'Больше заказов за каждый тап', base: 10, growth: 1.17, tap: 1, baseReq: 0 },
  { id: 'freelance', name: 'Фриланс', desc: 'Мелкие заказы приносят деньги сами', base: 35, growth: 1.15, ips: 0.3, baseReq: 0 },
  { id: 'blog', name: 'Крипто-блог', desc: 'Пишешь о том, чему научился', base: 450, growth: 1.15, ips: 1.2, baseReq: 1, rep: true },
  { id: 'course', name: 'Курсы для новичков', desc: 'Учишь других не бояться графиков', base: 3000, growth: 1.15, ips: 6, baseReq: 2, rep: true },
  { id: 'consult', name: 'Консалтинг', desc: 'Помогаешь компаниям с криптоплатежами', base: 35000, growth: 1.15, ips: 30, baseReq: 3, rep: true },
  { id: 'podcast', name: 'Подкаст о рынках', desc: 'Тысячи слушателей и спонсоры', base: 450000, growth: 1.15, ips: 150, baseReq: 4, rep: true },
];

// chapter — с какой главы обучения доступен переезд (7 = все главы пройдены)
export const BASES = [
  { name: 'Комната в общаге', cost: 0, mult: 1, slots: 1, chapter: 0 },
  { name: 'Съёмная квартира', cost: 1500, mult: 1.5, slots: 2, chapter: 3 },
  { name: 'Место в коворкинге', cost: 20000, mult: 2, slots: 3, chapter: 5 },
  { name: 'Свой офис', cost: 150000, mult: 3, slots: 4, chapter: 6 },
  { name: 'Этаж в небоскрёбе', cost: 1.5e6, mult: 5, slots: 6, chapter: 7 },
];

/** Репутация трейдера: доход от блога, курсов и т. п. растёт вместе с прибылью от торговли. */
export function reputation(s: GameState): number {
  const p = Math.max(0, s.stats.repProfit);
  return 1 + 0.5 * Math.log10(1 + p / 50);
}

export const MILESTONES = [10, 25, 50, 100];
export const milestoneMult = (lvl: number) => 2 ** MILESTONES.filter((x) => lvl >= x).length;
export const nextMilestone = (lvl: number) => MILESTONES.find((x) => lvl < x);

export function itemCost(def: ItemDef, level: number, n = 1): number {
  const g = def.growth;
  return (def.base * g ** level * (g ** n - 1)) / (g - 1);
}

export function incomePerSec(s: GameState): number {
  let sum = 0;
  const rep = reputation(s);
  for (const d of ITEMS) {
    const lvl = s.items[d.id] ?? 0;
    if (d.ips && lvl) sum += d.ips * lvl * milestoneMult(lvl) * (d.rep ? rep : 1);
  }
  return sum * BASES[s.baseLevel].mult;
}

export function tapValue(s: GameState): number {
  const lvl = s.items.laptop ?? 0;
  let v = (1 + lvl * milestoneMult(lvl)) * BASES[s.baseLevel].mult;
  if (s.skills.tap1) v *= 1.5;
  if (s.skills.tap2) v *= 2;
  return v + incomePerSec(s) * 0.05;
}

// ---------- Навыки (покупаются за «знания») ----------
export interface SkillDef { id: string; name: string; desc: string; cost: number; req?: string }
export const SKILLS: SkillDef[] = [
  { id: 'eye', name: 'Чтение рынка', desc: 'Показывает текущий режим рынка: рост, падение, боковик или шторм', cost: 12 },
  { id: 'tap1', name: 'Быстрые пальцы', desc: 'Доход с тапа ×1,5', cost: 10 },
  { id: 'fee1', name: 'VIP-1 на бирже', desc: 'Комиссии ниже: тейкер 0,08%, мейкер 0,04%', cost: 15 },
  { id: 'night1', name: 'Ночная смена', desc: 'Прогресс без игры копится до 6 часов (было 2)', cost: 20 },
  { id: 'news', name: 'Нюх на новости', desc: 'Новости видны сразу, а не когда рынок уже отреагировал', cost: 25 },
  { id: 'botopt', name: 'Оптимизация ботов', desc: 'Боты платят вдвое меньшую комиссию', cost: 30 },
  { id: 'tap2', name: 'Железные пальцы', desc: 'Ещё ×2 к доходу с тапа', cost: 35, req: 'tap1' },
  { id: 'fee2', name: 'VIP-2 на бирже', desc: 'Тейкер 0,05%, мейкер 0,02%', cost: 40, req: 'fee1' },
  { id: 'night2', name: 'Круглосуточно', desc: 'Прогресс без игры копится до 12 часов', cost: 45, req: 'night1' },
];

export function fees(s: GameState) {
  if (s.skills.fee2) return { taker: 0.0005, maker: 0.0002 };
  if (s.skills.fee1) return { taker: 0.0008, maker: 0.0004 };
  return { taker: 0.001, maker: 0.0005 };
}

export const offlineCapSec = (s: GameState) => (s.skills.night2 ? 12 : s.skills.night1 ? 6 : 2) * 3600;
