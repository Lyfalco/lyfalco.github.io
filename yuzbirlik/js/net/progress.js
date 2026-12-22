// İlerleme kuralları (iOS Services/Progress.swift ile birebir): altın, rütbe, istatistik, günlük ödül ve görev, başarı.
// Saf işlevler. Oyuncunun olayları sıraya girer; `apply` belgeye tek tek işler (yerelde gösterim ve sunucu yazımı aynı kodla).
export const MEMBER_START = 2000, GUEST_MAX = 500;

// ---- rütbe
export const TIERS = [['bronz', 'Bronz', 0, 0], ['gumus', 'Gümüş', 200, 200], ['altin', 'Altın', 500, 400], ['platin', 'Platin', 900, 700],
  ['elmas', 'Elmas', 1400, 1000], ['usta', 'Usta', 2000, 1500], ['efsane', 'Efsane', 2800, 2500]].map(([key, name, from, gold], i) => ({ i, key, name, from, gold }));
const ROMAN = ['III', 'II', 'I'];
/** { tier, div (0…2 = III…I; efsanede null), name, from, to, part (bölümdeki ilerleme 0…1) } */
export function rankOf(rp) {
  const v = Math.max(0, rp ?? 0), tier = TIERS.findLast((t) => v >= t.from), next = TIERS[tier.i + 1];
  if (!next) return { tier, div: null, name: tier.name, from: tier.from, to: null, part: 1 };
  const span = next.from - tier.from, div = Math.floor((v - tier.from) * 3 / span);
  const from = tier.from + Math.ceil(span * div / 3), to = tier.from + Math.ceil(span * (div + 1) / 3);
  return { tier, div, name: `${tier.name} ${ROMAN[div]}`, from, to, part: (v - from) / (to - from) };
}
export const BOT_CAP = 500;   // botlarla en çok Altın'ın kapısına kadar
/** Maç sonu rütbe puanı. place 0…3; on: masada başka gerçek oyuncu var; sh: kısa oyun (yarım puan). */
export function rpDelta(rp, place, on, sh) {
  const t = rankOf(rp).tier.i;
  let v = (on ? [30, 12, -8, -18] : [10, 3, -2, -5])[place];
  if (!on && rp >= BOT_CAP) return 0;
  if (v < 0 && t === 0) return 0;                      // Bronz'da puan düşmez
  if (v < 0 && on && t >= 4) v = Math.trunc(v * 3 / 2);
  if (sh) v = Math.trunc(v / 2);
  if (!on && v > 0) v = Math.min(v, BOT_CAP - rp);
  return Math.max(v, -rp);
}

// ---- günlük
export const GIFTS = [200, 250, 300, 400, 500, 750, 1000];
export const TASKS = [['g3', '3 maç oyna', 'g', 3, 150], ['w1', '1 maç kazan', 'w', 1, 200], ['hw3', '3 el bitir', 'hw', 3, 150], ['yb2', '2 maç 101 oyna', 'yb', 2, 150],
  ['ok2', '2 maç Okey oyna', 'ok', 2, 150], ['on1', 'Gerçek oyuncularla 1 maç oyna', 'on', 1, 200], ['cb1', 'Çiftle bir el bitir', 'cb', 1, 250], ['w2', '2 maç kazan', 'w', 2, 300],
  ['ac3', '101’de 3 kez el aç', 'ac', 3, 150]].map(([id, text, key, need, gold]) => ({ id, text, key, need, gold }));
export const TASK_BONUS = 250;
/** O günün üç görevi: herkeste aynı. */
export function tasksOf(day) {
  let h = 0; for (const c of day) h = (h * 31 + c.charCodeAt(0)) % 10007;
  const pool = TASKS.slice(), out = [];
  while (out.length < 3) { out.push(pool.splice(h % pool.length, 1)[0]); h = (h * 17 + 7) % 10007; }
  return out;
}
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const prevDay = (day) => { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d - 1)); };
/** Bugün alınacak hediye: { n (1…7), gold, ready } */
export function giftOf(doc, day) {
  const s = doc.seri ?? { n: 0, d: '' };
  if (s.d === day) return { n: s.n, gold: GIFTS[s.n - 1], ready: false };
  const n = s.d === prevDay(day) ? (s.n % 7) + 1 : 1;
  return { n, gold: GIFTS[n - 1], ready: true };
}

