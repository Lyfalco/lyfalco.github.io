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
    this.penalties = [0, 0, 0, 0]; this.totals = [0, 0, 0, 0];
    this.current = 0; this.phase = 'draw'; this.handNumber = 0; this.result = null;
    this.takenDiscard = null; this.laidThisTurn = false; this.openedThisTurn = false;
    this.lastEvent = null; this.nextMeldId = 1; this.lastError = null;
    this.startHand();
  }

  get deckCount() { return this.deck.length; }
  topDiscard(p) { const d = this.discards[p]; return d.length ? d[d.length - 1] : null; }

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
    if (total < this.rules.openPoints) throw E('notEnough', total);
    const flat = melds.flat();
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

  canAdd(tile, meldId) {
    const m = this.table.find((x) => x.id === meldId);
    if (!m || m.kind === 'pair') return false;
    return Melds.evaluate([...m.tiles, tile], this.ctx, false) !== null;
  }

  add(p, tile, meldId) {
    this.check(p);
    if (!this.opened[p]) throw E('notOpened');
    const mi = this.table.findIndex((x) => x.id === meldId);
    if (!this.canAdd(tile, meldId) || mi < 0) throw E('cannotAdd');
    if (!this.removeFromHand(p, [tile])) throw this.lastError ?? E('cannotAdd');
    const m = this.table[mi];
    m.tiles = this.ordered([...m.tiles, tile], m.kind);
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
    return this.table.some((m) => m.kind !== 'pair' && Melds.evaluate([...m.tiles, tile], this.ctx, false) !== null);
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
  pendingPenalty(p) {
    const { pts, okeys } = this.handValue(p);
    const o = this.opened[p];
    const base = o === null ? 2 * this.rules.penalty : pts * (o.pairs ? 2 : 1);
    return base + okeys * this.rules.penalty;
  }

  handValue(p) {
    let pts = 0, ok = 0;
    for (const t of this.hands[p]) { if (this.ctx.isWild(t)) ok++; else pts += this.ctx.value(t); }
    return { pts, okeys: ok };
  }

  finishHand(w, last) {
    const byOkey = this.ctx.isWild(last);
    const byPairs = this.opened[w]?.pairs ?? false;
    const direct = this.openedThisTurn;
    const pen = this.rules.penalty;
    const r = { winner: w, byOkey, direct, points: [0, 0, 0, 0], notes: [] };
    const mult = (byOkey ? 2 : 1) * (byPairs ? 2 : 1);
    for (let p = 0; p < 4; p++) {
      if (p === w) { r.points[p] = direct ? -2 * pen * (byOkey ? 2 : 1) : -pen * mult; continue; }
      const { pts, okeys } = this.handValue(p);
      if (direct) r.points[p] = 4 * pen * (byOkey ? 2 : 1);
      else if (!this.opened[p]) r.points[p] = 2 * pen * mult;
      else r.points[p] = pts * (this.opened[p].pairs ? 2 : 1);
      r.points[p] += okeys * pen;
    }
    if (direct) r.notes.push('Elden bitti');
    if (byOkey) r.notes.push('Okey atarak bitti');
    if (byPairs) r.notes.push('Çiftle bitti');
    this.closeHand(r);
  }

  endHandEmptyPile() {
    const r = { winner: null, byOkey: false, direct: false, points: [0, 0, 0, 0], notes: [] };
    const pen = this.rules.penalty;
    if (this.opened.some((o) => o)) {
      for (let p = 0; p < 4; p++) {
        const { pts, okeys } = this.handValue(p);
        if (!this.opened[p]) r.points[p] = 2 * pen;
        else r.points[p] = pts * (this.opened[p].pairs ? 2 : 1);
        r.points[p] += okeys * pen;
      }
    }
    r.notes.push('Deste bitti');
    this.closeHand(r);
  }

  closeHand(r) {
    for (let p = 0; p < 4; p++) { r.points[p] += this.penalties[p]; this.totals[p] += r.points[p]; }
    this.result = r;
    this.phase = this.handNumber >= this.rules.hands ? 'matchOver' : 'handOver';
  }

  nextHand() { if (this.phase === 'handOver') this.startHand(); }

  get leader() { return argMin([0, 1, 2, 3], (i) => this.totals[i]); }

  bestOpening(p) {
    const a = this.solver.best(this.hands[p], 'points');
    if (a.points < this.rules.openPoints) return null;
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
