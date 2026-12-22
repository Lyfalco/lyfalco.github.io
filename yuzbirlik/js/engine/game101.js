// 101 okey — OkeyMasa/Engine/Game101.swift ile birebir.
import { OkeyContext, SeededRNG, Seats, Melds, indexOfTile, containsTile, argMin } from './core.js';
import { Solver } from './solver.js';
import { balanced } from './deal.js';

export const defaultRules101 = () => ({ openPoints: 101, openPairs: 5, hands: 7, penalty: 101 });

export class Move101Error extends Error {
  constructor(code, n) { super(code); this.code = code; this.n = n; }
  get text() {
    switch (this.code) {
      case 'notYourTurn': return 'Sıra sende değil';
      case 'wrongPhase': return 'Önce taş çek';
      case 'invalidMeld': return 'Geçersiz per';
      case 'notEnough': return `Açmak için en az 101 gerekir (${this.n})`;
      case 'mustUseTaken': return 'Yandan aldığın taşı kullanmalısın';
      case 'alreadyOpened': return 'Zaten açtın';
      case 'notOpened': return 'Önce elini açmalısın';
      case 'pairsOpenerCannotMeld': return 'Çiftle açan yeni per indiremez';
      case 'pointsOpenerCannotPair': return 'Perle açan çift indiremez';
      case 'cannotAdd': return 'Bu taş bu pere işlenmez';
      case 'keepOne': return 'Elinde atacak bir taş kalmalı';
      default: return this.code;
    }
  }
}
const E = (code, n) => new Move101Error(code, n);

/** opened[p]: null | { pairs: false, n } (perle) | { pairs: true, n } (çiftle) */
export class Game101 {
  /** phase: 'draw' | 'play' | 'handOver' | 'matchOver' */
  constructor(rules = defaultRules101(), seed = 1, rotation = 0) {
    this.rules = rules;
    this.rotation = rotation;
    this.dealer = (3 - rotation + 4) % 4;
    this.rng = new SeededRNG(seed);
    this.ctx = new OkeyContext({ color: 0, number: 1 });
    this.solver = new Solver(this.ctx, false);
    this.indicatorTile = { id: -1, color: 0, number: 1 };
    this.deck = []; this.hands = [[], [], [], []]; this.discards = [[], [], [], []];
    this.table = []; this.opened = [null, null, null, null];
    this.penalties = [0, 0, 0, 0]; this.totals = [0, 0, 0, 0]; this.history = [];
    this.current = 0; this.phase = 'draw'; this.handNumber = 0; this.result = null;
    this.takenDiscard = null; this.laidThisTurn = false; this.openedThisTurn = false;
    this.lastEvent = null; this.nextMeldId = 1; this.lastError = null;
    this.startHand();
  }

  get deckCount() { return this.deck.length; }
  topDiscard(p) { const d = this.discards[p]; return d.length ? d[d.length - 1] : null; }

  /** Botun hamlesini önceden planlamak için bağımsız kopya. */
  copy() {
    const c = Object.assign(Object.create(Object.getPrototypeOf(this)), this);
    for (const k of ['hands', 'discards']) c[k] = this[k].map((x) => x.slice());
    for (const k of ['deck', 'opened', 'penalties', 'totals', 'history']) c[k] = this[k].slice();
    c.table = this.table.map((m) => ({ ...m }));
    return c;
  }

  startHand() {
    this.handNumber++;
    this.dealer = Seats.next(this.dealer);
    const starter = Seats.next(this.dealer);
    const rot = this.rotation;
    const sizes = [0, 1, 2, 3].map((g) => ((g - rot + 4) % 4 === starter ? 22 : 21));
    const d = balanced(this.rng, sizes);
    this.indicatorTile = d.indicator;
    this.ctx = new OkeyContext({ color: d.indicator.color, number: d.indicator.number });
    this.solver = new Solver(this.ctx, false);
    this.hands = [[], [], [], []]; this.discards = [[], [], [], []];
    this.table = []; this.opened = [null, null, null, null]; this.penalties = [0, 0, 0, 0];
    for (let g = 0; g < 4; g++) this.hands[(g - rot + 4) % 4] = d.hands[g];
    this.deck = d.deck;
    this.current = starter;
    this.phase = 'play';
    this.beginTurn();
    this.result = null;
  }

  beginTurn() { this.takenDiscard = null; this.laidThisTurn = false; this.openedThisTurn = false; }

  drawFromDeck(p) {
    if (!(p === this.current && this.phase === 'draw')) return null;
    if (!this.deck.length) { this.endHandEmptyPile(); return null; }
    const t = this.deck.pop();
    this.hands[p].push(t); this.phase = 'play';
    return t;
  }