// ---- başarılar: ikinci basamakta unvan açılır
export const ACHS = [['mac', 'Müdavim', 'maç oyna', [10, 50, 200]], ['gal', 'Galip', 'maç kazan', [5, 25, 100]], ['seri', 'Yenilmez', 'maçı üst üste kazan', [3, 5, 10]],
  ['ok', 'Okey Efendisi', 'Okey maçı kazan', [5, 20, 75]], ['yb', '101 Ustası', '101 maçı kazan', [5, 20, 75]], ['cift', 'Çift Avcısı', 'eli çiftle bitir', [3, 15, 50]],
  ['okb', 'Son Nokta', 'eli okey atarak bitir', [1, 5, 20]], ['el', 'Elden Biten', 'kez 101’i elden bitir', [1, 3, 10]], ['ac', 'Büyük Açış', 've üstü sayıyla aç', [120, 150, 180]],
  ['dost', 'Sofra Kuran', 'arkadaş edin', [1, 5, 15]]].map(([id, name, text, need]) => ({ id, name, text, need }));
export const ACH_GOLD = [100, 300, 1000];
export function achValue(id, doc) {
  const s = doc.st ?? {}, n = (k) => s[k] ?? 0;
  switch (id) {
    case 'mac': return n('ok_g') + n('yb_g');
    case 'gal': return n('ok_w') + n('yb_w');
    case 'seri': return n('bs');
    case 'ok': return n('ok_w');
    case 'yb': return n('yb_w');
    case 'cift': return n('ok_cb') + n('yb_cb');
    case 'okb': return n('ok_okb') + n('yb_okb');
    case 'el': return n('yb_el');
    case 'ac': return n('yb_mx');
    case 'dost': return n('fr');
    default: return 0;
  }
}
/** Kaç basamak tamam (0…3). */
export const achLevel = (a, doc) => { const v = achValue(a.id, doc); return a.need.filter((x) => v >= x).length; };
/** Alınmayı bekleyen ödüller: [{ id, gold, text }] (rütbe, başarı, görev). */
export function claims(doc, day) {
  const got = new Set(doc.ach ?? []), out = [];
  for (const t of TIERS.slice(1)) if ((doc.peak ?? 0) >= t.from && !got.has(`r${t.i}`)) out.push({ id: `r${t.i}`, gold: t.gold, kind: 'rank', tier: t });
  for (const a of ACHS) for (let k = 0; k < achLevel(a, doc); k++) if (!got.has(`${a.id}${k}`)) out.push({ id: `${a.id}${k}`, gold: ACH_GOLD[k], kind: 'ach', ach: a, k });
  const c = doc.day?.d === day ? doc.day : { c: {}, done: [] }, ts = tasksOf(day), done = c.done ?? [];
  for (const t of ts) if ((c.c?.[t.key] ?? 0) >= t.need && !done.includes(t.id)) out.push({ id: t.id, gold: t.gold, kind: 'task', task: t });
  if (ts.every((t) => done.includes(t.id)) && !done.includes('hepsi')) out.push({ id: 'hepsi', gold: TASK_BONUS, kind: 'task' });
  return out;
}

// ---- görünüm
export const FRAMES = [...TIERS.map((t) => ({ id: t.key, name: t.name, tier: t.i, gold: 0 })), { id: 'kadife', name: 'Kadife', tier: null, gold: 1500 }, { id: 'cini', name: 'Çini', tier: null, gold: 3000 }, { id: 'zumrut', name: 'Zümrüt', tier: null, gold: 6000 }];
export const hasFrame = (f, doc) => (f.tier !== null ? (doc.peak ?? 0) >= TIERS[f.tier].from : (doc.own ?? []).includes(f.id));
export const frameOf = (doc) => { const f = FRAMES.find((x) => x.id === doc?.frame); return f && hasFrame(f, doc) ? f.id : 'bronz'; };
export const DEFAULT_TITLE = 'Yeni Oyuncu';
export const titlesOf = (doc) => [DEFAULT_TITLE, ...ACHS.filter((a) => achLevel(a, doc) >= 2).map((a) => a.name)];
export const titleOf = (doc) => (titlesOf(doc).includes(doc?.title) ? doc.title : DEFAULT_TITLE);
export const COLORS = [['komur', '#2b343c', '#171c21'], ['gece', '#1d4a86', '#0f2547'], ['bordo', '#7c2540', '#3a0f1d'], ['zumrut', '#17694d', '#0a3527'], ['mor', '#583085', '#291342'], ['altin', '#8a6420', '#3f2b0a']];
export const colorOf = (doc) => COLORS.find((c) => c[0] === doc?.bg) ?? COLORS[0];

