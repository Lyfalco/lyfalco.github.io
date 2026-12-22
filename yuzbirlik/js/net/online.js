// OnlineSession.swift'in web karşılığı (docs/PROTOKOL.md). Masa = tohum + sıralı hamle listesi.
import { fb } from './fb.js';
import { Auth } from './auth.js';
import { Wallet } from './wallet.js';
import { cleanPhoto } from './avatar.js';
import { frameOf, FRAMES } from './progress.js';

// Kural sürümü: motor değişince artar; farklı kurallı istemciler aynı masaya düşmez (iOS rulesVersion ile aynı).
export const RULES_VERSION = '-v3';
const CODES = `ozel${RULES_VERSION}`;
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const cleanCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const key = (i) => `s${i}`;
const empty = () => ({ uid: null, name: 'Boş', level: 1, bot: false, online: false });
const botNames = ['Deniz', 'Ece', 'Kaan', 'Zeynep', 'Arda', 'Elif', 'Emre', 'Derin', 'Can', 'Nil'];

export class OnlineSession {
  /** opts.kind: 'quick' hemen oyna | 'create' masa kur | 'join' listeden (id, seat: dokunulan sandalye) | 'code' özel (code) | 'rejoin' masana dön (id)
   *  opts.stake giriş çipi, opts.len 101'de el sayısı / klasikte başlangıç puanı, opts.priv özel masa */
  constructor(mode, opts = {}) {
    this.mode = mode;                 // 'classic' | 'okey101'
    this.opts = { kind: 'quick', stake: 0, len: mode === 'classic' ? 20 : 3, priv: false, ...opts };
    this.stake = this.opts.stake; this.len = this.opts.len; this.priv = this.opts.priv; this.code = null; this.wait = 8;
    this.onSay = null;
    this.state = 'searching';         // searching | waiting | playing | failed | closed
    this.waitingCount = 0; this.error = null;
    this.seats = [empty(), empty(), empty(), empty()];
    this.tableId = null; this.seed = 0n; this.mySeat = 0;
    this.applied = 0; this.lastMoveAt = Date.now();
    this.pending = new Map(); this.unsubs = [];
    this.onMove = null; this.onReset = null; this.onChange = null;
  }

  get uid() { return Auth.uid; }
  get isHost() {
    const first = this.seats.findIndex((s) => !s.bot && s.online && s.uid);
    return first >= 0 && first === this.mySeat;
  }
  local(g) { return (g - this.mySeat + 4) % 4; }
  global(l) { return (l + this.mySeat) % 4; }
  changed() { this.onChange?.(this); }

  me() { return { uid: this.uid, name: Auth.name, level: Wallet.level, bot: false, online: true, rp: Wallet.rp, frame: frameOf(Wallet.doc), ...(Auth.photo ? { photo: Auth.photo } : {}) }; }

  async start() {
    try {
      const { D, db } = await fb();
      this.D = D; this.db = db;
      if (!this.uid) throw new Error('giriş yok');
      const o = this.opts;
      if (o.kind === 'rejoin') { await this.rejoin(o.id); return; }
      if (o.kind === 'join' || o.kind === 'code') {
        let id = o.id;
        if (o.kind === 'code') {
          const c = (await D.get(D.ref(db, `lobby/${CODES}/${cleanCode(o.code)}`))).val();
          if (!c) { this.fail('Bu kodla açık masa yok'); return; }
          id = c.table; if (c.mode) this.mode = c.mode;
        }
        if (await this.tryJoin(id)) { await this.attach(); return; }
        if (!this.poor && o.kind === 'join') D.remove(D.ref(db, this.lobbyPath(id))).catch(() => {});
        this.fail(this.poor ? 'Bu masa için altının yetmiyor' : 'Masa dolmuş ya da kapanmış'); return;
      }
      if (o.kind === 'quick') {
        const snap = await D.get(D.query(D.ref(db, `lobby/${this.mode}${RULES_VERSION}`), D.limitToLast(40)));
        const ids = []; snap.forEach((c) => { const v = c.val(); if (v?.status === 'waiting' && (v.stake ?? 0) === this.stake) ids.push(c.key); });
        for (const id of ids) {
          if (await this.tryJoin(id)) { await this.attach(); return; }
          try { await D.remove(D.ref(db, this.lobbyPath(id))); } catch { /* başkasının */ }
        }
      }
      await this.create();
      await this.attach();
    } catch (e) {
      console.warn('online', e);
      this.state = 'failed'; this.error = 'Sunucuya bağlanılamadı'; this.changed();
    }
  }