  takeDiscard(p) {
    if (!(p === this.current && this.phase === 'draw')) return null;
    const pile = this.discards[Seats.prev(p)];
    const t = pile.length ? pile[pile.length - 1] : null;
    if (!t || this.ctx.isWild(t)) return null;
    pile.pop();
    this.hands[p].push(t); this.takenDiscard = t; this.phase = 'play';
    return t;
  }

  get canReturnTaken() { return this.takenDiscard !== null && !this.laidThisTurn; }

  returnTaken(p) {
    const t = this.takenDiscard;
    if (!(p === this.current && t && !this.laidThisTurn)) return;
    const i = indexOfTile(this.hands[p], t);
    if (i < 0) return;
    this.hands[p].splice(i, 1);
    this.discards[Seats.prev(p)].push(t);
    this.takenDiscard = null;
    this.phase = 'draw';
  }

  useTaken(tiles) { if (this.takenDiscard && containsTile(tiles, this.takenDiscard)) this.takenDiscard = null; }

  removeFromHand(p, tiles) {
    this.lastError = null;
    const h = this.hands[p].slice();
    for (const t of tiles) { const i = indexOfTile(h, t); if (i < 0) return false; h.splice(i, 1); }
    if (!h.length) { this.lastError = E('keepOne'); return false; }
    this.hands[p] = h;
    return true;
  }

  check(p) {
    if (p !== this.current) throw E('notYourTurn');
    if (this.phase !== 'play') throw E('wrongPhase');
  }

  open(p, melds) {
    this.check(p);
    if (this.opened[p]) throw E('alreadyOpened');
    let total = 0;
    for (const m of melds) {
      const e = Melds.evaluate(m, this.ctx, false);
      if (!e) throw E('invalidMeld');
      total += e.points;
    }
    const flat = melds.flat();
    // 21 taşın hepsi perdeyse toplam 101'in altında da açılır
    if (total < this.rules.openPoints && flat.length !== this.hands[p].length - 1) throw E('notEnough', total);
    if (this.takenDiscard && !containsTile(flat, this.takenDiscard)) throw E('mustUseTaken');
    if (new Set(flat.map((t) => t.id)).size !== flat.length) throw E('invalidMeld');
    if (!this.removeFromHand(p, flat)) throw this.lastError ?? E('invalidMeld');
    for (const m of melds) this.addMeld(p, m, Melds.evaluate(m, this.ctx, false).kind);
    this.opened[p] = { pairs: false, n: total };
    this.laidThisTurn = true; this.openedThisTurn = true;
    this.useTaken(flat);
  }

  openPairs(p, pairs) {
    this.check(p);
    if (this.opened[p]) throw E('alreadyOpened');
    if (!pairs.every((pr) => Melds.isPair(pr, this.ctx))) throw E('invalidMeld');
    if (pairs.length < this.rules.openPairs) throw E('notEnough', pairs.length);
    const flat = pairs.flat();
    if (this.takenDiscard && !containsTile(flat, this.takenDiscard)) throw E('mustUseTaken');
    if (!this.removeFromHand(p, flat)) throw this.lastError ?? E('invalidMeld');
    for (const m of pairs) this.addMeld(p, m, 'pair');
    this.opened[p] = { pairs: true, n: pairs.length };
    this.laidThisTurn = true; this.openedThisTurn = true;
    this.useTaken(flat);
    if (this.opened.every((o) => o?.pairs)) this.cancelHand();
  }

  lay(p, meld) {
    this.check(p);
    const o = this.opened[p];
    if (!o) throw E('notOpened');
    if (o.pairs) {
      if (!Melds.isPair(meld, this.ctx))
        throw Melds.evaluate(meld, this.ctx, false) ? E('pairsOpenerCannotMeld') : E('invalidMeld');
      if (!this.removeFromHand(p, meld)) throw this.lastError ?? E('invalidMeld');
      this.addMeld(p, meld, 'pair');
    } else {
      const e = Melds.evaluate(meld, this.ctx, false);
      if (!e) throw meld.length === 2 ? E('pointsOpenerCannotPair') : E('invalidMeld');
      if (!this.removeFromHand(p, meld)) throw this.lastError ?? E('invalidMeld');
      this.addMeld(p, meld, e.kind);
    }
    this.laidThisTurn = true;
    this.useTaken(meld);
  }

