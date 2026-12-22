// Botlar — OkeyMasa/Engine/Bots.swift ile birebir (aynı puanlama, aynı eşitlik kuralları).
import { Seats, Melds, assetKey, isFake, faceIndex, faceEq, indexOfTile, containsTile } from './core.js';
import { applyClassic, apply101 } from './moves.js';

class Seen {
  constructor() { this.count = new Array(52).fill(0); }
  add(t, ctx) { const f = ctx.face(t); if (f) this.count[faceIndex(f)]++; }
  liveFace(f) { return Math.max(0, 2 - this.count[faceIndex(f)]); }
  live(c, n) { return n >= 1 && n <= 13 ? this.liveFace({ color: c, number: n }) : 0; }
}

export function seen(hand, discards, indicator, table, ctx) {
  const s = new Seen();
  for (const t of hand) s.add(t, ctx);
  for (const pile of discards) for (const t of pile) s.add(t, ctx);
  for (const m of table) for (const t of m) s.add(t, ctx);
  s.add(indicator, ctx);
  return s;
}

const idiv = (a, b) => Math.trunc(a / b);

export function score(hand, solver, sn = null) {
  const a = solver.best(hand, 'tiles');
  return a.covered * 10 + potential(a.leftovers, solver.ctx, sn, solver.wrap) + idiv(a.points, 20);
}

export function potential(tiles, ctx, sn, wrap) {
  const faces = tiles.map((t) => ctx.face(t)).filter((f) => f);
  const live = (c, n) => {
    if (wrap && n === 14) n = 1;
    if (!(n >= 1 && n <= 13)) return 0;
    return sn ? sn.live(c, n) : 2;
  };
  let s = 0;
  for (let i = 0; i < faces.length; i++) {
    const a = faces[i];
    for (let j = i + 1; j < faces.length; j++) {
      const b = faces[j];
      if (a.color === b.color && a.number !== b.number) {
        const lo = Math.min(a.number, b.number), hi = Math.max(a.number, b.number);
        if (hi - lo === 1) {
          const w = live(a.color, lo - 1) + live(a.color, hi + 1);
          s += w === 0 ? 0 : (w >= 2 ? 4 : 2);
        } else if (hi - lo === 2) {
          const w = live(a.color, lo + 1);
          s += w === 0 ? 0 : (w === 2 ? 3 : 1);
        }
      } else if (a.number === b.number && a.color !== b.color) {
        let w = 0;
        for (let c = 0; c < 4; c++) if (c !== a.color && c !== b.color) w += live(c, a.number);
        s += w === 0 ? 0 : (w >= 2 ? 4 : 2);
      } else if (faceEq(a, b)) {
        s += 1;
      }
    }
  }
  return s + tiles.filter((t) => ctx.isWild(t)).length * 10;
}

export function danger(t, ctx, sn, nextDiscards, wrap) {
  const f = ctx.face(t);
  if (!f) return 50;
  let d = 0;
  for (const dn of [-2, -1, 1, 2]) {
    let n = f.number + dn;
    if (wrap && n === 14) n = 1;
    d += sn.live(f.color, n) * (Math.abs(dn) === 1 ? 2 : 1);
  }
  for (let c = 0; c < 4; c++) if (c !== f.color) d += sn.live(c, f.number) * 2;
  for (const x of nextDiscards) {
    const g = ctx.face(x);
    if (!g) continue;
    if (faceEq(g, f)) d -= 8;
    else if (g.color === f.color && Math.abs(g.number - f.number) <= 2) d -= 4;
    else if (g.number === f.number) d -= 3;
  }
  return Math.max(0, d);
}

export function pickDiscard(hand, solver, { seen: sn, nextDiscards, caution, valueWeight = 3, avoid = () => false, evalFn = null }) {
  const ctx = solver.ctx;
  let best = null, bestV = 0;
  const checked = new Set();
  for (const t of hand) {
    if (ctx.isWild(t)) continue;
    const key = isFake(t) ? 'F' : assetKey(t);
    if (checked.has(key)) continue; checked.add(key);
    const rest = hand.slice(); rest.splice(indexOfTile(rest, t), 1);
    let v = (evalFn ? evalFn(rest) : score(rest, solver, sn)) * 6;
    v -= danger(t, ctx, sn, nextDiscards, solver.wrap) * caution;
    if (avoid(t)) v -= 100000;
    v += ctx.value(t) * valueWeight;
    if (best === null || v > bestV) { best = t; bestV = v; }
  }
  return best ?? hand.find((x) => !ctx.isWild(x)) ?? hand[hand.length - 1];
}

export function caution(deck, full) {
  return deck > idiv(full * 2, 3) ? 1 : (deck > idiv(full, 3) ? 2 : 4);
}

