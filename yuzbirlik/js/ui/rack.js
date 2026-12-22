// RackView.swift'in web karşılığı: 2×15 yuva, dokun seç, sürükle (komşular yaylanarak açılır),
// atma yuvasına bırak / yukarı fırlat = at, başka yere bırak = yerine dön, basılı tut (0,45 sn) = ters çevir.
import { RACK, SPRITE, img, toStage, stageRect, inRect, Sound, haptic, esc } from './base.js';
import { imageName } from '../engine/core.js';

export const PER_ROW = 15;
export const PHANTOM = -99;

export class RackLayout {
  constructor() { this.slots = new Array(30).fill(null); }
  clone() { const l = new RackLayout(); l.slots = this.slots.slice(); return l; }

  /** Elde olmayanları çıkar, yeni gelenleri boş yuvaya koy (alt sıra önce). */
  sync(hand) {
    const ids = new Set(hand.map((t) => t.id));
    for (let i = 0; i < 30; i++) if (this.slots[i] !== null && !ids.has(this.slots[i])) this.slots[i] = null;
    const present = new Set(this.slots.filter((x) => x !== null));
    for (const t of hand) {
      if (present.has(t.id)) continue;
      let i = -1;
      for (let s = PER_ROW; s < 30; s++) if (this.slots[s] === null) { i = s; break; }
      if (i < 0) i = this.slots.indexOf(null);
      if (i >= 0) this.slots[i] = t.id;
    }
  }

  /** Grupları aralarında bir boşlukla dizer; sığmayan grup alt sıraya geçer. */
  arrange(groups, leftovers) {
    this.slots = new Array(30).fill(null);
    let row = 0, col = 0;
    const place = (g) => {
      if (col + g.length > PER_ROW && row === 0) { row = 1; col = 0; }
      for (const t of g) {
        if (col >= PER_ROW) { if (row === 0) { row = 1; col = 0; } else break; }
        this.slots[row * PER_ROW + col] = t.id; col++;
      }
      col++;
    };
    for (const g of groups) place(g);
    if (leftovers.length) place(leftovers);
    const present = new Set(this.slots.filter((x) => x !== null));
    for (const t of [...groups.flat(), ...leftovers]) {
      if (present.has(t.id)) continue;
      const i = this.slots.indexOf(null);
      if (i >= 0) this.slots[i] = t.id;
    }
  }

  move(id, target) {
    const from = this.slots.indexOf(id);
    if (from < 0 || target === from || target < 0 || target >= 30) return;
    const s = this.slots;
    if (s[target] === null) { s[target] = id; s[from] = null; return; }
    const row = Math.floor(target / PER_ROW), lo = row * PER_ROW, hi = lo + PER_ROW;
    s[from] = null;
    let right = null, left = null;
    for (let i = lo; i < hi; i++) if (i > target && s[i] === null) { right = i; break; }
    for (let i = hi - 1; i >= lo; i--) if (i < target && s[i] === null) { left = i; break; }
    let useRight;
    if (right !== null && left !== null) useRight = right - target <= target - left;
    else if (right !== null) useRight = true;
    else if (left !== null) useRight = false;
    else { s[from] = s[target]; s[target] = id; return; }
    if (useRight) { for (let i = right; i > target; i--) s[i] = s[i - 1]; }
    else { for (let i = left; i < target; i++) s[i] = s[i + 1]; }
    s[target] = id;
  }

  slot(id) { const i = this.slots.indexOf(id); return i < 0 ? null : i; }

  groups() {
    const out = [];
    for (let r = 0; r < 2; r++) {
      let cur = { slots: [], ids: [] };
      for (let c = 0; c < PER_ROW; c++) {
        const s = r * PER_ROW + c, id = this.slots[s];
        if (id !== null && id !== PHANTOM) { cur.slots.push(s); cur.ids.push(id); }
        else { if (cur.ids.length) out.push(cur); cur = { slots: [], ids: [] }; }
      }
      if (cur.ids.length) out.push(cur);
    }
    return out;
  }

  makeRoom(target) {
    const free = this.slots.indexOf(null);
    if (target < 0 || target >= 30 || free < 0) return;
    this.slots[free] = PHANTOM;
    this.move(PHANTOM, target);
  }
}

