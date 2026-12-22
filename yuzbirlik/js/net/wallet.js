// Oyuncunun ilerlemesi (iOS Wallet.swift ile aynı): olaylar önce burada birikir (`olay-{uid}`), sonra Firestore'a işlenir.
// Altın yalnız oyun puanıdır: satılmaz, aktarılmaz, paraya çevrilmez.
import { fb } from './fb.js';
import { configured } from './config.js';
import { Auth } from './auth.js';
import { apply, claims, dayOf, giftOf, rankOf, GAME_FIELDS, GUEST_MAX, MEMBER_START } from './progress.js';

export const STAKES = [0, 100, 500, 1000, 5000];
export const levelOf = (games, wins) => 1 + Math.floor(Math.sqrt(games + 2 * wins));
const json = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

class WalletState {
  constructor() { this.listeners = new Set(); }
  get uid() { return Auth.uid ?? 'yerel'; }
  get guest() { return Auth.isGuest; }
  get k() { return `olay-${this.uid}`; }
  read() { return json(this.k, []); }
  /** Sunucudaki belge + bekleyen olaylar: ekranda görünen durum. */
  get doc() {
    const base = Auth.profile ?? { chips: this.guest ? GUEST_MAX : MEMBER_START }, sig = localStorage.getItem(this.k) ?? '';
    if (this.memo?.base !== base || this.memo.sig !== sig || this.memo.guest !== this.guest) this.memo = { base, sig, guest: this.guest, doc: this.read().reduce((d, e) => apply(d, e, this.guest), apply(base, { t: '' }, this.guest)) };
    return this.memo.doc;
  }
  get chips() { return this.doc.chips; }
  get games() { return this.doc.games; }
  get wins() { return this.doc.wins; }
  get level() { return levelOf(this.games, this.wins); }
  get rp() { return this.doc.rp; }
  get rank() { return rankOf(this.rp); }

  add(...ev) {
    localStorage.setItem(this.k, JSON.stringify([...this.read(), ...ev.map((e) => ({ ...e, d: dayOf() }))]));
    for (const f of this.listeners) f();
    this.flush();
  }

  /** Aynı masanın girişi, eli ve sonucu bir kez işlenir (yeniden bağlanınca tekrarlanmaz). */
  once(key, ...ev) {
    const k = `bir-${this.uid}`, done = json(k, []);
    if (done.includes(key)) return false;
    done.push(key); localStorage.setItem(k, JSON.stringify(done.slice(-240)));
    this.add(...ev); return true;
  }

  get gift() { return giftOf(this.doc, dayOf()); }
  claimGift() { const g = this.gift; if (!g.ready) return 0; const a = this.chips; this.add({ t: 'd' }); return this.chips - a; }
  get claims() { return claims(this.doc, dayOf()); }
  claim(c) { const a = this.chips; this.add({ t: 'c', id: c.id, n: c.gold, ...(c.kind === 'task' ? { dy: 1 } : {}) }); return this.chips - a; }
  buy(f) { if (this.chips < f.gold) return false; this.add({ t: 'b', id: f.id, n: f.gold }); return true; }

  /** Yarıda bırakılan gerçek maç: dönülmezse sonunculuk sayılır. */
  openMatch(m) { const o = json(`mac-${this.uid}`, null); if (o && o.key !== m.key) this.abandon(); localStorage.setItem(`mac-${this.uid}`, JSON.stringify(m)); }
  closeMatch() { localStorage.removeItem(`mac-${this.uid}`); }
  abandon() { const m = json(`mac-${this.uid}`, null); this.closeMatch(); if (m) this.once(`son-${m.key}`, { t: 'r', m: m.m, pl: 3, on: m.on, sh: m.sh, s: m.s }); }

  async flush() {
    const ev = this.read();
    if (!configured() || !Auth.uid || !Auth.profile || this.busy || !ev.length || Date.now() - (this.wrote ?? 0) < 8500) return;   // kural: iki yazış arası 8 sn
    this.busy = true; Auth.holdProfile = true;
    const uid = Auth.uid, k = this.k, guest = this.guest;
    try {
      const { F, fs } = await fb();
      const ref = F.doc(fs, 'users', uid);
      // sunucudaki güncel belgenin üstüne işlenir: iki cihaz birbirini ezmez
      const r = await F.runTransaction(fs, async (t) => {
        const base = (await t.get(ref)).data();
        let d = apply(base, { t: '' }, guest), n = 0;
        for (const e of ev.slice(0, 40)) {   // kural sınırları: tek yazışta en çok +20.000 altın, +200 puan
          const x = apply(d, e, guest);
          if (n && (x.chips - base.chips > 20000 || x.rp - (base.rp ?? 0) > 200)) break;
          d = x; n++;
        }
        const out = Object.fromEntries(GAME_FIELDS.filter((f) => d[f] !== undefined).map((f) => [f, d[f]]));
        t.update(ref, { ...out, chipAt: F.serverTimestamp() });
        return { n, d };
      });
      this.wrote = Date.now();
      localStorage.setItem(k, JSON.stringify(json(k, []).slice(r.n)));
      if (Auth.uid === uid) Auth.applyProfile(r.d);
    } catch (e) { this.lastError = e; /* kural (8 sn) ya da bağlantı: sonra yeniden denenir */ } finally {
      this.busy = false; Auth.holdProfile = false;
      const h = Auth.heldProfile; Auth.heldProfile = null;
      if (h && Auth.uid === uid) Auth.applyProfile(h);
      for (const f of this.listeners) f();
    }
  }
}
export const Wallet = new WalletState();
setInterval(() => Wallet.flush(), 9000);
