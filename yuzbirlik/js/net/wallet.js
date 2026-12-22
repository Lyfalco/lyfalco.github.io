// Altın ve istatistik (iOS Wallet.swift ile aynı). Altın yalnız oyun puanıdır: satılmaz, aktarılmaz, paraya çevrilmez.
// Değişiklik önce burada birikir (cuzdan-{uid}), sonra Firestore'a yazılır; yazılamazsa birikmeye devam eder.
import { fb } from './fb.js';
import { configured } from './config.js';
import { Auth } from './auth.js';

export const STAKES = [0, 100, 500, 1000, 5000];
export const DAILY = 1000;
const day = () => new Date().toLocaleDateString('sv-SE');
export const levelOf = (games, wins) => 1 + Math.floor(Math.sqrt(games + 2 * wins));

class WalletState {
  get uid() { return Auth.uid ?? 'yerel'; }
  get k() { return `cuzdan-${this.uid}`; }
  read() { try { return { chips: 0, games: 0, wins: 0, ...JSON.parse(localStorage.getItem(this.k)) }; } catch { return { chips: 0, games: 0, wins: 0 }; } }
  save(p) { localStorage.setItem(this.k, JSON.stringify(p)); }
  base(f, d = 0) { return Auth.profile?.[f] ?? d; }
  get chips() { return Math.max(0, this.base('chips', 10000) + this.read().chips); }
  get games() { return this.base('games') + this.read().games; }
  get wins() { return this.base('wins') + this.read().wins; }
  get level() { return levelOf(this.games, this.wins); }

  add(d) {
    const p = this.read();
    for (const f of ['chips', 'games', 'wins']) p[f] += d[f] ?? 0;
    this.save(p); this.flush();
  }

  /** Aynı masanın girişi ve ödülü bir kez işlenir (yeniden bağlanınca tekrarlanmaz). */
  once(key, d) {
    const k = `bir-${this.uid}`;
    let done = []; try { done = JSON.parse(localStorage.getItem(k)) ?? []; } catch { /* boş */ }
    if (done.includes(key)) return false;
    done.push(key); localStorage.setItem(k, JSON.stringify(done.slice(-60)));
    this.add(d); return true;
  }

  get dailyReady() { return localStorage.getItem(`gunluk-${this.uid}`) !== day(); }
  claimDaily() {
    if (!this.dailyReady) return false;
    localStorage.setItem(`gunluk-${this.uid}`, day()); this.add({ chips: DAILY }); return true;
  }

  async flush() {
    const p = this.read();
    if (!configured() || !Auth.uid || !Auth.profile || this.busy || !(p.chips || p.games || p.wins)) return;
    this.busy = true; Auth.holdProfile = true;
    const uid = Auth.uid, k = this.k;
    try {
      const { F, fs } = await fb();
      const step = Math.min(p.chips, 20000), games = Math.min(p.games, 50), wins = Math.min(p.wins, games);   // kural sınırları
      const ref = F.doc(fs, 'users', uid);
      // sunucudaki güncel bakiyenin üstüne işlenir: iki cihaz birbirini ezmez
      const v = await F.runTransaction(fs, async (t) => {
        const d = (await t.get(ref)).data();
        const n = { chips: Math.max(0, d.chips + step), games: (d.games ?? 0) + games, wins: (d.wins ?? 0) + wins };
        t.update(ref, { ...n, chipAt: F.serverTimestamp() });
        return n;
      });
      const now = JSON.parse(localStorage.getItem(k));
      localStorage.setItem(k, JSON.stringify({ chips: now.chips - step, games: now.games - games, wins: now.wins - wins }));
      if (Auth.uid === uid) Auth.applyProfile(v);
    } catch { /* kural (8 sn) ya da bağlantı: sonra yeniden denenir */ } finally {
      this.busy = false; Auth.holdProfile = false;
      const h = Auth.heldProfile; Auth.heldProfile = null;
      if (h && Auth.uid === uid) Auth.applyProfile(h);
    }
  }
}
export const Wallet = new WalletState();
setInterval(() => Wallet.flush(), 9000);