export class RackMetrics {
  constructor(width) { this.width = width; }
  get height() { return this.width * RACK.resH / RACK.resW; }
  get k() { return this.width / RACK.orto; }
  get tileW() { return SPRITE.w * this.k; }
  get tileH() { return SPRITE.h * this.k; }
  get lift() { return this.tileH * 0.18; }
  center(slot) {
    const r = Math.floor(slot / PER_ROW), c = slot % PER_ROW, k = this.k;
    return { x: this.width / 2 + (-RACK.nslot * RACK.slot / 2 + RACK.slot / 2 + c * RACK.slot) * k, y: this.height / 2 - RACK.rowV[r] * k };
  }
  nearestSlot(p) {
    let best = 0, bd = Infinity;
    for (let s = 0; s < 30; s++) { const c = this.center(s); const d = Math.hypot(c.x - p.x, (c.y - p.y) * 1.1); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  onRack(p) {
    return p.x > -this.tileW * 0.9 && p.x < this.width + this.tileW * 0.9 &&
      p.y > this.center(0).y - this.tileH * 0.45 && p.y < this.height + this.tileH * 0.7;
  }
}

/**
 * props: tiles(Map id→Tile), layout(RackLayout, yerinde değişir), selected, fresh, highlight(Set), flipped(Set),
 * dropTarget(sahne dikdörtgeni|null), incoming(yuva|null), dropZones({id: rect}), zoneAccepts(t,id), groupLabel(ts)
 * cb: onSelect(id|null), onLayout(), onDropOut(t), onDropZone(t,id), onZoneHover(id|null), onDropHover(bool), onDragTile(t|null), onFlip()
 */
export class RackView {
  constructor(width, props, cb) {
    this.m = new RackMetrics(width);
    this.props = props; this.cb = cb;
    this.el = document.createElement('div');
    this.el.className = 'rack';
    this.el.style.width = `${width}px`; this.el.style.height = `${this.m.height}px`;
    this.el.innerHTML = `<img class="rack-img" src="${img('istaka')}" draggable="false" alt=""><div class="rack-inc"></div><div class="rack-labels"></div>`;
    this.incEl = this.el.querySelector('.rack-inc');
    this.labelsEl = this.el.querySelector('.rack-labels');
    const hitW = RACK.slot * this.m.k, hitH = 1.40 * this.m.k;
    Object.assign(this.incEl.style, { width: `${hitW * 0.96}px`, height: `${hitH}px`, borderRadius: `${hitW * 0.14}px` });
    this.hitW = hitW; this.hitH = hitH;
    this.tileEls = new Map();
    this.drag = null; this.hover = null; this.zone = null; this.overDrop = false;
  }

  set(props) { Object.assign(this.props, props); this.render(); }

  tileEl(id) {
    let e = this.tileEls.get(id);
    if (e) return e;
    const { tileW, tileH } = this.m;
    e = document.createElement('div');
    e.className = 'rt';
    e.style.width = `${tileW}px`; e.style.height = `${tileH}px`;
    e.innerHTML = `<div class="flip"><img class="front" draggable="false" alt=""><img class="back" src="${img('tas_arka')}" draggable="false" alt=""></div>
      <i class="dot"></i><div class="hit" style="width:${this.hitW}px;height:${this.hitH}px"></div>`;
    e.querySelector('.hit').addEventListener('pointerdown', (ev) => this.down(ev, id));
    this.el.appendChild(e);
    this.tileEls.set(id, e);
    return e;
  }

  shownLayout() {
    const { layout, incoming } = this.props;
    const shown = layout.clone();
    if (this.drag && this.hover !== null) shown.move(this.drag.id, this.hover);
    else if (!this.drag && incoming != null) shown.makeRoom(incoming);
    return shown;
  }

  render() {
    const { tiles, layout, selected, fresh, highlight, flipped, incoming, groupLabel } = this.props;
    const { tileW, tileH, lift } = this.m;
    const shown = this.shownLayout();
    const ids = new Set(layout.slots.filter((x) => x !== null && x !== PHANTOM));
    for (const [id, e] of this.tileEls) if (!ids.has(id) || !tiles.has(id)) { e.remove(); this.tileEls.delete(id); }

    // gelecek taşın yeri
    if (incoming != null && !this.drag) {
      const c = this.m.center(incoming);
      this.incEl.style.transform = `translate(${c.x - this.hitW * 0.48}px,${c.y - this.hitH / 2}px)`;
      this.incEl.classList.add('on');
    } else this.incEl.classList.remove('on');

    for (const id of ids) {
      const tile = tiles.get(id);
      if (!tile) continue;
      const e = this.tileEl(id);
      const s = shown.slot(id) ?? layout.slot(id);
      const d = this.drag?.id === id ? this.drag : null;
      const dragging = d && d.moved, pressed = d && !d.moved;
      const lifted = selected === id && !d;
      const base = this.m.center(s);
      let x, y;
      if (dragging) { x = d.start.x + d.tx; y = d.start.y + d.ty - lift; }
      else { x = base.x; y = base.y - (lifted ? tileH * 0.12 : (pressed ? tileH * 0.06 : 0)); }
      const sc = dragging ? 1.16 : (pressed ? 1.07 : 1);
      const rot = dragging ? d.tilt : 0, pitch = dragging ? d.pitch : 0;
      e.style.transform = `translate(${x - tileW / 2}px,${y - tileH / 2}px) perspective(${tileH * 3}px) rotateX(${pitch}deg) rotate(${rot}deg) scale(${sc})`;
      e.style.zIndex = dragging ? 1000 : String(Math.floor(s / PER_ROW) * 100 + (s % PER_ROW));
      e.classList.toggle('dragging', !!dragging);
      e.classList.toggle('lifted', lifted);
      e.classList.toggle('fresh', fresh === id && !dragging && !lifted);
      e.classList.toggle('over', !!dragging && this.overDrop);
      e.classList.toggle('hl', highlight?.has(id) && !flipped.has(id));
      e.classList.toggle('flipped', flipped.has(id));
      const front = e.querySelector('.front');
      const src = img(imageName(tile));
      if (front.getAttribute('src') !== src) front.setAttribute('src', src);
    }

    // dizili perlerin rozeti
    let labels = '';
    if (groupLabel) {
      for (const g of shown.groups()) {
        const ts = g.ids.map((i) => tiles.get(i)).filter(Boolean);
        if (ts.length !== g.ids.length) continue;
        const text = groupLabel(ts);
        if (!text) continue;
        const a = this.m.center(g.slots[0]), b = this.m.center(g.slots[g.slots.length - 1]);
        labels += `<b class="glabel" style="left:${(a.x + b.x) / 2}px;top:${a.y - this.hitH / 2 - 7}px">${esc(text)}</b>`;
      }
    }
    if (this.labelsEl.innerHTML !== labels) this.labelsEl.innerHTML = labels;
  }

  // ---- sürükleme
  local(ev) { const p = toStage(ev.clientX, ev.clientY); return { x: p.x - this.origin.x, y: p.y - this.origin.y, gx: p.x, gy: p.y }; }

  down(ev, id) {
    if (ev.button !== undefined && ev.button !== 0) return;
    ev.preventDefault();
    Sound.unlock();
    const slot = this.props.layout.slot(id);
    if (slot === null) return;
    const r = stageRect(this.el);
    this.origin = { x: r.x, y: r.y };
    const p = this.local(ev);
    this.drag = { id, start: this.m.center(slot), p0: p, tx: 0, ty: 0, moved: false, flippedNow: false, tilt: 0, pitch: 0, samples: [{ x: p.x, y: p.y, t: performance.now() }] };
    haptic(6);
    const target = ev.currentTarget;
    try { target.setPointerCapture?.(ev.pointerId); } catch { /* sentetik olay */ }
    const move = (e) => this.moveDrag(e);
    const up = (e) => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); this.up(e); };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
    clearTimeout(this.pressTimer);
    this.pressTimer = setTimeout(() => {
      const d = this.drag;
      if (!d || d.id !== id || d.moved || d.flippedNow) return;
      d.flippedNow = true;
      const f = this.props.flipped;
      if (f.has(id)) f.delete(id); else f.add(id);
      haptic(18);
      Sound.tile(true);
      this.cb.onFlip?.();
      this.render();
    }, 450);
    this.render();
  }

