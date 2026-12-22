// OnlineSession.swift'in web karşılığı (docs/PROTOKOL.md). Masa = tohum + sıralı hamle listesi.
import { fb } from './fb.js';
import { Auth } from './auth.js';

// Kural sürümü: motor değişince artar; farklı kurallı istemciler aynı masaya düşmez (iOS rulesVersion ile aynı).
const RULES_VERSION = '-v2';
const key = (i) => `s${i}`;
const empty = () => ({ uid: null, name: 'Boş', level: 1, bot: false, online: false });
const botNames = ['Deniz', 'Ece', 'Kaan', 'Zeynep', 'Arda', 'Elif', 'Emre', 'Derin', 'Can', 'Nil'];

export class OnlineSession {
  constructor(mode) {
    this.mode = mode;                 // 'classic' | 'okey101'
    this.state = 'searching';         // searching | waiting | playing | failed | closed
    this.waitingCount = 0; this.error = null;
    this.seats = [empty(), empty(), empty(), empty()];
    this.tableId = null; this.seed = 0n; this.mySeat = 0;
    this.applied = 0; this.lastMoveAt = Date.now();
    this.pending = new Map(); this.unsubs = [];
    this.onMove = null; this.onReset = null; this.onChange = null;
    this.waitSeconds = 8;
  }

  get uid() { return Auth.uid; }
  get isHost() {
    const first = this.seats.findIndex((s) => !s.bot && s.online && s.uid);
    return first >= 0 && first === this.mySeat;
  }
  local(g) { return (g - this.mySeat + 4) % 4; }
  global(l) { return (l + this.mySeat) % 4; }
  changed() { this.onChange?.(this); }

  me() { return { uid: this.uid, name: Auth.name, level: Auth.profile?.level ?? 1, bot: false, online: true }; }

  async start() {
    try {
      const { D, db } = await fb();
      this.D = D; this.db = db;
      if (!this.uid) throw new Error('giriş yok');
      const lobby = D.ref(db, `lobby/${this.mode}${RULES_VERSION}`);
      const snap = await D.get(D.query(lobby, D.limitToFirst(10)));
      const ids = []; snap.forEach((c) => { ids.push(c.key); });
      for (const id of ids) {
        if (await this.tryJoin(id)) { await this.attach(); return; }
        try { await D.remove(D.ref(db, `lobby/${this.mode}${RULES_VERSION}/${id}`)); } catch { /* başkasının */ }
      }
      await this.create();
      await this.attach();
    } catch (e) {
      console.warn('online', e);
      this.state = 'failed'; this.error = 'Sunucuya bağlanılamadı'; this.changed();
    }
  }

  async tryJoin(id) {
    const { D, db } = this;
    let seat = -1;
    const me = this.me(), uid = this.uid;
    const r = await D.runTransaction(D.ref(db, `tables/${id}`), (t) => {
      if (t === null) return t;   // önbellek boş: sunucu değeriyle yeniden çalışır
      if (t.status !== 'waiting' || !t.seats) return undefined;
      if (t.members && t.members[uid] !== undefined) { seat = t.members[uid]; return t; }
      const free = [0, 1, 2, 3].find((i) => !t.seats[key(i)]);
      if (free === undefined) return undefined;
      t.seats[key(free)] = me;
      t.members = t.members ?? {}; t.members[uid] = free;
      seat = free;
      return t;
    }, { applyLocally: false });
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
    await D.set(ref, { mode: this.mode, status: 'waiting', seed: String(seed), created: D.serverTimestamp(),
      seats: { [key(0)]: this.me() }, members: { [this.uid]: 0 } });
    await D.set(D.ref(db, `lobby/${this.mode}${RULES_VERSION}/${ref.key}`), { created: D.serverTimestamp() });
    this.tableId = ref.key; this.mySeat = 0;
  }

  async attach() {
    const { D, db } = this;
    const base = `tables/${this.tableId}`;
    const online = D.ref(db, `${base}/seats/${key(this.mySeat)}/online`);
    try { await D.onDisconnect(online).set(false); await D.set(online, true); } catch { /* */ }
    this.unsubs.push(D.onValue(D.ref(db, `${base}/seats`), (s) => this.readSeats(s.val() ?? {})));
    this.unsubs.push(D.onValue(D.ref(db, `${base}/status`), (s) => this.statusChanged(s.val())));
    this.state = 'waiting'; this.waitingCount = 1; this.changed();
    setTimeout(() => this.fillAndStart(), this.waitSeconds * 1000);
  }

  readSeats(v) {
    this.seats = [0, 1, 2, 3].map((i) => {
      const d = v[key(i)];
      return d ? { uid: d.uid ?? null, name: d.name ?? 'Oyuncu', level: d.level ?? 1, bot: !!d.bot, online: !!d.online } : empty();
    });
    if (this.state === 'waiting') {
      this.waitingCount = this.seats.filter((s) => s.uid && !s.bot).length;
      if (this.waitingCount === 4) this.fillAndStart();
    }
    this.changed();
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
      await D.remove(D.ref(db, `lobby/${this.mode}${RULES_VERSION}/${this.tableId}`));
    } catch (e) { console.warn('başlatma', e); }
  }

  async statusChanged(status) {
    if (status !== 'playing' || this.state === 'playing') {
      if (status === null && this.state !== 'closed' && this.state !== 'searching') { this.state = 'failed'; this.error = 'Masa kapandı'; this.changed(); }
      return;
    }
    const { D, db } = this;
    const s = (await D.get(D.ref(db, `tables/${this.tableId}/seed`))).val();
    this.seed = BigInt(s);
    this.state = 'playing'; this.changed();
    this.listenMoves();
  }

  listenMoves() {
    const { D, db } = this;
    const q = D.query(D.ref(db, `tables/${this.tableId}/moves`), D.orderByKey());
    this.unsubs.push(D.onChildAdded(q, (snap) => {
      const d = snap.val(), n = Number(snap.key);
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
    snap.forEach((c) => { const d = c.val(); this.receive(Number(c.key), d.s, d.m); });
  }

  finish() {
    if (this.tableId && this.isHost) this.D.set(this.D.ref(this.db, `tables/${this.tableId}/status`), 'done');
  }

  leave() {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    if (this.tableId && this.D) {
      const { D, db } = this, base = `tables/${this.tableId}`;
      D.set(D.ref(db, `${base}/seats/${key(this.mySeat)}/online`), false).catch(() => {});
      if (this.state === 'waiting') {
        if (this.seats.filter((s) => s.uid && !s.bot).length <= 1) {
          D.remove(D.ref(db, `lobby/${this.mode}${RULES_VERSION}/${this.tableId}`)).catch(() => {});
          D.set(D.ref(db, `${base}/status`), 'done').catch(() => {});
        }
        D.remove(D.ref(db, `${base}/seats/${key(this.mySeat)}`)).catch(() => {});
        D.remove(D.ref(db, `${base}/members/${this.uid}`)).catch(() => {});
      }
    }
    this.state = 'closed';
  }
}