  lobbyPath(id = this.tableId) { return `lobby/${this.mode}${RULES_VERSION}/${id}`; }
  fail(msg) { this.state = 'failed'; this.error = msg; this.changed(); }

  /** Kopan ya da çıkılan masaya dönüş: üyeysem ve oyun sürüyorsa hamleler baştan oynatılır. */
  async rejoin(id) {
    const { D, db } = this;
    const t = (await D.get(D.ref(db, `tables/${id}`))).val();
    if (!t || t.status !== 'playing' || t.members?.[this.uid] === undefined) { OnlineSession.forget(); this.fail('Masa bitmiş'); return; }
    this.tableId = id; this.mySeat = t.members[this.uid];
    await this.attach();
  }

  static remember(id, mode) { localStorage.setItem('sonMasa', JSON.stringify({ id, mode, t: Date.now(), uid: Auth.uid })); }
  static forget() { localStorage.removeItem('sonMasa'); }
  /** Dönülebilecek masa var mı? { id, mode } | null */
  static async last() {
    let m; try { m = JSON.parse(localStorage.getItem('sonMasa')); } catch { return null; }
    if (!m || m.uid !== Auth.uid || Date.now() - m.t > 3 * 3600e3) { Wallet.abandon(); return null; }
    try {
      const { D, db } = await fb();
      if ((await D.get(D.ref(db, `tables/${m.id}/status`))).val() === 'playing') return m;
    } catch { return null; }
    OnlineSession.forget(); Wallet.abandon(); return null;
  }

  /** Masalar listesini dinle. cb([{ id, name, level, stake, len, n, status }]) → durdurma işlevi */
  static async watch(mode, cb) {
    const { D, db } = await fb();
    return D.onValue(D.query(D.ref(db, `lobby/${mode}${RULES_VERSION}`), D.limitToLast(40)), (snap) => {
      const out = [];
      snap.forEach((c) => { const v = c.val(); if (v?.name && Date.now() - (v.created ?? 0) < 3 * 3600e3) out.push({ id: c.key, ...v, seats: OnlineSession.listSeats(v) }); });
      cb(out.sort((a, b) => (a.status === b.status ? b.created - a.created : (a.status === 'waiting' ? -1 : 1))));
    }, () => cb([]));
  }

  /** Listedeki masanın sandalyeleri; eski sürümün masasında yalnız sayı var. */
  static listSeats(v) {
    return [0, 1, 2, 3].map((i) => {
      if (!v.seats) return i < (v.n ?? 1) ? { name: i ? 'Oyuncu' : v.name, photo: null, bot: false } : null;
      const s = v.seats[key(i)];
      return s ? { name: String(s.name ?? 'Oyuncu'), photo: cleanPhoto(s.photo), bot: !!s.bot } : null;
    });
  }

