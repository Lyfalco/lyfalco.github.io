// Arkadaşlar, çevrimiçi durumu, masaya davet, sıralama (iOS Services/Social.swift ile aynı).
// Arkadaşlık Firestore `friends/{küçük_büyük}`; durum RTDB `presence/{uid}`; davet RTDB `invites/{kime}/{kimden}`.
import { fb } from './fb.js';
import { Auth } from './auth.js';
import { Wallet } from './wallet.js';
import { RULES_VERSION } from './online.js';

const pair = (a, b) => (a < b ? [a, b] : [b, a]);
export const INVITE_LIFE = 120000;

class SocialState {
  constructor() { this.reset(); this.listeners = new Set(); this.users = new Map(); }
  reset() { this.uid = null; this.links = []; this.status = new Map(); this.invites = []; this.offs = []; this.watch = new Map(); this.ready = false; }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  emit() { for (const f of this.listeners) f(); }

  async start() {
    if (this.uid === Auth.uid) return;
    this.stop(); if (!Auth.uid) return;
    const uid = this.uid = Auth.uid, { F, fs, D, db } = await fb();
    if (this.uid !== uid) return;
    this.offs.push(F.onSnapshot(F.query(F.collection(fs, 'friends'), F.where('users', 'array-contains', uid)), async (s) => {
      this.links = s.docs.map((d) => { const v = d.data(); return { id: d.id, uid: v.users.find((x) => x !== uid), s: v.s, mine: v.by === uid }; });
      await Promise.all(this.links.map((l) => this.user(l.uid)));
      const ok = new Set(this.friends.map((f) => f.uid));
      for (const [k, off] of this.watch) if (!ok.has(k)) { off(); this.watch.delete(k); this.status.delete(k); }
      for (const k of ok) if (!this.watch.has(k)) this.watch.set(k, D.onValue(D.ref(db, `presence/${k}`), (x) => { this.status.set(k, x.val()); this.emit(); }, () => {}));
      if (ok.size > (Wallet.doc.st?.fr ?? 0)) Wallet.add({ t: 'x', k: 'fr', n: ok.size });
      this.ready = true; this.emit();
    }, (e) => { console.warn('arkadaş', e.code); this.ready = true; this.emit(); }));
    const me = D.ref(db, `presence/${uid}`);
    this.offs.push(D.onValue(D.ref(db, '.info/connected'), (s) => {
      if (s.val() !== true) return;
      D.onDisconnect(me).set({ on: false, t: D.serverTimestamp() }).catch(() => {}); this.here();
    }));
    this.offs.push(D.onValue(D.ref(db, `invites/${uid}`), (s) => {
      const out = []; s.forEach((c) => { out.push({ from: c.key, ...c.val() }); });
      this.invites = out; this.emit();
    }, () => {}));
  }
  stop() { for (const f of this.offs) f(); for (const f of this.watch.values()) f(); const u = this.users, l = this.listeners; this.reset(); this.users = u; this.listeners = l; }

  /** Çevrimiçiyim; oturduğum bekleyen masaya arkadaşlarım katılabilir. */
  async here(table = this.table ?? null) {
    this.table = table; if (!this.uid) return;
    const { D, db } = await fb();
    D.set(D.ref(db, `presence/${this.uid}`), { on: true, t: D.serverTimestamp(), ...(table ? { table } : {}) }).catch(() => {});
  }

  async user(uid, fresh = false) {
    if (!fresh && this.users.has(uid)) return this.users.get(uid);
    const { F, fs } = await fb();
    try { const s = await F.getDoc(F.doc(fs, 'users', uid)); if (s.exists()) this.users.set(uid, { uid, ...s.data() }); } catch { /* bağlantı yok */ }
    return this.users.get(uid) ?? null;
  }

