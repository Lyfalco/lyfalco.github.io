// Klasik okey — OkeyMasa/Engine/ClassicGame.swift ile birebir.
import { OkeyContext, SeededRNG, Seats, isFake, indexOfTile, faceIndex, argMax } from './core.js';
import { Solver } from './solver.js';
import { balanced } from './deal.js';

export class ClassicGame {
  /** phase: 'draw' | 'discard' | 'handOver' | 'gameOver' */
  constructor(seed, rotation = 0, startScore = 20) {
    this.rng = new SeededRNG(seed);
    this.rotation = rotation;
    this.dealer = (3 - rotation + 4) % 4;
    this.ctx = new OkeyContext({ color: 0, number: 1 });
    this.solver = new Solver(this.ctx, true);
    this.indicatorTile = { id: -1, color: 0, number: 1 };
    this.deck = [];
    this.hands = [[], [], [], []];
    this.discards = [[], [], [], []];
    this.current = 0;
    this.phase = 'draw';
    this.startScore = startScore;
    this.scores = [startScore, startScore, startScore, startScore];
    this.history = [];
    this.result = null;
    this.handNumber = 0;
    this.hadTurn = [false, false, false, false];
    this.shownIndicator = null;
    this.startHand();
  }

  get deckCount() { return this.deck.length; }
  topDiscard(p) { const d = this.discards[p]; return d.length ? d[d.length - 1] : null; }

  /** Botun hamlesini önceden planlamak için bağımsız kopya. */
  copy() {
    const c = Object.assign(Object.create(Object.getPrototypeOf(this)), this);
    for (const k of ['hands', 'discards']) c[k] = this[k].map((x) => x.slice());
    for (const k of ['deck', 'scores', 'hadTurn', 'history']) c[k] = this[k].slice();
    return c;
  }

  startHand() {
    this.handNumber++;
    this.dealer = Seats.next(this.dealer);
    const starter = Seats.next(this.dealer);
    const rot = this.rotation;
    const sizes = [0, 1, 2, 3].map((g) => ((g - rot + 4) % 4 === starter ? 15 : 14));
    const d = balanced(this.rng, sizes);
    this.indicatorTile = d.indicator;
    this.ctx = new OkeyContext({ color: d.indicator.color, number: d.indicator.number });
    this.solver = new Solver(this.ctx, true);
    this.hands = [[], [], [], []];
    this.discards = [[], [], [], []];
    for (let g = 0; g < 4; g++) this.hands[(g - rot + 4) % 4] = d.hands[g];
    this.deck = d.deck;
    this.current = starter;
    this.phase = 'discard';
    this.result = null;
    this.hadTurn = [false, false, false, false];
    this.shownIndicator = null;
  }

  canShowIndicator(p) {
    const it = this.indicatorTile;
    return p === this.current && !this.hadTurn[p] && this.shownIndicator === null &&
      (this.phase === 'draw' || (this.phase === 'discard' && p === Seats.next(this.dealer))) &&
      this.hands[p].some((t) => t.color === it.color && t.number === it.number);
  }

  showIndicator(p) {
    if (!this.canShowIndicator(p)) return;
    this.shownIndicator = p;
    for (let q = 0; q < 4; q++) if (q !== p) this.scores[q] -= 1;
    if (this.scores.some((s) => s <= 0)) {   // gösterge de oyunu bitirebilir
      this.result = { winner: null, byOkey: false, byPairs: false, deltas: [0, 1, 2, 3].map((q) => (q === p ? 0 : -1)), finishTile: null };
      this.phase = 'gameOver'; this.history.push(this.scores.slice());
    }
  }

  drawFromDeck(p) {
    if (!(p === this.current && this.phase === 'draw')) return null;
    if (!this.deck.length) { this.endHandDraw(); return null; }
    const t = this.deck.pop();
    this.hands[p].push(t); this.phase = 'discard';
    return t;
  }

  takeDiscard(p) {
    if (!(p === this.current && this.phase === 'draw')) return null;
    const pile = this.discards[Seats.prev(p)];
    if (!pile.length) return null;
    const t = pile.pop();
    this.hands[p].push(t); this.phase = 'discard';
    return t;
  }

  discard(p, tile) {
    if (!(p === this.current && this.phase === 'discard')) return;
    const i = indexOfTile(this.hands[p], tile);
    if (i < 0) return;
    this.hands[p].splice(i, 1);
    this.discards[p].push(tile);
    this.hadTurn[p] = true;
    this.current = Seats.next(p);
    this.phase = 'draw';
    if (!this.deck.length && !this.discards[Seats.prev(this.current)].length) this.endHandDraw();
  }

  canFinish(p, tile) {
    if (!(p === this.current && this.phase === 'discard' && this.hands[p].length === 15)) return false;
    const rest = this.hands[p].slice();
    const i = indexOfTile(rest, tile);
    if (i < 0) return false;
    rest.splice(i, 1);
    return this.solver.isWinning(rest).win;
  }

  finishingTiles(p) {
    if (!(p === this.current && this.phase === 'discard' && this.hands[p].length === 15)) return [];
    const ctx = this.ctx;
    const seen = new Set();
    const out = [];
    for (const t of this.hands[p]) {
      const key = ctx.isWild(t) ? -1 : (isFake(t) ? -2 : faceIndex(ctx.face(t)));
      if (seen.has(key)) continue; seen.add(key);
      if (this.canFinish(p, t)) out.push(t);
    }
    return out.sort((a, b) => {
      const wa = ctx.isWild(a), wb = ctx.isWild(b);
      return !wa && wb ? -1 : (wa && !wb ? 1 : 0);
    });
  }

  finish(p, tile) {
    if (!this.canFinish(p, tile)) return;
    const rest = this.hands[p].slice();
    rest.splice(indexOfTile(rest, tile), 1);
    const byPairs = this.solver.isWinning(rest).pairs;
    const byOkey = this.ctx.isWild(tile);
    this.hands[p] = rest;
    const r = { winner: p, byOkey, byPairs, deltas: [0, 0, 0, 0], finishTile: tile };
    const loss = (byOkey ? 2 : 1) * (byPairs ? 2 : 1) * 2;
    for (let q = 0; q < 4; q++) if (q !== p) { r.deltas[q] = -loss; this.scores[q] -= loss; }
    this.result = r; this.history.push(this.scores.slice());
    this.phase = this.scores.some((s) => s <= 0) ? 'gameOver' : 'handOver';
  }

  endHandDraw() {
    this.result = { winner: null, byOkey: false, byPairs: false, deltas: [0, 0, 0, 0], finishTile: null }; this.history.push(this.scores.slice());
    this.phase = 'handOver';
  }

  nextHand() { if (this.phase === 'handOver') this.startHand(); }

  get leader() { return argMax([0, 1, 2, 3], (i) => this.scores[i] * 4 - ((i + this.rotation) % 4)); }
}
