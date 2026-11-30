// Tycoon-часть, уровни трейдера, бусты.
import type { BoostId, GameState } from './state';

export interface ItemDef { id: string; name: string; desc: string; base: number; growth: number; tap?: number; ips?: number; baseReq: number }

export const ITEMS: ItemDef[] = [
  { id: 'laptop', name: 'Ноутбук', desc: 'Больше заказов за каждый тап', base: 10, growth: 1.17, tap: 1, baseReq: 0 },
  { id: 'freelance', name: 'Фриланс', desc: 'Мелкие заказы приносят деньги сами', base: 35, growth: 1.15, ips: 0.4, baseReq: 0 },
  { id: 'blog', name: 'Крипто-блог', desc: 'Подписчики, реклама, донаты', base: 450, growth: 1.15, ips: 2.5, baseReq: 1 },
  { id: 'course', name: 'Курс «Хомяк-миллионер»', desc: 'Продаётся сам, пока ты торгуешь', base: 4000, growth: 1.15, ips: 14, baseReq: 2 },
  { id: 'consult', name: 'Консалтинг', desc: 'Компании платят за советы', base: 45000, growth: 1.15, ips: 80, baseReq: 3 },
  { id: 'podcast', name: 'Подкаст о рынках', desc: 'Спонсоры и миллионы прослушиваний', base: 600000, growth: 1.15, ips: 500, baseReq: 4 },
];

// level — уровень трейдера, с которого можно переехать; slots — места для трейдеров команды
export const BASES = [
  { name: 'Комната в общаге', cost: 0, mult: 1, slots: 1, level: 1 },
  { name: 'Съёмная квартира', cost: 1500, mult: 1.5, slots: 2, level: 4 },
  { name: 'Место в коворкинге', cost: 20000, mult: 2, slots: 3, level: 7 },
  { name: 'Свой офис', cost: 200000, mult: 3, slots: 4, level: 10 },
  { name: 'Этаж в небоскрёбе', cost: 2.5e6, mult: 5, slots: 6, level: 14 },
];

export const MILESTONES = [10, 25, 50, 100];
export const milestoneMult = (lvl: number) => 2 ** MILESTONES.filter((x) => lvl >= x).length;
export const nextMilestone = (lvl: number) => MILESTONES.find((x) => lvl < x);

export function itemCost(def: ItemDef, level: number, n = 1): number {
  const g = def.growth;
  return (def.base * g ** level * (g ** n - 1)) / (g - 1);
}

export const boostOn = (s: GameState, id: BoostId) => (s.boosts[id] ?? 0) > s.market.tick;

export function incomePerSec(s: GameState): number {
  let sum = 0;
  for (const d of ITEMS) {
    const lvl = s.items[d.id] ?? 0;
    if (d.ips && lvl) sum += d.ips * lvl * milestoneMult(lvl);
  }
  sum *= BASES[s.baseLevel].mult * (1 + 0.03 * (s.level - 1));
  return boostOn(s, 'overtime') ? sum * 2 : sum;
}

export function tapValue(s: GameState): number {
  const lvl = s.items.laptop ?? 0;
  let v = (1 + lvl * milestoneMult(lvl)) * BASES[s.baseLevel].mult + incomePerSec(s) * 0.05;
  if (boostOn(s, 'coffee')) v *= 3;
  return v;
}

// ---------- уровни трейдера ----------
export const xpFor = (level: number) => Math.round(40 * 1.4 ** (level - 1));

export interface Unlock { level: number; key: string; text: string }
export const UNLOCKS: Unlock[] = [
  { level: 1, key: 'btc', text: 'Торговля BTC в лонг' },
  { level: 2, key: 'predict', text: 'Мини-игра «Прогноз»' },
  { level: 2, key: 'cards', text: 'Случайные события' },
  { level: 3, key: 'short', text: 'Шорт: заработок на падении' },
  { level: 3, key: 'ETH', text: 'Монета ETH' },
  { level: 4, key: 'team', text: 'Команда трейдеров' },
  { level: 4, key: 'x2', text: 'Плечо ×2' },
  { level: 5, key: 'pump', text: 'Пампы мемкоинов' },
  { level: 5, key: 'SOL', text: 'Монета SOL' },
  { level: 6, key: 'x5', text: 'Плечо ×5' },
  { level: 6, key: 'slot2', text: 'Вторая позиция одновременно' },
  { level: 7, key: 'DOGE', text: 'Монета DOGE' },
  { level: 8, key: 'x10', text: 'Плечо ×10' },
  { level: 9, key: 'slot3', text: 'Третья позиция одновременно' },
  { level: 11, key: 'x25', text: 'Плечо ×25' },
  { level: 12, key: 'slot4', text: 'Четвёртая позиция одновременно' },
];
export const has = (s: GameState, key: string) => {
  if (key === 'BTC') return true;
  const u = UNLOCKS.find((x) => x.key === key);
  return !!u && s.level >= u.level;
};
export const unlockLevel = (key: string) => UNLOCKS.find((x) => x.key === key)?.level ?? 1;
export const LEVERAGES = [1, 2, 5, 10, 25];
export const levAllowed = (s: GameState, lev: number) => lev === 1 || has(s, 'x' + lev);
export const posSlots = (s: GameState) => 1 + ['slot2', 'slot3', 'slot4'].filter((k) => has(s, k)).length;

export const TITLES = ['Хомяк-новичок', 'Хомяк с графиком', 'Дневной трейдер', 'Охотник за свечами', 'Скальпер', 'Свинг-трейдер', 'Знаток пампов', 'Управляющий', 'Акула рынка', 'Кит', 'Легенда OWLEX'];
export const title = (level: number) => TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 2))];

// ---------- бусты за алмазы ----------
export interface BoostDef { id: BoostId; name: string; desc: string; gems: number; ticks: number }
export const BOOSTS: BoostDef[] = [
  { id: 'coffee', name: 'Двойной эспрессо', desc: 'Тапы приносят ×3', gems: 4, ticks: 300 },
  { id: 'overtime', name: 'Овертайм', desc: 'Пассивный доход ×2', gems: 8, ticks: 600 },
  { id: 'team', name: 'Мотивация команды', desc: 'Доходность команды ×2', gems: 10, ticks: 600 },
  { id: 'insight', name: 'Чуйка', desc: 'Видно настроение рынка: рост, падение, боковик или шторм', gems: 6, ticks: 600 },
  { id: 'shield', name: 'Страховка', desc: 'Следующая ликвидация вернёт всю маржу', gems: 12, ticks: 0 },
];

export const OFFLINE_CAP_SEC = 8 * 3600;