  async tryJoin(id) {
    const { D, db } = this;
    let seat = -1; this.poor = false;
    const chips = Wallet.chips;
    const me = this.me(), uid = this.uid;
    let r;
    try { r = await D.runTransaction(D.ref(db, `tables/${id}`), (t) => {
      if (t === null) return t;   // önbellek boş: sunucu değeriyle yeniden çalışır
      if (t.status !== 'waiting' || !t.seats) return undefined;
      if (t.members && t.members[uid] !== undefined) { seat = t.members[uid]; return t; }
      if ((t.stake ?? 0) > chips) { this.poor = true; return undefined; }
      const free = [this.opts.seat ?? 0, 0, 1, 2, 3].find((i) => !t.seats[key(i)]);
      if (free === undefined) return undefined;
      t.seats[key(free)] = me;
      t.members = t.members ?? {}; t.members[uid] = free;
      seat = free;
      return t;
    }, { applyLocally: false }); } catch { return false; }   // başlamış masa okunamaz
    if (!r.committed || seat < 0) return false;
    this.tableId = id; this.mySeat = seat;
    return true;
  }

  async create() {
    const { D, db } = this;
    const ref = D.push(D.ref(db, 'tables'));
    // 1 … 2^52 (iOS ile aynı aralık)
    const seed = BigInt(Math.floor(Math.random() * 2 ** 26)) * 67108864n + BigInt(Math.floor(Math.random() * 2 ** 26)) + 1n;
    this.seed = seed;
    const o = this.opts;
    this.wait = o.kind === 'quick' ? 8 : (o.priv ? 0 : 45);   // 0: ev sahibi başlatana dek beklenir
    if (o.priv) {
      for (let k = 0; k < 5 && !this.code; k++) {
        const c = Array.from({ length: 5 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
        if (!(await D.get(D.ref(db, `lobby/${CODES}/${c}`))).exists()) this.code = c;
      }
    }
    await D.set(ref, { mode: this.mode, status: 'waiting', seed: String(seed), created: D.serverTimestamp(),
      stake: this.stake, len: this.len, wait: this.wait, ...(this.code ? { code: this.code } : {}),
      seats: { [key(0)]: this.me() }, members: { [this.uid]: 0 } });
    if (this.code) {
      const c = D.ref(db, `lobby/${CODES}/${this.code}`);
      await D.set(c, { table: ref.key, mode: this.mode, created: D.serverTimestamp() });
      D.onDisconnect(c).remove().catch(() => {});
    }
    this.tableId = ref.key; this.mySeat = 0;
  }

  async attach() {
    const { D, db } = this;
    const base = `tables/${this.tableId}`;
    const meta = (await D.get(D.ref(db, base))).val() ?? {};
    this.stake = meta.stake ?? 0; this.len = meta.len ?? (this.mode === 'classic' ? 20 : 7);
    this.wait = meta.wait ?? 8; this.code = meta.code ?? null; this.priv = !!this.code; this.created = meta.created ?? Date.now();
    this.status = meta.status;
    const online = D.ref(db, `${base}/seats/${key(this.mySeat)}/online`);
    const here = async () => {
      try { await D.onDisconnect(online).set(false); await D.set(online, true); } catch { /* */ }
    };
    await here();
    if (this.state === 'closed') { this.state = 'waiting'; this.leave(); return; }   // beklerken vazgeçildi
    let first = true;   // bağlantı kopup gelince koltuğu ve liste kaydını yeniden aç
    this.unsubs.push(D.onValue(D.ref(db, '.info/connected'), (s) => {
      if (first) { first = false; return; }
      if (s.val() !== true || this.over || this.state === 'closed') return;
      here(); this.pubSig = null; this.pubHook = null; this.publish();
    }));
    this.unsubs.push(D.onValue(D.ref(db, `${base}/seats`), (s) => this.readSeats(s.val() ?? {})));
    this.unsubs.push(D.onValue(D.ref(db, `${base}/status`), (s) => this.statusChanged(s.val())));
    this.state = 'waiting'; this.waitingCount = 1; this.changed();
    if (this.wait > 0) setTimeout(() => this.fillAndStart(), this.wait * 1000);
  }

  readSeats(v) {
    this.seats = [0, 1, 2, 3].map((i) => {
      const d = v[key(i)];
      return d ? { uid: d.uid ?? null, name: d.name ?? 'Oyuncu', level: d.level ?? 1, bot: !!d.bot, online: !!d.online, photo: cleanPhoto(d.photo), rp: Number(d.rp) || 0, frame: FRAMES.some((f) => f.id === d.frame) ? d.frame : null } : empty();
    });
    if (this.state === 'waiting') {
      this.waitingCount = this.seats.filter((s) => s.uid && !s.bot).length;
      if (this.waitingCount === 4) this.fillAndStart();
    }
    this.publish();
    if (this.isHost && !this.wasHost) this.onHost?.();   // ev sahipliği bize geçti: botları artık biz oynarız
    this.wasHost = this.isHost;
    this.changed();
  }

  /** Ev sahibi masayı listede güncel tutar; bağlantısı koparsa kayıt silinir, yeni ev sahibi yeniden yazar. */
  publish() {
    if (this.priv || !this.tableId || !this.isHost || this.over || this.state === 'closed') return;
    const { D, db } = this, me = this.seats[this.mySeat];
    const v = { created: this.created, name: me.name, level: me.level, stake: this.stake, len: this.len,
      n: this.seats.filter((x) => x.uid && !x.bot && x.online).length, status: this.status === 'playing' ? 'playing' : 'waiting', seats: {} };
    this.seats.forEach((x, i) => { if (x.uid || x.bot) v.seats[key(i)] = { name: x.name, bot: x.bot, ...(x.photo ? { photo: x.photo } : {}) }; });
    const sig = JSON.stringify(v);
    if (sig === this.pubSig) return;
    this.pubSig = sig;
    const ref = D.ref(db, this.lobbyPath());
    if (!this.pubHook) { this.pubHook = D.onDisconnect(ref); this.pubHook.remove().catch(() => {}); }
    D.set(ref, v).catch(() => {});
  }

  unpublish() {
    const { D, db } = this;
    this.pubHook?.cancel().catch(() => {}); this.pubHook = null; this.pubSig = null;
    D.remove(D.ref(db, this.lobbyPath())).catch(() => {});
    if (this.code) D.remove(D.ref(db, `lobby/${CODES}/${this.code}`)).catch(() => {});
  }

  async fillAndStart() {
    if (!this.tableId || this.state !== 'waiting' || !this.isHost) return;
    const { D, db } = this;
    const names = botNames.slice().sort(() => Math.random() - 0.5);
    try {
      await D.runTransaction(D.ref(db, `tables/${this.tableId}`), (t) => {
        if (t === null) return t;
        if (t.status !== 'waiting') return undefined;
        t.seats = t.seats ?? {};
        for (let i = 0; i < 4; i++) if (!t.seats[key(i)]) t.seats[key(i)] = { name: names.pop() ?? 'Bot', level: 3 + Math.floor(Math.random() * 38), bot: true, online: true };
        t.status = 'playing';
        return t;
      }, { applyLocally: false });
      if (this.code) await D.remove(D.ref(db, `lobby/${CODES}/${this.code}`));
    } catch (e) { console.warn('başlatma', e); }
  }

  async statusChanged(status) {
    this.status = status;
    if (status === 'playing') this.publish();
    if (status !== 'playing' || this.state === 'playing') {
      if (status === null && this.state !== 'closed' && this.state !== 'searching') { this.state = 'failed'; this.error = 'Masa kapandı'; this.changed(); }
      return;
    }
    const { D, db } = this;
    const s = (await D.get(D.ref(db, `tables/${this.tableId}/seed`))).val();
    this.seed = BigInt(s);
    OnlineSession.remember(this.tableId, this.mode);
    this.state = 'playing'; this.changed();
    this.listenMoves();
  }

  listenMoves() {
    const { D, db } = this;
    const q = D.query(D.ref(db, `tables/${this.tableId}/moves`), D.orderByKey());
    setTimeout(() => { this.live = true; }, 1500);   // eski mesajlar yeniden gösterilmez
    this.unsubs.push(D.onChildAdded(q, (snap) => {
      const d = snap.val();
      if (snap.key[0] === 'x') { if (this.live && d) this.hear(d); return; }
      const n = Number(snap.key);
      if (d && Number.isInteger(n) && typeof d.s === 'number' && typeof d.m === 'string') this.receive(n, d.s, d.m);
    }));
  }

  receive(n, s, m) {
    this.lastMoveAt = Date.now();
    if (n < this.applied) return;   // kendi yazdığımız ya da eski
    this.pending.set(n, [s, m]);
    while (this.pending.has(this.applied)) {
      const [s2, m2] = this.pending.get(this.applied); this.pending.delete(this.applied);
      if (this.onMove?.(s2, m2) === false) { this.resync(); return; }
      this.applied++;
    }
  }

  // Hazır mesaj: hamle yolunda `x…` anahtarıyla durur, motora girmez.
  hear(d) { try { const i = JSON.parse(d.m).say; if (Number.isInteger(i)) this.onSay?.(d.s, i); } catch { /* bozuk */ } }
  say(i) {
    if (!this.tableId || Date.now() - (this.saidAt ?? 0) < 1500) return;
    this.saidAt = Date.now();
    const k = `x${Date.now()}${Math.floor(Math.random() * 900 + 100)}`;
    this.D.set(this.D.ref(this.db, `tables/${this.tableId}/moves/${k}`), { s: this.mySeat, m: JSON.stringify({ say: i }), u: this.uid, t: this.D.serverTimestamp() }).catch(() => {});
  }

  /** Yerelde uygulanmış hamleyi yaz; aynı numaraya başkası yazdıysa baştan kur. */
  sent(globalSeat, json) {
    if (!this.tableId) return;
    const n = this.applied++;
    this.lastMoveAt = Date.now();
    const { D, db } = this;
    const k = String(n).padStart(6, '0');
    D.set(D.ref(db, `tables/${this.tableId}/moves/${k}`), { s: globalSeat, m: json, u: this.uid, t: D.serverTimestamp() })
      .catch(() => this.resync());
  }

  async resync() {
    if (!this.tableId) return;
    this.applied = 0; this.pending.clear();
    this.onReset?.();
    const { D, db } = this;
    const snap = await D.get(D.query(D.ref(db, `tables/${this.tableId}/moves`), D.orderByKey()));
    snap.forEach((c) => { const d = c.val(); if (c.key[0] !== 'x') this.receive(Number(c.key), d.s, d.m); });
  }

  finish() {
    this.over = true; OnlineSession.forget();
    if (this.tableId && this.isHost) this.unpublish();
    if (this.tableId && this.isHost) this.D.set(this.D.ref(this.db, `tables/${this.tableId}/status`), 'done');
  }

  leave() {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    if (this.tableId && this.D) {
      const { D, db } = this, base = `tables/${this.tableId}`;
      const alone = this.seats.filter((x) => x.uid && !x.bot && x.online).length <= 1;
      if (this.state === 'playing' && alone && !this.over) this.unpublish();
      else { this.pubHook?.cancel().catch(() => {}); this.pubHook = null; }
      D.set(D.ref(db, `${base}/seats/${key(this.mySeat)}/online`), false).catch(() => {});
      if (this.state === 'waiting') {
        if (this.seats.filter((s) => s.uid && !s.bot).length <= 1) {
          this.unpublish();
          D.set(D.ref(db, `${base}/status`), 'done').catch(() => {});
        }
        D.remove(D.ref(db, `${base}/seats/${key(this.mySeat)}`)).catch(() => {});
        D.remove(D.ref(db, `${base}/members/${this.uid}`)).catch(() => {});
      }
    }
    this.state = 'closed';
  }
}
