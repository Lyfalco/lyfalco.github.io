// Dengeli dağıtım — OkeyMasa/Engine/Deal.swift ile birebir.
import { fullSet, portableShuffled, isFake, OkeyContext, faceEq } from './core.js';

export const MAX_TRIES = 8;

/** sizes[g]: genel koltuk g'nin taş sayısı. → { indicator, hands, deck, tries, spread } */
export function balanced(rng, sizes) {
  let best = null;
  for (let k = 1; k <= MAX_TRIES; k++) {
    const all = portableShuffled(fullSet(), rng);
    const gi = all.findIndex((t) => !isFake(t));
    const ind = all.splice(gi, 1)[0];
    const hands = [];
    for (const n of sizes) hands.push(all.splice(0, n));
    const ctx = new OkeyContext({ color: ind.color, number: ind.number });
    const q = hands.map((h) => quality(h, ctx));
    const doubleOkey = hands.some((h) => h.filter((t) => ctx.isWild(t)).length === 2);
    const spread = Math.max(...q) - Math.min(...q) + (doubleOkey ? 12 : 0);
    const r = { indicator: ind, hands, deck: all, tries: k, spread };
    if (best === null || spread < best.spread) best = r;
    if (spread * 10 <= Math.min(...sizes) * 13) return r;
  }
  return best;
}

export function quality(hand, ctx) {
  let s = 0;
  const faces = [];
  for (const t of hand) { const f = ctx.face(t); if (f) faces.push(f); else s += 12; }
  for (let i = 0; i < faces.length; i++) {
    for (let j = i + 1; j < faces.length; j++) {
      const a = faces[i], b = faces[j];
      if (a.color === b.color) {
        const d = Math.abs(a.number - b.number);
        if (d === 0) s += 2; else if (d === 1) s += 4; else if (d === 2) s += 2;
      } else if (a.number === b.number) s += 3;
    }
  }
  return s;
}

export { faceEq };