  velocity() {
    const s = this.drag.samples;
    if (s.length < 2) return { vx: 0, vy: 0 };
    const a = s[0], b = s[s.length - 1];
    const dt = Math.max(1, b.t - a.t) / 1000;
    return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt };
  }

  moveDrag(ev) {
    const d = this.drag;
    if (!d || d.flippedNow) return;
    const p = this.local(ev);
    const now = performance.now();
    d.samples.push({ x: p.x, y: p.y, t: now });
    while (d.samples.length > 2 && now - d.samples[0].t > 90) d.samples.shift();
    const tx = p.x - d.p0.x, ty = p.y - d.p0.y;
    if (!d.moved) {
      if (Math.hypot(tx, ty) <= 5) return;
      d.moved = true;
      clearTimeout(this.pressTimer);
      if (this.props.selected !== null) this.cb.onSelect(null);
      this.cb.onDragTile?.(this.props.tiles.get(d.id));
    }
    const { vx, vy } = this.velocity();
    d.tx = tx; d.ty = ty;
    d.tilt = Math.max(-16, Math.min(16, vx / 90));
    d.pitch = Math.max(-14, Math.min(14, -vy / 110));
    d.vy = vy;
    const q = { x: d.start.x + tx, y: d.start.y + ty - this.m.lift };
    const nh = this.m.onRack(q) ? this.m.nearestSlot(q) : null;
    if (nh !== this.hover) { this.hover = nh; haptic(4); }
    const vis = { x: p.gx, y: p.gy - this.m.lift };
    const tile = this.props.tiles.get(d.id);
    let z = null, best = Infinity;   // sık satırlarda en yakın per
    for (const [k, r] of Object.entries(this.props.dropZones ?? {})) {
      if (inRect(vis, r, 10, 12) && this.props.zoneAccepts?.(tile, Number(k))) {
        const d2 = Math.hypot(Math.max(r.x - vis.x, 0, vis.x - r.x - r.w), Math.max(r.y - vis.y, 0, vis.y - r.y - r.h));
        if (d2 < best) { best = d2; z = Number(k); }
      }
    }
    if (z !== this.zone) { this.zone = z; this.cb.onZoneHover?.(z); }
    const dt = this.props.dropTarget;
    const od = z === null && !!dt && inRect({ x: p.gx, y: p.gy }, dt, this.m.tileW * 0.6, this.m.tileH * 0.4);
    if (od !== this.overDrop) { this.overDrop = od; this.cb.onDropHover?.(od); }
    this.render();
  }

  up() {
    clearTimeout(this.pressTimer);
    const d = this.drag;
    if (!d) return;
    const id = d.id, tile = this.props.tiles.get(id);
    if (d.flippedNow) { this.drag = null; this.render(); return; }
    if (!d.moved) {
      this.drag = null;
      this.cb.onSelect(this.props.selected === id ? null : id);
      haptic(5);
      return;
    }
    const q = { x: d.start.x + d.tx, y: d.start.y + d.ty - this.m.lift };
    const { vy } = this.velocity();
    const flick = vy < -1100 && d.ty < -this.m.tileH * 0.6;
    const toZone = this.zone;
    const out = toZone !== null || this.overDrop || flick;
    const hover = this.hover;
    this.drag = null; this.hover = null;
    if (this.overDrop) { this.overDrop = false; this.cb.onDropHover?.(false); }
    if (this.zone !== null) { this.zone = null; this.cb.onZoneHover?.(null); }
    this.cb.onDragTile?.(null);
    if (toZone !== null) this.cb.onDropZone(tile, toZone);
    else if (out) this.cb.onDropOut(tile);
    else if (this.m.onRack(q)) { this.props.layout.move(id, hover ?? this.m.nearestSlot(q)); this.cb.onLayout?.(); }
    if (!out) { Sound.tile(); haptic(8); }
    this.render();
  }
}