  /** Taş bu pere işlenirse per nasıl görünür? İşlenemiyorsa null. Seri yalnız iki ucundan uzar, okey yer değiştirmez. */
  extended(m, tile) {
    const ctx = this.ctx, f = ctx.face(tile);
    if (m.kind === 'pair') return null;
    const faces = m.tiles.map((t) => ctx.face(t)).filter((x) => x);
    if (m.kind === 'group') {
      if (m.tiles.length >= 4) return null;
      if (f && (f.number !== faces[0].number || faces.some((x) => x.color === f.color))) return null;
      return this.ordered([...m.tiles, tile], 'group');
    }
    const i = m.tiles.findIndex((t) => ctx.face(t) !== null);
    if (i < 0) return null;
    const lo = ctx.face(m.tiles[i]).number - i, hi = lo + m.tiles.length - 1;
    if (!f) return hi < 13 ? [...m.tiles, tile] : (lo > 1 ? [tile, ...m.tiles] : null);
    if (f.color !== faces[0].color) return null;
    if (f.number === hi + 1) return [...m.tiles, tile];
    if (f.number === lo - 1) return [tile, ...m.tiles];
    return null;
  }

  canAdd(tile, meldId) {
    const m = this.table.find((x) => x.id === meldId);
    return !!m && this.extended(m, tile) !== null;
  }

  add(p, tile, meldId) {
    this.check(p);
    if (!this.opened[p]) throw E('notOpened');
    const mi = this.table.findIndex((x) => x.id === meldId);
    const grown = mi < 0 ? null : this.extended(this.table[mi], tile);
    if (!grown) throw E('cannotAdd');
    if (!this.removeFromHand(p, [tile])) throw this.lastError ?? E('cannotAdd');
    this.table[mi].tiles = grown;
    this.laidThisTurn = true;
    this.useTaken([tile]);
  }

  addMeld(p, tiles, kind) {
    this.table.push({ id: this.nextMeldId, owner: p, tiles: this.ordered(tiles, kind), kind });
    this.nextMeldId++;
  }

  ordered(tiles, kind) {
    const ctx = this.ctx;
    const e = kind === 'run' ? Melds.evaluate(tiles, ctx, false) : null;
    if (!e) {
      const col = (t) => { const f = ctx.face(t); return f ? f.color : 9; };
      return tiles.slice().sort((a, b) => col(a) - col(b));
    }
    const byNum = new Map();
    const wilds = [];
    for (const t of tiles) { const f = ctx.face(t); if (f) byNum.set(f.number, t); else wilds.push(t); }
    const out = [];
    for (let v = e.lo; v <= e.hi; v++) out.push(byNum.has(v) ? byNum.get(v) : wilds.pop());
    return out;
  }

  isWorkable(tile) {
    return this.table.some((m) => this.extended(m, tile) !== null);
  }

  get mustUseTaken() { return this.takenDiscard !== null; }

  discard(p, tile) {
    this.check(p);
    if (this.takenDiscard) throw E('mustUseTaken');
    const i = indexOfTile(this.hands[p], tile);
    if (i < 0) return;
    const finishing = this.hands[p].length === 1;
    this.lastEvent = null;
    const pen = this.rules.penalty;
    if (this.ctx.isWild(tile) && !finishing) { this.penalties[p] += pen; this.lastEvent = `Okey attı: +${pen} ceza`; }
    else if (!finishing && this.isWorkable(tile)) { this.penalties[p] += pen; this.lastEvent = `İşlek taş attı: +${pen} ceza`; }
    this.hands[p].splice(i, 1);
    this.discards[p].push(tile);
    if (!this.hands[p].length) { this.finishHand(p, tile); return; }
    this.current = Seats.next(p);
    this.phase = 'draw';
    this.beginTurn();
  }

  /** El şimdi (düz bitişle) kapansa p'nin yazacağı ceza (Swift pendingPenalty ile aynı). */
  pendingPenalty(p) { return this.handPenalty(p, 1); }

  /** Açmadıysa 2×101; açtıysa kalan taşlar (çiftle ×2) × mult ve her okey +101. */
  handPenalty(p, mult) {
    const o = this.opened[p];
    if (!o) return 2 * this.rules.penalty * mult;
    const { pts, okeys } = this.handValue(p);
    return pts * (o.pairs ? 2 : 1) * mult + okeys * this.rules.penalty;
  }

  handValue(p) {
    let pts = 0, ok = 0;
    for (const t of this.hands[p]) { if (this.ctx.isWild(t)) ok++; else pts += this.ctx.value(t); }
    return { pts, okeys: ok };
  }

