// Игровой цикл, сохранение, офлайн-прогресс и действия игрока.
import { change24, COIN_IDS, tickMarket, type CoinId } from './market';
import { BASES, incomePerSec, ITEMS, itemCost, offlineCapSec, SKILLS, tapValue } from './economy';
import { newGame, type BotType, type GameState } from './state';
import { CHAPTERS, chapterDone, SCAMS, unlockedChapter } from './chapters';
import {
  botProfitTotal, botsValue, cancelOrder, createBot, marketBuy, marketSell, netWorth, placeOrder, processOrders, stepBots, stopBot,
  type Result,
} from './trading';

const SAVE_KEY = 'hamster-trader-save-v1';

export interface Toast { id: number; text: string; kind: 'good' | 'bad' | 'info' }
export interface AwaySummary { seconds: number; capped: boolean; income: number; worthBefore: number; worthAfter: number; botsDelta: number; filled: number }

type Listener = () => void;

class Game {
  state: GameState;
  version = 0;
  toasts: Toast[] = [];
  away: AwaySummary | null = null;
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

  // ---------- цикл ----------
  private tickOnce(online: boolean) {
    const s = this.state;
    const news = tickMarket(s.market, s.skills.news ? 0 : 8);
    if (s.features.news && news.length) {
      s.news = [...news.reverse(), ...s.news].slice(0, 12);
      if (online) for (const n of news) this.toast(`Новость: ${n.title}`, n.good ? 'good' : 'bad');
    }
    const filled = processOrders(s);
    if (online) for (const o of filled) this.toast(`Исполнен ордер: ${o.kind === 'stop' ? 'стоп-лосс' : o.side === 'buy' ? 'лимитная покупка' : 'тейк-профит'} ${o.coin}`, 'good');
    stepBots(s);
    s.cash += incomePerSec(s);
    s.stats.playSec++;
    if (online && s.features.scams && !s.scam && --s.nextScamIn <= 0) {
      s.scam = { kind: Math.floor(Math.random() * SCAMS.length), until: s.market.tick + 60 };
    }
    if (s.scam && s.market.tick > s.scam.until) {
      s.scam = null;
      s.nextScamIn = 300 + Math.floor(Math.random() * 300);
    }
    if (s.market.tick % 5 === 0) {
      s.stats.maxWorth = Math.max(s.stats.maxWorth, netWorth(s));
      s.stats.repProfit = s.stats.realized + botProfitTotal(s);
    }
    return filled.length;
  }

  /** Догоняем реальное время. Вызывается раз в секунду и при возвращении во вкладку. */
  advance(now = Date.now()) {
    const s = this.state;
    let due = Math.floor((now - s.lastTickAt) / 1000);
    if (due <= 0) return;
    if (due > 90) {
      const cap = offlineCapSec(s);
      const capped = due > cap;
      due = Math.min(due, cap);
      const worthBefore = netWorth(s);
      const botsBefore = botsValue(s);
      let filled = 0;
      const ips = incomePerSec(s);
      for (let i = 0; i < due; i++) filled += this.tickOnce(false);
      this.away = {
        seconds: due, capped, income: ips * due, worthBefore, worthAfter: netWorth(s),
        botsDelta: botsValue(s) - botsBefore, filled,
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
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch { /* хранилище недоступно — играем без сохранения */ }
  }

  reset() {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ничего */ }
    this.state = newGame();
    this.away = null;
    this.emit();
  }

  // ---------- действия ----------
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
    this.emit();
    return true;
  }

  upgradeBase() {
    const s = this.state;
    const next = BASES[s.baseLevel + 1];
    if (!next) return false;
    if (unlockedChapter(s) < next.chapter) return this.result({ ok: false, msg: 'Переезд откроется дальше по обучению' });
    if (s.cash < next.cost) return this.result({ ok: false, msg: 'Не хватает денег на переезд' });
    s.cash -= next.cost;
    s.baseLevel++;
    return this.result({ ok: true, msg: `Переезд: ${next.name}!` });
  }

