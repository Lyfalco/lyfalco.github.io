// Per çözücü — OkeyMasa/Engine/Solver.swift ile birebir (aynı arama sırası, aynı eşitlik kuralı).
import { Melds, faceIndex } from './core.js';

/** Arrangement: { melds: Tile[][], leftovers: Tile[], points, covered } */
const covered = (melds) => melds.reduce((s, m) => s + m.length, 0);

export class Solver {
  constructor(ctx, wrap) {
    this.ctx = ctx; this.wrap = wrap;
    const ps = [];
    for (let c = 0; c < 4; c++) {
      const maxHi = wrap ? 14 : 13;
      for (let lo = 1; lo <= 13; lo++) {
        for (let hi = lo + 2; hi <= maxHi; hi++) {
          if (!(hi - lo + 1 <= 13)) continue;
          if (lo === 1 && hi === 14) continue;
          const keys = [];
          let pts = 0;
          for (let v = lo; v <= hi; v++) { keys.push(c * 13 + ((v === 14 ? 1 : v) - 1)); pts += v === 14 ? 1 : v; }
          ps.push({ keys, points: pts });
        }
      }
    }
    const subsets = [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3], [0, 1, 2, 3]];
    for (let n = 1; n <= 13; n++)
      for (const s of subsets) ps.push({ keys: s.map((c) => c * 13 + (n - 1)), points: n * s.length });
    this.patterns = ps;
    const bk = Array.from({ length: 52 }, () => []);
    ps.forEach((p, i) => { for (const k of new Set(p.keys)) bk[k].push(i); });
    this.byKey = bk;
  }

  /** goal: 'tiles' | 'points' */
  best(hand, goal) {
    const ctx = this.ctx;
    const counts = new Array(52).fill(0);
    const byFace = Array.from({ length: 52 }, () => []);
    const wilds = [];
    for (const t of hand) {
      const f = ctx.face(t);
      if (f) { const i = faceIndex(f); counts[i]++; byFace[i].push(t); } else wilds.push(t);
    }
    const memo = new Map();
    const r = this.search(counts, wilds.length, goal, memo);

    const melds = [];
    const pool = byFace.map((a) => a.slice());
    const wpool = wilds.slice();
    for (const pi of r.choices) {
      const p = this.patterns[pi];
      const m = [];
      for (const k of p.keys) {
        if (pool[k].length) m.push(pool[k].pop()); else m.push(wpool.pop());
      }
      melds.push(m);
    }
    const leftovers = pool.flat();
    let extraPts = 0;
    for (const w of wpool) {
      let placed = false;
      for (let i = 0; i < melds.length; i++) {
        const e = Melds.evaluate([...melds[i], w], ctx, this.wrap);
        const old = Melds.evaluate(melds[i], ctx, this.wrap);
        if (e && old) { melds[i].push(w); extraPts += e.points - old.points; placed = true; break; }
      }
      if (!placed) leftovers.push(w);
    }
    return { melds, leftovers, points: r.points + extraPts, covered: covered(melds) };
  }

  better(a, b, goal) {
    if (goal === 'tiles') return a.covered !== b.covered ? a.covered > b.covered : a.points > b.points;
    return a.points !== b.points ? a.points > b.points : a.covered > b.covered;
  }

  search(counts, w, goal, memo) {
    const first = counts.findIndex((x) => x > 0);
    if (first < 0) return { covered: 0, points: 0, choices: [] };
    const key = String.fromCharCode(...counts) + w;
    const m = memo.get(key);
    if (m) return m;

    const c0 = counts.slice(); c0[first]--;
    let best = this.search(c0, w, goal, memo);

    for (const pi of this.byKey[first]) {
      const p = this.patterns[pi];
      const c = counts.slice();
      let need = 0, usesFirst = false, ok = true;
      for (const k of p.keys) {
        if (c[k] > 0) { c[k]--; if (k === first) usesFirst = true; } else need++;
        if (need > w) { ok = false; break; }
      }
      if (!(ok && usesFirst && need < p.keys.length)) continue;
      const sub = this.search(c, w - need, goal, memo);
      const r = { covered: sub.covered + p.keys.length, points: sub.points + p.points, choices: [...sub.choices, pi] };
      if (this.better(r, best, goal)) best = r;
    }
    memo.set(key, best);
    return best;
  }

  /** → { pairs: Tile[][], leftovers: Tile[] } */
  pairs(hand) {
    const ctx = this.ctx;
    const byFace = new Map();
    const wilds = [];
    for (const t of hand) {
      const f = ctx.face(t);
      if (f) { const i = faceIndex(f); if (!byFace.has(i)) byFace.set(i, []); byFace.get(i).push(t); } else wilds.push(t);
    }
    const pairs = [];
    let singles = [];
    for (const i of [...byFace.keys()].sort((a, b) => a - b)) {
      const ts = byFace.get(i).slice();
      while (ts.length >= 2) { const a = ts.pop(), b = ts.pop(); pairs.push([a, b]); }
      singles.push(...ts);
    }
    singles.sort((a, b) => ctx.value(b) - ctx.value(a));
    while (wilds.length) {
      const w = wilds.pop();
      if (singles.length) pairs.push([singles.shift(), w]);
      else if (wilds.length) { const w2 = wilds.pop(); pairs.push([w, w2]); }
      else singles.push(w);
    }
    return { pairs, leftovers: singles };
  }

  /** 14 taş: hepsi perde mi, ya da 7 çift mi? → { win, pairs } */
  isWinning(hand14) {
    if (this.pairs(hand14).pairs.length === 7) return { win: true, pairs: true };
    return { win: this.best(hand14, 'tiles').leftovers.length === 0, pairs: false };
  }
}