  row(l) { const st = this.status.get(l.uid); return { ...l, doc: this.users.get(l.uid) ?? { name: 'Oyuncu' }, online: !!st?.on, table: st?.on ? st.table ?? null : null, seen: st?.t ?? 0 }; }
  get friends() { return this.links.filter((l) => l.s === 'ok').map((l) => this.row(l)).sort((a, b) => (b.online - a.online) || String(a.doc.name).localeCompare(b.doc.name, 'tr')); }
  get requests() { return this.links.filter((l) => l.s === 'wait' && !l.mine).map((l) => this.row(l)); }
  get sent() { return this.links.filter((l) => l.s === 'wait' && l.mine).map((l) => this.row(l)); }
  /** 'ok' | 'wait' (gönderdim) | 'ask' (bana geldi) | 'block' | null */
  relation(uid) { const l = this.links.find((x) => x.uid === uid); return !l ? null : (l.s === 'wait' && !l.mine ? 'ask' : l.s); }
  /** Geçerli davetler: arkadaştan gelmiş, süresi dolmamış. */
  get calls() { return this.invites.filter((i) => Date.now() - (i.t ?? 0) < INVITE_LIFE && i.v === RULES_VERSION && this.relation(i.from) === 'ok'); }

  async ref(uid) { const { F, fs } = await fb(), p = pair(this.uid, uid); return { F, p, r: F.doc(fs, 'friends', p.join('_')) }; }
  /** Arkadaş ekle. Dönen metin kullanıcıya gösterilir. */
  async request(uid) {
    if (uid === this.uid) return 'Bu senin kodun';
    const { F, p, r } = await this.ref(uid), rel = this.relation(uid);
    if (rel === 'ok') return 'Zaten arkadaşsınız';
    if (rel === 'wait') return 'İstek zaten gönderildi';
    if (rel === 'block') return 'Bu oyuncu eklenemiyor';
    if (rel === 'ask') { await this.accept(uid); return 'Artık arkadaşsınız'; }
    try { await F.setDoc(r, { users: p, s: 'wait', by: this.uid, at: F.serverTimestamp() }); return 'Arkadaşlık isteği gönderildi'; } catch { return 'İstek gönderilemedi'; }
  }
  async addByCode(code) {
    const { F, fs } = await fb();
    let s; try { s = await F.getDocs(F.query(F.collection(fs, 'users'), F.where('code', '==', code), F.limit(1))); } catch { return 'Bağlantı yok, tekrar dene'; }
    if (s.empty) return 'Bu kodla oyuncu bulunamadı';
    const d = s.docs[0]; this.users.set(d.id, { uid: d.id, ...d.data() });
    return this.request(d.id);
  }
  async accept(uid) { const { F, r } = await this.ref(uid); await F.updateDoc(r, { s: 'ok', by: this.uid, at: F.serverTimestamp() }).catch(() => {}); }
  async remove(uid) { const { F, r } = await this.ref(uid); await F.deleteDoc(r).catch(() => {}); }
  async block(uid) {
    const { F, p, r } = await this.ref(uid), v = { s: 'block', by: this.uid, at: F.serverTimestamp() };
    await (this.relation(uid) ? F.updateDoc(r, v) : F.setDoc(r, { users: p, ...v })).catch(() => {});
  }

  // ---- davet
  async invite(uid, s) {
    const { D, db } = await fb();
    try {
      await D.set(D.ref(db, `invites/${uid}/${this.uid}`), { name: Auth.name, ...(Auth.photo ? { photo: Auth.photo } : {}), table: s.tableId, mode: s.mode, stake: s.stake, len: s.len, v: RULES_VERSION, t: D.serverTimestamp() });
      return true;
    } catch { return false; }
  }
  async dismiss(from) { this.invites = this.invites.filter((i) => i.from !== from); this.emit(); const { D, db } = await fb(); D.remove(D.ref(db, `invites/${this.uid}/${from}`)).catch(() => {}); }

  /** En iyi oyuncular (rütbe puanına göre; misafirler listeye girmez). */
  async top() {
    const { F, fs } = await fb();
    const s = await F.getDocs(F.query(F.collection(fs, 'users'), F.orderBy('rp', 'desc'), F.limit(60)));
    return s.docs.map((d) => ({ uid: d.id, ...d.data() })).filter((d) => d.rp > 0 && d.provider !== 'guest').slice(0, 50);
  }
}
export const Social = new SocialState();
