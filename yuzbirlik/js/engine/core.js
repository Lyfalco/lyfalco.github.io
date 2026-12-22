// Motor çekirdeği — OkeyMasa/Engine/Core.swift ile birebir (docs/PROTOKOL.md).
// Taş: { id, color: 0…3 | null (sahte okey), number: 1…13 | 0 }

export const COLOR_KEYS = ['kirmizi', 'sari', 'mavi', 'siyah'];
export const COLOR_TITLES = ['Kırmızı', 'Sarı', 'Yeşil', 'Siyah'];

export const isFake = (t) => t.color === null;
export const assetKey = (t) => (isFake(t) ? 'sahte' : `${COLOR_KEYS[t.color]}-${t.number}`);
export const imageName = (t) => 'tas_' + assetKey(t);
export const flatImageName = (t) => 'duz_' + assetKey(t);

export function fullSet() {
  const out = [];
  let id = 0;
  for (let k = 0; k < 2; k++)
    for (let c = 0; c < 4; c++)
      for (let n = 1; n <= 13; n++) out.push({ id: id++, color: c, number: n });
  out.push({ id: id++, color: null, number: 0 });
  out.push({ id: id, color: null, number: 0 });
  return out;
}

/** Yüz: { color, number }; index 0…51 */
export const faceIndex = (f) => f.color * 13 + (f.number - 1);
export const faceTitle = (f) => `${COLOR_TITLES[f.color]} ${f.number}`;
export const faceEq = (a, b) => a.color === b.color && a.number === b.number;

/** Göstergeye göre okeyi bilen bağlam. */
export class OkeyContext {
  constructor(indicator) {
    this.indicator = indicator;
    this.okey = { color: indicator.color, number: indicator.number === 13 ? 1 : indicator.number + 1 };
  }
  isWild(t) { return !isFake(t) && t.color === this.okey.color && t.number === this.okey.number; }
  /** Jokersiz yüz; okey için null. Sahte okey okeyin yüzünü alır. */
  face(t) {
    if (this.isWild(t)) return null;
    if (isFake(t)) return this.okey;
    return { color: t.color, number: t.number };
  }
  value(t) { const f = this.face(t); return f ? f.number : 0; }
}

// MARK: Per denetimi

export const Melds = {
  /** Seri ya da grup mu? wrap: klasikte 12-13-1 geçerli. → { kind, points, lo, hi } | null */
  evaluate(tiles, ctx, wrap) {
    if (tiles.length < 3) return null;
    const wild = tiles.filter((t) => ctx.isWild(t)).length;
    const faces = tiles.map((t) => ctx.face(t)).filter((f) => f);
    if (faces.length === 0) return null;

    const nums = new Set(faces.map((f) => f.number));
    const cols = new Set(faces.map((f) => f.color));
    if (tiles.length <= 4 && nums.size === 1 && cols.size === faces.length) {
      const n = faces[0].number;
      // tek taş + iki okey hem grup hem seri olabilir: değeri büyük olan (5+okey+okey = 5-6-7)
      if (faces.length === 1 && tiles.length === 3 && n < 12) return { kind: 'run', points: 3 * n + 3, lo: n, hi: n + 2 };
      return { kind: 'group', points: n * tiles.length, lo: n, hi: n };
    }
    if (!(cols.size === 1 && nums.size === faces.length)) return null;
    const variants = [faces.map((f) => f.number)];
    if (wrap && faces.some((f) => f.number === 1)) variants.push(faces.map((f) => (f.number === 1 ? 14 : f.number)));
    let best = null;
    for (const ns of variants) {
      const s = [...ns].sort((a, b) => a - b);
      let lo = s[0], hi = s[s.length - 1];
      const maxHi = ns.includes(14) ? 14 : 13;
      if (hi > maxHi) continue;
      const gaps = hi - lo + 1 - s.length;
      if (!(gaps >= 0 && gaps <= wild)) continue;
      let extra = wild - gaps;
      while (extra > 0 && hi < maxHi) { hi++; extra--; }
      while (extra > 0 && lo > 1) { lo--; extra--; }
      if (extra > 0) continue;
      if (hi - lo + 1 > 13) continue;
      if (lo === 1 && hi === 14) continue;
      let pts = 0;
      for (let v = lo; v <= hi; v++) pts += v === 14 ? 1 : v;
      if (best === null || pts > best.points) best = { kind: 'run', points: pts, lo, hi };
    }
    return best;
  },

  isPair(tiles, ctx) {
    if (tiles.length !== 2) return false;
    const f = tiles.map((t) => ctx.face(t)).filter((x) => x);
    return f.length < 2 || faceEq(f[0], f[1]);
  },

  pairValue(tiles, ctx) {
    const f = tiles.map((t) => ctx.face(t)).filter((x) => x);
    return (f.length ? f[0].number : ctx.okey.number) * 2;
  },
};

// MARK: Rastgele (SplitMix64, BigInt)

const M64 = 0xFFFFFFFFFFFFFFFFn;
const GOLD = 0x9E3779B97F4A7C15n;

export class SeededRNG {
  constructor(seed) { this.state = (BigInt(seed) + GOLD) & M64; }
  next() {
    this.state = (this.state + GOLD) & M64;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M64;
    z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M64;
    return z ^ (z >> 31n);
  }
}

/** Fisher–Yates: i = n-1 … 1, j = next() % (i+1). */
export function portableShuffled(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Number(rng.next() % BigInt(i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

export const Seats = {
  next: (p) => (p + 1) % 4,
  prev: (p) => (p + 3) % 4,
};

/** Kimliğe göre dizideki yer (Swift firstIndex(of:)). */
export const indexOfTile = (arr, t) => arr.findIndex((x) => x.id === t.id);
export const containsTile = (arr, t) => arr.some((x) => x.id === t.id);

/** Swift max(by:) / min(by:): eşitlikte ilk. */
export function argMax(arr, key) {
  let bi = 0;
  for (let i = 1; i < arr.length; i++) if (key(arr[bi]) < key(arr[i])) bi = i;
  return bi;
}
export function argMin(arr, key) {
  let bi = 0;
  for (let i = 1; i < arr.length; i++) if (key(arr[i]) < key(arr[bi])) bi = i;
  return bi;
}
