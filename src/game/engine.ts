// Игровой цикл, сохранение, офлайн-прогресс и действия игрока.
import { bidAsk, tickMarket, type CoinId } from './market';
import { BASES, BOOSTS, boostOn, incomePerSec, ITEMS, itemCost, OFFLINE_CAP_SEC, tapValue, UNLOCKS, xpFor } from './economy';
import { newGame, newStats, type BoostId, type GameState, type Side } from './state';
import { checkLiquidations, closePosition, netWorth, openPosition, teamValue, type Result } from './trading';
import { hireCost, MAX_TRAINER_LEVEL, rollCandidates, stepTeam, teamSlots, trainCost } from './team';
import { CARDS, createPump, npcList, pumpCap, rollTasks, stepPump, TASK_TICKS, taskProgress, TUTORIAL, type CardOutcome } from './events';

const SAVE_KEY = 'hamster-trader-save-v2';

export interface Toast { id: number; text: string; kind: 'good' | 'bad' | 'info' }
export interface AwaySummary { seconds: number; capped: boolean; income: number; teamDelta: number; worthBefore: number; worthAfter: number; liqs: number }

type Listener = () => void;

class Game {
  state: GameState;
  version = 0;
  toasts: Toast[] = [];
  away: AwaySummary | null = null;
  cardResult: CardOutcome | null = null;
  private listeners = new Set<Listener>();
  private toastId = 0;
  private lastSave = 0;

  constructor() {
    this.state = load() ?? newGame();
  }

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getVersion = () => this.version;
  emit() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  toast(text: string, kind: Toast['kind'] = 'info') {
    const t = { id: ++this.toastId, text, kind };
    this.toasts = [...this.toasts.slice(-1), t];
    setTimeout(() => {
      this.toasts = this.toasts.filter((x) => x !== t);
      this.emit();
    }, 2600);
  }
  result(r: Result) {
    if (r.msg) this.toast(r.msg, r.ok ? 'good' : 'bad');
    this.emit();
    return r.ok;
  }

  addXp(v: number) {
    const s = this.state;
    s.xp += v;
    while (s.xp >= xpFor(s.level)) {
      s.xp -= xpFor(s.level);
      s.level++;
      const g = 3 + s.level;
      s.gems += g;
      s.stats.gemsEarned += g;
    }
  }
  addGems(v: number) {
    this.state.gems += v;
    this.state.stats.gemsEarned += v;
  }

  // ---------- цикл ----------
  private tickOnce(online: boolean) {
    const s = this.state;
    const m = s.market;
    const news = tickMarket(m, 0);
    if (news.length) {
      s.news = [...news.reverse(), ...s.news].slice(0, 10);
      if (online) for (const n of news) this.toast(`Новость: ${n.title}`, n.good ? 'good' : 'bad');
    }
    for (const l of checkLiquidations(s)) {
      if (online) this.toast(l.how === 'страховка' ? `Страховка спасла позицию ${l.p.coin}: маржа возвращена` : `Ликвидация ${l.p.coin} ×${l.p.lev}: маржа потеряна`, l.how === 'страховка' ? 'info' : 'bad');
    }
    stepTeam(s);
    s.cash += incomePerSec(s);
    s.stats.playSec++;

    // «Прогноз»
    if (s.pred && m.tick >= s.pred.endTick) this.resolvePrediction(online);

    // пампы (только в игре, это активное событие)
    if (s.pump) {
      stepPump(s);
      if (m.tick >= s.pump.start + s.pump.life) this.endPump();
    } else if (online && s.level >= UNLOCKS.find((u) => u.key === 'pump')!.level && --s.nextPumpIn <= 0) {
      s.pump = createPump(s);
      this.toast(`Памп! $${s.pump.name} растёт — успей заработать`, 'good');
    }

    // случайные события
    if (online && !s.card && s.level >= 2 && s.tutorial >= 3 && --s.nextCardIn <= 0) {
      s.card = Math.floor(Math.random() * CARDS.length);
    }

    // задания смены и кандидаты в команду обновляются по времени
    if (m.tick - s.tasksAt >= TASK_TICKS || !s.tasks.length) { s.tasks = rollTasks(s); s.tasksAt = m.tick; }
    if (m.tick - s.candidatesAt >= 600) { s.candidates = rollCandidates(s); s.candidatesAt = m.tick; }

    if (m.tick % 5 === 0) {
      const w = netWorth(s);
      s.stats.maxWorth = Math.max(s.stats.maxWorth, w);
      for (const n of npcList(s)) {
        if (!s.npcBeaten[n.i] && w > n.worth) {
          s.npcBeaten[n.i] = true;
          this.addGems(2);
          if (online) this.toast(`Ты обогнал в рейтинге: ${n.name}! +2 алмаза`, 'good');
        }
      }
    }
    // первые шаги
    const step = TUTORIAL[s.tutorial];
    if (step && step.done(s)) {
      s.cash += step.cash;
      this.addXp(10);
      s.tutorial++;
    }
  }

