// 101 orta masa (Board101.swift'in karşılığı): 13 sütunlu seri bölmesi, aynı sayılar bölmesi,
// ortada gösterge · okey · deste, sağda çiftler için dikey bölmeler.
// Seri taşı kendi sayısının sütununda durur: hangi uca ne işleneceği boş hücreden okunur.
import { img, esc, hsb } from './base.js';

export const BOARD = { side: 112, pad: 5, console: 42, gap: 5, head: 11, rows: 8, pairCols: 3 };
const INK = ['#c22f26', '#bd7c06', '#0d7f8b', '#26211c'];

/** Yerleşim (iki istemcide aynı): her per için satır, sütun ve hücreler. Hücre: { t, col, n, color }. */
export function layoutMelds(table, ctx) {
  const runs = [], groups = [], pairs = [];
  const runRows = [];                       // satır → [[ilk, son sütun]]
  let groupN = 0;
  const pairCols = [];                      // sütun → { owner, n }
  for (const m of table) {
    if (m.kind === 'run') {
      const i = m.tiles.findIndex((t) => ctx.face(t));
      const f = ctx.face(m.tiles[i]), lo = f.number - i, hi = lo + m.tiles.length - 1;
      // önce boş satır; satırlar dolunca araya en az bir boş hücreyle sığan satır
      let r = runRows.length < BOARD.rows ? runRows.length : runRows.findIndex((s) => s.every(([a, b]) => hi + 1 < a || lo - 1 > b));
      if (r < 0) r = runRows.length;
      (runRows[r] = runRows[r] ?? []).push([lo, hi]);
      runs.push({ m, row: r, col: lo - 1, len: m.tiles.length, cells: m.tiles.map((t, k) => ({ t, col: lo - 1 + k, n: lo + k, color: f.color })) });
    } else if (m.kind === 'group') {
      // her rengin yeri sabit: kırmızı, sarı, yeşil, siyah; eksik renk boş hücre
      const n = m.tiles.map((t) => ctx.face(t)).find((f) => f).number;
      const slots = [null, null, null, null];
      for (const t of m.tiles) { const f = ctx.face(t); if (f) slots[f.color] = { t, n, color: f.color }; }
      for (const t of m.tiles) if (!ctx.face(t)) { const k = slots.indexOf(null); slots[k] = { t, n, color: null }; }
      const g = groupN++;
      groups.push({ m, row: Math.floor(g / 3), col: (g % 3) * 4.5, len: 4, n, cells: slots.map((s, k) => s && { ...s, col: (g % 3) * 4.5 + k }).filter(Boolean), free: slots.indexOf(null) });
    } else {
      let c = pairCols.findIndex((x) => x.owner === m.owner && x.n < BOARD.rows);
      if (c < 0 && pairCols.length < BOARD.pairCols) { c = pairCols.length; pairCols.push({ owner: m.owner, n: 0 }); }
      if (c < 0) c = pairCols.reduce((b, x, k) => (x.n < pairCols[b].n ? k : b), 0);
      const face = m.tiles.map((t) => ctx.face(t)).find((f) => f) ?? ctx.okey;
      pairs.push({ m, row: pairCols[c].n++, col: c, len: 2, cells: m.tiles.map((t, k) => ({ t, col: k, n: face.number, color: ctx.face(t) ? face.color : null })) });
    }
  }
  const rows = Math.max(BOARD.rows, runRows.length, Math.ceil(groupN / 3), ...pairCols.map((x) => x.n));
  return { runs, groups, pairs, rows, pairCols };
}

/** Seçili taşın bu perde oturacağı hücre (perin başına göre sütun). */
export function ghostCol(e, game, t) {
  const x = game.extended(e.m, t);
  if (!x) return null;
  if (e.m.kind === 'group') return e.free;
  return x[0].id === t.id ? -1 : e.len;
}

/** Eksik rengin boş yeri: o rengin soluk çerçevesi. */
const TINT = ['#ff7a6b', '#f0b63c', '#3cc3d0', '#b9b3a8'];
const mini = (c, w, h, ctx, x) => {
  const wild = ctx.isWild(c.t), fake = c.t.color === null;
  return `<i class="mt ${wild ? 'wild' : ''} ${fake ? 'fake' : ''}" style="left:${x}px;width:${w}px;height:${h}px;font-size:${Math.min(h * 0.8, w * (c.n > 9 ? 0.78 : 0.95))}px;color:${c.color === null ? '#26211c' : INK[c.color]}">${c.n}</i>`;
};