  buySkill(id: string) {
    const s = this.state;
    const def = SKILLS.find((d) => d.id === id)!;
    if (s.skills[id]) return false;
    if (def.req && !s.skills[def.req]) return this.result({ ok: false, msg: 'Сначала изучи предыдущий навык' });
    if (s.knowledge < def.cost) return this.result({ ok: false, msg: 'Не хватает знаний' });
    s.knowledge -= def.cost;
    s.skills[id] = true;
    return this.result({ ok: true, msg: `Навык «${def.name}» изучен` });
  }

  buy(coin: CoinId, usd: number) { return this.result(marketBuy(this.state, coin, usd)); }
  sell(coin: CoinId, qty: number) { return this.result(marketSell(this.state, coin, qty)); }
  order(coin: CoinId, side: 'buy' | 'sell', kind: 'limit' | 'stop', price: number, amount: number) {
    return this.result(placeOrder(this.state, coin, side, kind, price, amount));
  }
  cancel(id: number) { cancelOrder(this.state, id); this.emit(); }
  launchBot(type: BotType, coin: CoinId, capital: number) { return this.result(createBot(this.state, type, coin, capital)); }
  removeBot(id: number) { return this.result(stopBot(this.state, id)); }

  setCoin(c: CoinId) { this.state.coin = c; this.emit(); }
  setTf(tf: number) {
    this.state.tf = tf;
    if (tf === 12) this.state.stats.tf1h++;
    this.emit();
  }
  toggleSound() { this.state.sound = !this.state.sound; this.emit(); }

  // ---------- обучение ----------
  /** Глава, урок которой ещё не показан (для модального окна совы). */
  pendingLesson(): number | null {
    const s = this.state;
    return s.lessonSeen[s.chapter] ? null : s.chapter;
  }
  finishLesson(i: number) {
    const s = this.state;
    if (!s.lessonSeen[i]) {
      s.lessonSeen[i] = true;
      for (const f of CHAPTERS[i].unlocks) s.features[f] = true;
      s.knowledge += 2;
    }
    this.emit();
  }
  claim(questId: string) {
    const s = this.state;
    const ch = CHAPTERS[s.chapter];
    const q = ch?.quests.find((x) => x.id === questId);
    if (!q || s.claimed[q.id]) return;
    const [v, t] = q.progress(s);
    if (v < t) return;
    s.claimed[q.id] = true;
    s.knowledge += q.know;
    if (q.cash) s.cash += q.cash;
    this.toast(`Награда: +${q.know} знаний${q.cash ? ` и +$${q.cash}` : ''}`, 'good');
    this.checkChapter();
    this.emit();
  }
  answer(qid: string, idx: number) {
    const s = this.state;
    if (s.quiz[qid] !== undefined) return;
    s.quiz[qid] = idx;
    const q = CHAPTERS.flatMap((c) => c.quiz).find((x) => x.id === qid);
    if (q && q.correct === idx) s.knowledge += 5;
    this.checkChapter();
    this.emit();
  }
  private checkChapter() {
    const s = this.state;
    if (chapterDone(s, s.chapter) && s.chapter < CHAPTERS.length - 1) {
      s.chapter++;
      this.toast(`Новая глава: «${CHAPTERS[s.chapter].title}»`, 'good');
    }
  }

  resolveScam(accept: boolean) {
    const s = this.state;
    if (!s.scam) return;
    const def = SCAMS[s.scam.kind];
    if (accept) {
      const loss = s.cash * def.lossShare;
      s.cash -= loss;
      for (const id of COIN_IDS) {
        const h = s.holdings[id];
        h.qty *= 1 - def.lossShare;
        h.cost *= 1 - def.lossShare;
      }
      s.stats.scamsAccepted++;
      this.toast(`Ты потерял ${Math.round(def.lossShare * 100)}% денег и монет. ${def.lesson}`, 'bad');
    } else {
      s.stats.scamsRejected++;
      s.knowledge += 3;
      this.toast(`Верно! +3 знания. ${def.lesson}`, 'good');
    }
    s.scam = null;
    s.nextScamIn = 400 + Math.floor(Math.random() * 400);
    this.emit();
  }
  dismissAway() { this.away = null; this.emit(); }
}

function load(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    if (s.v !== 1) return null;
    return { ...newGame(), ...s, stats: { ...newGame().stats, ...s.stats } };
  } catch {
    return null;
  }
}

export const game = new Game();
export { change24 };

// Для отладки из консоли браузера
(globalThis as unknown as { __game: Game }).__game = game;
