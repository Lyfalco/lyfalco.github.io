// "Taş At" seçili taş yokken hangi taşı atar (AutoDiscard.swift ile aynı kural):
// perdeki, okey, işlek ve ters çevrilmiş taşlar korunur; boştakilerden en işlevsizi gider, eşitse son çekilen.
import { Melds } from '../engine/core.js';
import { potential, score, seen } from '../engine/bots.js';

/** groups: ıstakada yan yana dizili taş grupları; pairsMode: çiftle açmış; pairGoal: bu kadar çift varsa çiftler de korunur. */
export function autoDiscard({ hand, fresh, solver, discards, indicator, table = [], groups = [], workable = () => false, flipped = new Set(), pairsMode = false, pairGoal = 5, opened = false, toward101 = false }) {
  const ctx = solver.ctx, keep = new Set(), pairKeep = new Set(), add = (set, ts) => ts.forEach((t) => set.add(t.id));
  const pr = solver.pairs(hand).pairs, onRack = groups.filter((g) => Melds.isPair(g, ctx)).length;
  if (!pairsMode) { solver.best(hand, toward101 ? 'points' : 'tiles').melds.forEach((m) => add(keep, m)); groups.filter((g) => Melds.evaluate(g, ctx, solver.wrap)).forEach((g) => add(keep, g)); }
  if (pairsMode || pr.length >= pairGoal || onRack >= 3) pr.forEach((x) => add(pairKeep, x));
  const safe = hand.filter((t) => !ctx.isWild(t) && !workable(t));
  const loose = safe.filter((t) => !keep.has(t.id)), free = loose.filter((t) => !pairKeep.has(t.id)), calm = free.filter((t) => !flipped.has(t.id));
  const pool = [calm, free, loose, safe, hand].find((x) => x.length) ?? [];
  const sn = seen(hand, discards, indicator, table, ctx), rest = hand.filter((t) => !keep.has(t.id));
  let best = null, bv = -Infinity;
  for (const t of pool) {
    // boştaki taş perleri bozmaz: yalnız geride kalanların per olma ihtimali değişir (yeniden çözmek gerekmez)
    const v = (loose.length ? potential(rest.filter((x) => x.id !== t.id), ctx, sn, solver.wrap) : score(hand.filter((x) => x.id !== t.id), solver, sn)) * 100
      + ctx.value(t) * (opened ? 100 : 0) + (t.id === fresh ? 1 : 0);
    if (v > bv) { best = t; bv = v; }
  }
  return best;
}