// ---- olaylar
/** t: 'g' altın (n) · 'r' maç (m, pl, on, sh, s giriş) · 'h' el (m, w, okb, cb, el, op açış sayısı, ac açtı) · 'c' ödül (id, n, dy günlük mü) · 'd' günlük hediye · 'b' satın alma (id, n) · 'u' üyelik hediyesi · 'x' en büyük değer (k, n). Hepsinde d: gün. */
export function apply(doc, e, guest) {
  const o = { ...doc, st: { ...(doc.st ?? {}) } }, s = o.st, inc = (k, n = 1) => { if (n) s[k] = (s[k] ?? 0) + n; }, max = (k, n) => { if (n > (s[k] ?? 0)) s[k] = n; };
  o.chips = o.chips ?? 0; o.games = o.games ?? 0; o.wins = o.wins ?? 0; o.rp = o.rp ?? 0; o.peak = o.peak ?? 0;
  if (e.d && o.day?.d !== e.d && !(o.day?.d > e.d)) o.day = { d: e.d, c: {}, done: [] };
  if (o.day) o.day = { d: o.day.d, c: { ...o.day.c }, done: [...(o.day.done ?? [])] };
  const today = o.day?.d === e.d, tick = (k, n = 1) => { if (n && today) o.day.c[k] = (o.day.c[k] ?? 0) + n; };
  switch (e.t) {
    case 'g': o.chips += e.n; break;
    case 'r': {
      const w = e.pl === 0 ? 1 : 0;
      o.games++; o.wins += w; inc(`${e.m}_g`); inc(`${e.m}_w`, w); if (!w) inc(`${e.m}_p${e.pl + 1}`); if (e.on) inc(`${e.m}_on`);
      s.cs = w ? (s.cs ?? 0) + 1 : 0; max('bs', s.cs);
      if (e.s) inc(w ? 'gw' : 'gl', w ? e.s * 3 : e.s);
      o.rp += rpDelta(o.rp, e.pl, !!e.on, !!e.sh); o.peak = Math.max(o.peak, o.rp);
      tick('g'); tick('w', w); tick(e.m); if (e.on) tick('on'); break;
    }
    case 'h':
      inc(`${e.m}_h`); inc(`${e.m}_hw`, e.w ? 1 : 0); inc(`${e.m}_okb`, e.w && e.okb ? 1 : 0); inc(`${e.m}_cb`, e.w && e.cb ? 1 : 0); inc(`${e.m}_el`, e.w && e.el ? 1 : 0);
      inc(`${e.m}_ac`, e.ac ? 1 : 0); max(`${e.m}_mx`, e.op ?? 0);
      tick('h'); tick('hw', e.w ? 1 : 0); tick('cb', e.w && e.cb ? 1 : 0); tick('ac', e.ac ? 1 : 0); break;
    case 'c':
      if (e.dy) { if (today && !o.day.done.includes(e.id)) { o.day.done.push(e.id); o.chips += e.n; } }
      else if (!(o.ach ?? []).includes(e.id)) { o.ach = [...(o.ach ?? []), e.id]; o.chips += e.n; }
      break;
    case 'd': { const g = giftOf(o, e.d); if (g.ready && !((o.seri?.d ?? '') > e.d)) { o.seri = { n: g.n, d: e.d }; o.chips += g.gold; } break; }
    case 'b': if (!(o.own ?? []).includes(e.id) && o.chips >= e.n) { o.chips -= e.n; o.own = [...(o.own ?? []), e.id]; } break;
    case 'u': if (!o.uye && !guest) { o.uye = true; o.chips = Math.max(o.chips, MEMBER_START); } break;
    case 'x': max(e.k, e.n); break;
  }
  o.chips = Math.max(0, guest ? Math.min(o.chips, GUEST_MAX) : o.chips);
  return o;
}
/** Sunucuya yazılan alanlar. */
export const GAME_FIELDS = ['chips', 'games', 'wins', 'rp', 'peak', 'st', 'day', 'seri', 'ach', 'own', 'uye'];