export function boardGeometry(width, height, rows) {
  const B = BOARD;
  const t = (width - 2 * B.pad - 3 * B.gap - B.console - 24) / (13 + 13 + 6);
  return { t, rowH: (height - 2 * B.pad - B.head) / rows, bodyH: height - 2 * B.pad - B.head };
}

/** seat(p): koltuk; targets: işlenebilecek perler; ghost: seçili/sürüklenen taş; hot: üstünde durulan per. */
export function boardHTML({ game, width, height, seat, targets, ghost, hot, consoleHTML }) {
  const ctx = game.ctx, L = layoutMelds(game.table, ctx);
  const { t, rowH, bodyH } = boardGeometry(width, height, L.rows);
  const tw = t - 0.6, th = rowH - 1.6;
  const own = (p) => hsb(seat(p).hue, 0.55, 0.95);
  const meld = (e, x0) => {
    const x = x0 + e.col * t, on = targets.has(e.m.id), g = on && ghost ? ghostCol(e, game, ghost) : null;
    const f = g !== null ? ctx.face(ghost) : null;
    return `<div class="bm ${on ? 'target' : ''} ${hot === e.m.id ? 'hot' : ''}" data-act="meld" data-meld="${e.m.id}" title="${esc(seat(e.m.owner).name)}"
      style="left:${x}px;top:${e.row * rowH + 0.8}px;width:${e.len * t - 0.6}px;height:${th}px;--own:${own(e.m.owner)}">
      ${e.cells.map((c) => mini(c, tw, th, ctx, (c.col - e.col) * t)).join('')}
      ${e.free >= 0 && g === null && !e.cells.some((c) => c.color === null) ? `<i class="mt gap" style="left:${e.free * t}px;width:${tw}px;height:${th}px;color:${TINT[e.free]}"></i>` : ''}
      ${g !== null ? `<i class="mt ghost" style="left:${g * t}px;width:${tw}px;height:${th}px;font-size:${th * 0.7}px">${f ? f.number : '★'}</i>` : ''}</div>`;
  };
  const grid = (w, inner, cls, head) => `<div class="bsec ${cls}" style="width:${w}px"><div class="bsh" style="height:${BOARD.head}px">${head}</div>
    <div class="bcells" style="height:${bodyH}px;--t:${t}px;--r:${rowH}px">${inner}</div></div>`;
  const nums = Array.from({ length: 13 }, (_, i) => `<span style="width:${t}px">${i + 1}</span>`).join('');
  const empty = game.table.length ? '' : `<div class="bempty2"><b>Henüz açan yok</b><span>Seriler sayısının sütununa iner</span></div>`;
  const colW = 2 * t + 4;
  const pcols = Array.from({ length: BOARD.pairCols }, (_, c) => `<div class="pcol" style="width:${colW}px;height:${bodyH}px">${L.pairs.filter((e) => e.col === c).map((e) => meld({ ...e, col: 0 }, 2)).join('')}</div>`).join('');
  return `<div class="board2 glass strong" data-act="bigTable" style="width:${width}px;height:${height}px;padding:${BOARD.pad}px;gap:${BOARD.gap}px">
    ${grid(13 * t + 4, L.runs.map((e) => meld(e, 2)).join('') + empty, 'runs', `<em>${nums}</em>`)}
    ${grid(13 * t + 4, L.groups.map((e) => meld(e, 2)).join(''), 'groups', 'AYNI SAYI')}
    <div class="bcons" style="width:${BOARD.console}px">${consoleHTML}</div>
    <div class="bsec pairs" style="width:${3 * colW + 4}px"><div class="bsh" style="height:${BOARD.head}px">ÇİFT</div><div class="pcols">${pcols}</div></div></div>`;
}

/** Açış rozeti: çiftle açan 7-7, seriyle açan 5-6-7 yelpazesi ve açtığı sayı. */
export function openFan(o, big = false) {
  const ts = o.pairs ? [['7', 0], ['7', 0]] : [['5', 2], ['6', 2], ['7', 2]];
  return `<span class="mfan ${o.pairs ? 'pair' : 'run'} ${big ? 'big' : ''}">${ts.map(([n, c], i) => `<i style="color:${INK[c]};--k:${i - (ts.length - 1) / 2}">${n}</i>`).join('')}</span>`;
}
export const openBadge = (o) => `<div class="obdg ${o.pairs ? 'pair' : ''}">${openFan(o)}<b>${o.n}${o.pairs ? ' çift' : ''}</b></div>`;