export function playClassic(g, p, act = null) {
  act = act ?? ((m) => applyClassic(g, m, p));
  if (g.current !== p) return;
  if (g.canShowIndicator(p)) act({ t: 'show' });
  const ctx = g.solver.ctx;
  if (g.phase === 'draw') {
    const d = g.topDiscard(Seats.prev(p));
    if (d) {
      const sn = seen(g.hands[p], g.discards, g.indicatorTile, [], ctx);
      const base = score(g.hands[p], g.solver, sn);
      const withD = score([...g.hands[p], d], g.solver, sn);
      const take = ctx.isWild(d) || withD - base >= 10 || (withD - base >= 7 && g.deckCount < 20);
      act({ t: take ? 'take' : 'draw' });
    } else act({ t: 'draw' });
  }
  if (!(g.phase === 'discard' && g.current === p)) return;
  const fin = g.finishingTiles(p);
  const ft = fin.find((t) => ctx.isWild(t)) ?? fin[0];
  if (ft) { act({ t: 'finish', id: ft.id }); return; }
  const sn = seen(g.hands[p], g.discards, g.indicatorTile, [], ctx);
  const t = pickDiscard(g.hands[p], g.solver, {
    seen: sn, nextDiscards: g.discards[Seats.next(p)], caution: caution(g.deckCount, 48), valueWeight: 0,
  });
  act({ t: 'discard', id: t.id });
}

export function play101(g, p, act = null) {
  act = act ?? ((m) => apply101(g, m, p));
  const ids = (ts) => ts.map((t) => t.id);
  if (g.current !== p) return;
  const ctx = g.solver.ctx;
  if (g.phase === 'draw') {
    let took = false;
    const d = g.topDiscard(Seats.prev(p));
    if (d && !ctx.isWild(d)) {
      const workable = g.isWorkable(d);
      if (!g.opened[p]) {
        const a = g.solver.best([...g.hands[p], d], 'points');
        if (a.points >= g.rules.openPoints && containsTile(a.melds.flat(), d) && a.leftovers.length >= 1) took = act({ t: 'take' });
      } else if (g.opened[p].pairs === false) {
        const before = g.solver.best(g.hands[p], 'tiles').covered;
        const after = g.solver.best([...g.hands[p], d], 'tiles').covered;
        if ((after > before || workable) && g.hands[p].length >= 2) took = act({ t: 'take' });
      } else {
        const prs = g.solver.pairs([...g.hands[p], d]).pairs;
        if ((prs.some((pr) => containsTile(pr, d)) || workable) && g.hands[p].length >= 2) took = act({ t: 'take' });
      }
    }
    if (!took) act({ t: 'draw' });
  }
  if (!(g.phase === 'play' && g.current === p)) return;

  if (!g.opened[p]) {
    const o = g.bestOpening(p);
    if (o) {
      if (!act({ t: 'open', melds: o.melds.map(ids) })) {
        const pts = (m) => Melds.evaluate(m, ctx, false)?.points ?? 0;
        const sorted = o.melds.slice().sort((a, b) => pts(a) - pts(b));
        if (sorted.length > 1) act({ t: 'open', melds: sorted.slice(1).map(ids) });
      }
    }
    const pr = !g.opened[p] ? g.bestPairs(p) : null;
    if (!g.opened[p] && pr) {
      const perPoints = g.solver.best(g.hands[p], 'points').points;
      const late = g.deckCount < 24;
      if (pr.length >= 6 || (pr.length >= g.rules.openPairs && late && perPoints < 70)) {
        const n = Math.max(g.rules.openPairs, Math.min(pr.length, idiv(g.hands[p].length, 2) - 1));
        act({ t: 'openPairs', melds: pr.slice(0, n).map(ids) });
      }
    }
  }
  if (!(g.phase === 'play' && g.current === p)) return;   // dördü de çiftle açtıysa el kapandı
  const o = g.opened[p];
  if (o) {
    if (!o.pairs) {
      for (const m of g.solver.best(g.hands[p], 'tiles').melds) if (g.hands[p].length > m.length) act({ t: 'lay', ids: ids(m) });
    } else {
      for (const pr of g.solver.pairs(g.hands[p]).pairs) if (g.hands[p].length > 2) act({ t: 'lay', ids: ids(pr) });
    }
    let changed = true;
    while (changed && g.hands[p].length > 1) {
      changed = false;
      const order = g.hands[p].slice().sort((a, b) => ctx.value(b) - ctx.value(a));
      for (const t of order) {
        if (!(!ctx.isWild(t) || g.hands[p].length <= 2)) continue;
        const m = g.table.find((x) => g.canAdd(t, x.id));
        if (m && act({ t: 'add', id: t.id, meld: m.id })) { changed = true; break; }
      }
    }
  }
  if (g.mustUseTaken) {
    act({ t: 'giveBack' });
    act({ t: 'draw' });
    if (!(g.phase === 'play' && g.current === p)) return;
  }
  const sn = seen(g.hands[p], g.discards, g.indicatorTile, g.table.map((m) => m.tiles), ctx);
  const opened = g.opened[p] !== null;
  const vw = opened ? (g.deckCount < 20 ? 14 : 6) : 2;
  const toward101 = opened ? null : (rest) => score(rest, g.solver, sn) + idiv(Math.min(g.solver.best(rest, 'points').points, 101), 3);
  const t = pickDiscard(g.hands[p], g.solver, {
    seen: sn, nextDiscards: g.discards[Seats.next(p)], caution: 0, valueWeight: vw,
    avoid: (x) => g.isWorkable(x), evalFn: toward101,
  });
  act({ t: 'discard', id: t.id });
}