  /** Догоняем реальное время. */
  advance(now = Date.now()) {
    const s = this.state;
    let due = Math.floor((now - s.lastTickAt) / 1000);
    if (due <= 0) return;
    if (due > 90) {
      const capped = due > OFFLINE_CAP_SEC;
      due = Math.min(due, OFFLINE_CAP_SEC);
      const worthBefore = netWorth(s);
      const teamBefore = teamValue(s);
      const liqsBefore = s.stats.liqs;
      const ips = incomePerSec(s);
      if (s.pump) this.endPump();
      for (let i = 0; i < due; i++) this.tickOnce(false);
      this.away = {
        seconds: due, capped, income: ips * due, teamDelta: teamValue(s) - teamBefore,
        worthBefore, worthAfter: netWorth(s), liqs: s.stats.liqs - liqsBefore,
      };
      s.lastTickAt = now;
    } else {
      for (let i = 0; i < due; i++) this.tickOnce(true);
      s.lastTickAt += due * 1000;
    }
    if (now - this.lastSave > 5000) this.save();
    this.emit();
  }

  save() {
    this.lastSave = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.state)); } catch { /* без сохранения */ }
  }
  reset() {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ничего */ }
    this.state = newGame();
    this.away = null;
    this.emit();
  }

  // ---------- база ----------
  tap(): number {
    const s = this.state;
    const v = tapValue(s);
    s.cash += v;
    s.stats.taps++;
    s.stats.tapEarned += v;
    this.emit();
    return v;
  }
  buyItem(id: string, count: number) {
    const s = this.state;
    const def = ITEMS.find((d) => d.id === id)!;
    const lvl = s.items[id] ?? 0;
    const cost = itemCost(def, lvl, count);
    if (s.cash < cost) return this.result({ ok: false, msg: 'Не хватает денег' });
    s.cash -= cost;
    s.items[id] = lvl + count;
    s.stats.itemsBought += count;
    this.addXp(count);
    this.emit();
    return true;
  }
  upgradeBase() {
    const s = this.state;
    const next = BASES[s.baseLevel + 1];
    if (!next) return false;
    if (s.level < next.level) return this.result({ ok: false, msg: `Переезд откроется на ${next.level} уровне` });
    if (s.cash < next.cost) return this.result({ ok: false, msg: 'Не хватает денег на переезд' });
    s.cash -= next.cost;
    s.baseLevel++;
    this.addXp(30);
    return this.result({ ok: true, msg: `Переезд: ${next.name}!` });
  }

  // ---------- торговля ----------
  open(coin: CoinId, side: Side, margin: number, lev: number) {
    return this.result(openPosition(this.state, coin, side, margin, lev));
  }
  close(id: number) {
    const s = this.state;
    const p = s.positions.find((x) => x.id === id);
    if (!p) return 0;
    const pnl = closePosition(s, id);
    const notional = p.margin * p.lev;
    this.addXp(2 + Math.round(3 * Math.log10(1 + notional / 10)) + (pnl > 0 ? 3 : 0));
    this.toast(`${pnl >= 0 ? 'Прибыль' : 'Убыток'} ${pnl >= 0 ? '+' : '−'}$${Math.abs(pnl).toFixed(2)}`, pnl >= 0 ? 'good' : 'bad');
    this.emit();
    return pnl;
  }
  setCoin(c: CoinId) { this.state.coin = c; this.emit(); }
  setTf(tf: number) { this.state.tf = tf; this.emit(); }

  // «Прогноз»: куда закроется цена через 10 секунд
  predict(dir: 1 | -1, stake: number) {
    const s = this.state;
    if (s.pred) return false;
    stake = Math.min(stake, s.cash);
    if (stake < 1) return this.result({ ok: false, msg: 'Нужно хотя бы $1' });
    s.cash -= stake;
    s.pred = { coin: s.coin, dir, stake, startPrice: s.market.coins[s.coin].price, endTick: s.market.tick + 10 };
    s.stats.predPlayed++;
    this.emit();
    return true;
  }
  private resolvePrediction(online: boolean) {
    const s = this.state;
    const p = s.pred!;
    const now = s.market.coins[p.coin].price;
    const win = (now - p.startPrice) * p.dir > 0;
    s.pred = null;
    if (win) {
      s.cash += p.stake * 1.9;
      s.predStreak++;
      s.stats.predWins++;
      s.stats.predBestStreak = Math.max(s.stats.predBestStreak, s.predStreak);
      this.addXp(3);
      const bonus = s.predStreak === 3 ? 1 : s.predStreak === 5 ? 3 : s.predStreak === 10 ? 10 : s.predStreak > 10 && s.predStreak % 5 === 0 ? 5 : 0;
      if (bonus) this.addGems(bonus);
      if (online) this.toast(`Угадал! +$${(p.stake * 0.9).toFixed(2)}${bonus ? `, серия ${s.predStreak}: +${bonus} алмазов` : ''}`, 'good');
    } else {
      if (online) this.toast(`Не угадал. Серия ${s.predStreak} сброшена`, 'bad');
      s.predStreak = 0;
    }
  }

  // пампы
  pumpBuy(usdAmount: number) {
    const s = this.state;
    const p = s.pump;
    if (!p) return false;
    const room = pumpCap(s) - p.spent;
    const v = Math.min(usdAmount, s.cash, room);
    if (v < 1) return this.result({ ok: false, msg: room < 1 ? 'Лимит на памп исчерпан' : 'Не хватает денег' });
    s.cash -= v;
    p.qty += (v * 0.98) / p.price; // 2% — проскальзывание на мемкоине
    if (!p.spent) s.stats.pumpsJoined++;
    p.spent += v;
    this.emit();
    return true;
  }
  pumpSell() {
    const s = this.state;
    const p = s.pump;
    if (!p || p.qty <= 0) return false;
    const v = p.qty * p.price * 0.98;
    s.cash += v;
    p.got += v;
    p.qty = 0;
    this.toast(`Продано $${p.name} на $${v.toFixed(2)}`, 'good');
    this.emit();
    return true;
  }
  private endPump() {
    const s = this.state;
    const p = s.pump!;
    if (p.qty > 0) { const v = p.qty * p.price * 0.98; s.cash += v; p.got += v; p.qty = 0; }
    if (p.spent > 0) {
      const profit = p.got - p.spent;
      s.stats.pumpProfit += profit;
      if (profit > 0) { s.stats.pumpsWon++; this.addXp(15); }
      this.toast(`Памп $${p.name} закончился: ${profit >= 0 ? '+' : '−'}$${Math.abs(profit).toFixed(2)}`, profit >= 0 ? 'good' : 'bad');
    }
    s.pump = null;
    s.nextPumpIn = 240 + Math.floor(Math.random() * 240);
  }

  // события
  chooseCard(choice: number) {
    const s = this.state;
    if (s.card === null) return;
    this.cardResult = CARDS[s.card].choices[choice].run(s);
    s.card = null;
    s.stats.cardsPlayed++;
    this.addXp(5);
    s.nextCardIn = 200 + Math.floor(Math.random() * 240);
    this.emit();
  }
  dismissCardResult() { this.cardResult = null; this.emit(); }

  // задания
  claimTask(id: number) {
    const s = this.state;
    const t = s.tasks.find((x) => x.id === id);
    if (!t || t.claimed || taskProgress(s, t) < t.n) return;
    t.claimed = true;
    this.addGems(t.gems);
    this.addXp(t.xp);
    s.stats.tasksDone++;
    this.toast(`Задание выполнено: +${t.gems} алмазов, +${t.xp} опыта`, 'good');
    if (s.tasks.every((x) => x.claimed)) { s.tasks = rollTasks(s); s.tasksAt = s.market.tick; }
    this.emit();
  }
  rerollTasks() {
    const s = this.state;
    if (s.gems < 2) return this.result({ ok: false, msg: 'Нужно 2 алмаза' });
    s.gems -= 2;
    s.tasks = rollTasks(s);
    s.tasksAt = s.market.tick;
    this.emit();
    return true;
  }

  // команда
  hire(idx: number) {
    const s = this.state;
    const c = s.candidates[idx];
    if (!c) return false;
    if (s.hires.length >= teamSlots(s)) return this.result({ ok: false, msg: 'Нет свободных мест — переезжай в помещение побольше' });
    const cost = hireCost(s, c.stars);
    if (s.cash < cost) return this.result({ ok: false, msg: 'Не хватает денег на найм' });
    s.cash -= cost;
    s.hires.push({ id: s.nextId++, ...c, level: 1, capital: 0, deposit: 0, history: [] });
    s.candidates.splice(idx, 1);
    s.stats.hiresTotal++;
    this.addXp(10);
    return this.result({ ok: true, msg: `${c.name} в команде! Выдай капитал, чтобы начать торговлю` });
  }
  fund(id: number, amount: number) {
    const s = this.state;
    const h = s.hires.find((x) => x.id === id);
    if (!h) return;
    if (amount > 0) {
      const v = Math.min(amount, s.cash);
      s.cash -= v; h.capital += v; h.deposit += v;
    } else {
      const v = Math.min(-amount, h.capital);
      h.capital -= v; s.cash += v; h.deposit = Math.max(0, h.deposit - v);
    }
    this.emit();
  }
  train(id: number) {
    const s = this.state;
    const h = s.hires.find((x) => x.id === id);
    if (!h || h.level >= MAX_TRAINER_LEVEL) return false;
    const cost = trainCost(h);
    if (s.cash < cost) return this.result({ ok: false, msg: 'Не хватает денег на обучение' });
    s.cash -= cost;
    h.level++;
    this.addXp(5);
    return this.result({ ok: true, msg: `${h.name}: уровень ${h.level}` });
  }
  fire(id: number) {
    const s = this.state;
    const i = s.hires.findIndex((x) => x.id === id);
    if (i < 0) return;
    s.cash += s.hires[i].capital;
    s.hires.splice(i, 1);
    this.emit();
  }
  refreshCandidates() {
    const s = this.state;
    if (s.gems < 3) return this.result({ ok: false, msg: 'Нужно 3 алмаза' });
    s.gems -= 3;
    s.candidates = rollCandidates(s);
    s.candidatesAt = s.market.tick;
    this.emit();
    return true;
  }

  // бусты
  buyBoost(id: BoostId) {
    const s = this.state;
    const d = BOOSTS.find((b) => b.id === id)!;
    if (s.gems < d.gems) return this.result({ ok: false, msg: 'Не хватает алмазов' });
    s.gems -= d.gems;
    if (id === 'shield') s.shields++;
    else s.boosts[id] = Math.max(s.boosts[id] ?? 0, s.market.tick) + d.ticks;
    return this.result({ ok: true, msg: `${d.name} активирован` });
  }
  boostLeft(id: BoostId) { return boostOn(this.state, id) ? this.state.boosts[id]! - this.state.market.tick : 0; }

  dismissAway() { this.away = null; this.emit(); }
  seeLevel() { this.state.levelSeen = this.state.level; this.emit(); }
  toggleSound() { this.state.sound = !this.state.sound; this.emit(); }
  priceOf(c: CoinId) { return bidAsk(this.state.market, c); }
}

function load(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    if (s.v !== 2) return null;
    return { ...newGame(), ...s, stats: { ...newStats(), ...s.stats } };
  } catch {
    return null;
  }
}

export const game = new Game();
(globalThis as unknown as { __game: Game }).__game = game;