  finishHand(w, last) {
    const byOkey = this.ctx.isWild(last);
    const byPairs = this.opened[w]?.pairs ?? false;
    // elden bitme: tek turda açıp bitirdi ve başka kimse açmamıştı
    const direct = this.openedThisTurn && !this.opened.some((o, i) => i !== w && o);
    const pen = this.rules.penalty;
    const r = { winner: w, byOkey, direct, points: [0, 0, 0, 0], notes: [], finishTile: last };
    const mult = (byOkey ? 2 : 1) * (byPairs ? 2 : 1);
    for (let p = 0; p < 4; p++) {
      if (p === w) { r.points[p] = direct ? -2 * pen * (byOkey ? 2 : 1) : -pen * mult; continue; }
      r.points[p] = direct ? 4 * pen * (byOkey ? 2 : 1) : this.handPenalty(p, mult);
    }
    if (direct) r.notes.push('Elden bitti');
    if (byOkey) r.notes.push('Okey atarak bitti');
    if (byPairs) r.notes.push('Çiftle bitti');
    this.closeHand(r);
  }

  endHandEmptyPile() {
    const r = { winner: null, byOkey: false, direct: false, points: [0, 0, 0, 0], notes: [] };
    if (this.opened.some((o) => o)) for (let p = 0; p < 4; p++) r.points[p] = this.handPenalty(p, 1);
    r.notes.push('Deste bitti');
    this.closeHand(r);
  }

  /** Dördü de çiftle açtı: kimse bitiremez, el iptal. */
  cancelHand() {
    this.penalties = [0, 0, 0, 0];
    this.closeHand({ winner: null, byOkey: false, direct: false, points: [0, 0, 0, 0], notes: ['Herkes çiftle açtı · el iptal'] });
  }

  closeHand(r) {
    for (let p = 0; p < 4; p++) { r.points[p] += this.penalties[p]; this.totals[p] += r.points[p]; }
    this.result = r;
    this.history.push(r.points.slice());
    this.phase = this.handNumber >= this.rules.hands ? 'matchOver' : 'handOver';
  }

  /** El sonunda p'nin puanının nedenleri (Swift reasons ile aynı). */
  reasons(p) {
    const r = this.result; if (!r) return [];
    const out = [], o = this.opened, v = this.handValue(p), w = r.winner;
    const inHand = () => {
      out.push(`Elde ${v.pts}`);
      if (o[p].pairs) out.push('Çift ×2');
    };
    if (w !== null && w !== undefined) {
      if (p === w) out.push(r.direct ? 'Elden bitti' : 'Bitirdi');
      else if (!o[p]) out.push('Açmadı');
      else if (!r.direct) inHand();
      if (r.byOkey) out.push('Okeyle ×2');
      if (o[w]?.pairs) out.push('Çiftle bitiş ×2');
      if (p !== w && !r.direct && o[p] && v.okeys > 0) out.push(`Elde okey +${v.okeys * this.rules.penalty}`);
    } else if (!this.deck.length && o.some((x) => x)) {
      if (!o[p]) out.push('Açmadı');
      else { inHand(); if (v.okeys > 0) out.push(`Elde okey +${v.okeys * this.rules.penalty}`); }
    }
    if (this.penalties[p] > 0) out.push(`Ceza +${this.penalties[p]}`);
    return out;
  }

  nextHand() { if (this.phase === 'handOver') this.startHand(); }

  /** Eşitlikte küçük genel koltuk: her cihaz aynı kazananı görür. */
  get leader() { return argMin([0, 1, 2, 3], (i) => this.totals[i] * 4 + ((i + this.rotation) % 4)); }

  bestOpening(p) {
    const a = this.solver.best(this.hands[p], 'points');
    if (a.points < this.rules.openPoints) {
      if (a.leftovers.length > 6) return null;
      const full = this.solver.best(this.hands[p], 'tiles');
      if (full.leftovers.length !== 1 || (this.takenDiscard && !containsTile(full.melds.flat(), this.takenDiscard))) return null;
      return { melds: full.melds, points: full.points };
    }
    if (this.takenDiscard && !containsTile(a.melds.flat(), this.takenDiscard)) return null;
    return { melds: a.melds, points: a.points };
  }

  bestPairs(p) {
    const pr = this.solver.pairs(this.hands[p]).pairs;
    if (pr.length < this.rules.openPairs) return null;
    if (this.takenDiscard && !containsTile(pr.flat(), this.takenDiscard)) return null;
    return pr;
  }

  layable(p) {
    const o = this.opened[p];
    if (!o) return [];
    if (o.pairs) return this.solver.pairs(this.hands[p]).pairs;
    return this.solver.best(this.hands[p], 'tiles').melds;
  }
}
