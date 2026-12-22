// İki masanın ortak iskeleti: zemin, alt sıra (oyuncu · ıstaka · düğmeler), ortadan/soldan sürükleyerek çekme
// (TablePull.swift), bildirim, onay, ses düğmeleri, botların zamanlaması.
import { Fullscreen } from './fullscreen.js';
import { CONTENT, STAGE, rackWidth, img, toStage, Sound, haptic, SEATS, seatHue } from './base.js';
import { encodeMove, decodeMove } from '../engine/moves.js';
import { RackView, RackLayout } from './rack.js';
import { toast, confirmCard } from './components.js';

export class TableBase {
  constructor(host, onExit) {
    this.onExitCb = onExit;
    this.w = CONTENT.w; this.h = CONTENT.h; this.ext = STAGE.side * 0.5;
    this.rw = rackWidth(this.w, this.h, this.ext);
    this.root = document.createElement('div');
    this.root.className = `table ${this.kind}`;
    this.root.innerHTML = `<div class="tbg"></div><div class="content" style="left:${CONTENT.x}px;width:${this.w}px;height:${this.h}px">
      <div class="layer"></div>
      <div class="pillslot"></div><div class="bottom"><div class="brow" style="width:${this.w + this.ext * 2}px">
        <div class="p0slot"></div><div class="rackslot"></div><div class="actslot" style="width:104px"></div></div></div>
      <div class="toastslot"></div><div class="overslot"></div></div><div class="pull"></div>`;
    host.appendChild(this.root);
    this.layer = this.root.querySelector('.layer');
    this.pillEl = this.root.querySelector('.pillslot');
    this.p0El = this.root.querySelector('.p0slot');
    this.actEl = this.root.querySelector('.actslot');
    this.toastEl = this.root.querySelector('.toastslot');
    this.overEl = this.root.querySelector('.overslot');
    this.pullEl = this.root.querySelector('.pull');

    this.layout = new RackLayout();
    this.selected = null; this.fresh = null; this.flipped = new Set();
    this.ask = null; this.toastMsg = null; this.pendingSlot = null;
    this.turnStart = Date.now(); this.lastHand = new Set();
    this.dropHover = false; this.pull = null;

    this.rack = new RackView(this.rw, this.rackProps(), {
      onSelect: (id) => { this.selected = id; this.render(); },
      onLayout: () => this.render(),
      onDropOut: (t) => this.discard(t),
      onDropHover: (v) => { this.dropHover = v; this.renderLayer(); },
      onDropZone: (t, id) => this.dropZone?.(t, id),
      onZoneHover: (id) => this.zoneHover?.(id),
      onDragTile: (t) => this.dragTile?.(t),
      onFlip: () => {},
    });
    this.root.querySelector('.rackslot').appendChild(this.rack.el);
    this.rack.el.style.zIndex = 5;

    this.root.addEventListener('click', (e) => {
      if (this.suppressClick) { this.suppressClick = false; return; }
      const a = e.target.closest('[data-act]');
      if (!a || a.disabled) return;
      Sound.unlock();
      this.act(a.dataset.act, a);
    });
    this.root.addEventListener('pointerdown', (e) => {
      const src = e.target.closest('[data-pull]');
      if (src) this.pullDown(e, src.dataset.pull);
    });
    this.soundListener = () => this.render();
    Sound.listeners.add(this.soundListener);
    Sound.startMusic();
  }

  get kind() { return ''; }

  rackProps() {
    return {
      tiles: new Map(this.hand.map((t) => [t.id, t])), layout: this.layout, selected: this.selected, fresh: this.fresh,
      highlight: this.highlightTiles?.() ?? new Set(), flipped: this.flipped, dropTarget: this.dropRect(),
      incoming: this.pull ? this.incomingSlot(this.pull.loc) : null, dropZones: this.zones?.() ?? {},
      zoneAccepts: (t, id) => this.zoneAccepts?.(t, id) ?? false, groupLabel: (ts) => this.groupLabel(ts),
    };
  }

  /** Benim atma yuvamın sahne dikdörtgeni. */
  dropRect() {
    const el = this.layer.querySelector('[data-drop]');
    if (!el) return null;
    const r = el.getBoundingClientRect(); const a = toStage(r.left, r.top), b = toStage(r.right, r.bottom);
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  }

  render() {
    this.renderLayer();
    this.pillEl.innerHTML = this.statusPill();
    this.p0El.innerHTML = this.player(0, true);
    this.actEl.innerHTML = this.actions();
    this.toastEl.innerHTML = this.toastMsg ? `<div class="toastpos" style="top:${this.h * this.toastY}px">${toast(this.toastMsg.text, this.toastMsg.warning)}</div>` : '';
    let over = this.resultHTML();
    if (this.ask) over += confirmCard(this.ask);
    if (this.overEl.innerHTML !== over) this.overEl.innerHTML = over;
    this.rack.set(this.rackProps());
    this.renderPull();
  }

  say(text, warning = false) {
    this.toastMsg = { text, warning };
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toastMsg = null; this.render(); }, 2300);
    this.render();
  }

  syncHand() {
    this.layout.sync(this.hand);
    const now = new Set(this.hand.map((t) => t.id));
    const added = [...now].filter((id) => !this.lastHand.has(id));
    if (this.pendingSlot !== null && added.length === 1) this.layout.move(added[0], this.pendingSlot);
    this.pendingSlot = null;
    for (const id of [...this.flipped]) if (!now.has(id)) this.flipped.delete(id);
    if (added.length === 1 && this.game.current === 0) this.fresh = added[0];
    if (this.fresh !== null && (!now.has(this.fresh) || this.game.current !== 0)) this.fresh = null;
    this.lastHand = now;
    if (this.selected !== null && !now.has(this.selected)) this.selected = null;
  }

  get selectedTile() { const id = this.selected ?? this.fresh; return this.hand.find((t) => t.id === id) ?? null; }

  commonAct(name) {
    switch (name) {
      case 'back': this.exit(); return true;
      case 'fullscreen': Fullscreen.toggle(); return true;
      case 'music': Sound.toggleMusic(); return true;
      case 'effects': Sound.toggleEffects(); return true;
      case 'sortSeries': this.autoArrange(false); this.render(); return true;
      case 'sortPairs': this.autoArrange(true); this.render(); return true;
      case 'askCancel': this.ask = null; this.render(); return true;
      case 'askConfirm': { const a = this.ask; this.ask = null; this.discard(a.tile, true); return true; }
      case 'gear': return true;
      default: return false;
    }
  }

  sortedLeftovers(ts) {
    const ctx = this.game.ctx;
    const key = (t) => { const f = ctx.face(t); return [f ? f.color : 9, f ? f.number : 99]; };
    return ts.slice().sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1]; });
  }

  // ---- online (OnlineSession ile eşitleme; protokol docs/PROTOKOL.md)
  initOnline(online) {
    this.online = online ?? null;
    if (!online) return;
    online.onMove = (s, json) => this.remote(s, json);
    online.onReset = () => this.reset();
  }

  /** Yerel koltuk p'nin hamlesini gönder. */
  send(p, m) { if (this.online) this.online.sent(this.online.global(p), encodeMove(m)); }

  /** Uzak hamle: uygula; geçersizse false (oturum baştan kurar). */
  remote(s, json) {
    let m; try { m = decodeMove(json); } catch { return false; }
    const p = this.online.local(s);
    const wasOpen = this.game.opened ? this.game.opened[p] !== null : false;
    if (this.game.lastEvent !== undefined) this.game.lastEvent = null;
    if (!this.applyMove(this.game, m, p)) return false;
    if (m.t !== 'next') Sound.tile(p !== 0);
    if (m.t === 'next') { this.layout.slots.fill(null); this.autoArrange(false); this.lastHand = new Set(this.hand.map((t) => t.id)); }
    this.announce?.(p, wasOpen);
    if (m.t === 'discard') this.turnStart = Date.now();
    if (this.isOver()) this.online.finish();
    this.syncHand(); this.render(); this.scheduleBots();
    return true;
  }

  reset() {
    this.game = this.newGame();
    this.layout.slots.fill(null); this.autoArrange(false);
    this.lastHand = new Set(this.hand.map((t) => t.id));
    this.syncHand(); this.render();
  }

  /** Masadaki koltuk bilgisi: çevrimdışı sabit botlar, online gerçek adlar. */
  seat(p) {
    if (!this.online) return SEATS[p];
    const i = this.online.seats[this.online.global(p)];
    if (p === 0) return { ...SEATS[0], level: i.level };
    return { name: i.name, initials: (i.name || '?').slice(0, 1).toLocaleUpperCase('tr'), hue: seatHue(i.name), level: i.level, bot: i.bot, away: !i.online };
  }

  botShouldPlay(p) {
    const o = this.online;
    if (!o) return p !== 0;
    if (!o.isHost) return false;
    const i = o.seats[o.global(p)];
    if (i.bot || !i.online) return true;
    return Date.now() - o.lastMoveAt > this.timeoutSec * 1000;   // süre doldu: ev sahibi otomatik oynar
  }

  exit() {
    this.online?.leave();
    this.stopped = true;
    clearTimeout(this.botTimer); clearTimeout(this.toastTimer);
    Sound.listeners.delete(this.soundListener);
    Sound.stopMusic();
    this.root.remove();
    this.onExitCb();
  }

  // ---- botlar (çevrimdışı: hep; online: yalnız ev sahibi, bot koltukları ve süresi dolanlar)
  scheduleBots() {
    clearTimeout(this.botTimer);
    if (this.stopped) return;
    const g = this.game;
    if (this.online && g.phase === 'handOver') {
      // el sonu: ev sahibi 10 sn sonra sonraki eli başlatır
      if (this.online.isHost) this.botTimer = setTimeout(() => { if (this.game.phase === 'handOver') this.perform({ t: 'next' }, true); }, 10000);
      return;
    }
    if (!this.botPhase(g.phase)) return;
    const p = g.current;
    // deneme: `?oto=4` ile destede 4 taş kalana dek senin koltuğunu da bot hızlı oynar (yalnız çevrimdışı)
    const oto = this.online ? 0 : Number(new URLSearchParams(location.search).get('oto'));
    const self = p === 0 && oto > 0 && g.deckCount > oto;
    if (!self && !this.botShouldPlay(p)) {
      if (this.online?.isHost) this.botTimer = setTimeout(() => this.scheduleBots(), 1000);
      return;
    }
    this.botTimer = setTimeout(() => {
      if (this.stopped || this.game !== g || g.current !== p) return;
      this.botPlay(g, p);
      this.turnStart = Date.now();
      if (this.isOver()) this.online?.finish();
      this.syncHand();
      this.render();
      this.scheduleBots();
    }, self || (oto > 0 && g.deckCount > oto) ? 120 : this.botDelay);
  }

  // ---- ortadan / soldan sürükleyerek çekme
  incomingSlot(loc) {
    const r = this.rack.el.getBoundingClientRect();
    const o = toStage(r.left, r.top);
    const m = this.rack.m;
    const q = { x: loc.x - o.x, y: loc.y - o.y - m.lift };
    return m.onRack(q) ? m.nearestSlot(q) : null;
  }

  pullDown(e, kind) {
    if (!this.pullEnabled(kind)) return;
    e.preventDefault();
    Sound.unlock();
    const start = toStage(e.clientX, e.clientY);
    let last = { ...start, t: performance.now() };
    const move = (ev) => {
      const p = toStage(ev.clientX, ev.clientY);
      if (!this.pull) {
        if (Math.hypot(p.x - start.x, p.y - start.y) < 6) return;
        const image = this.pullImage(kind);
        if (!image) return;
        this.pull = { image, kind, start, loc: p, tilt: 0, returning: false };
        Sound.tile(true); haptic(6);
      }
      const now = performance.now();
      const vx = (p.x - last.x) / Math.max(1, now - last.t) * 1000;
      last = { ...p, t: now };
      this.pull.loc = p;
      this.pull.tilt = Math.max(-14, Math.min(14, vx / 90));
      this.rack.set({ incoming: this.incomingSlot(p) });
      this.renderPull();
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      const p = this.pull;
      if (!p) return;
      this.suppressClick = true;
      setTimeout(() => { this.suppressClick = false; }, 0);
      const s = this.incomingSlot(p.loc);
      if (s !== null) {
        this.pull = null;
        this.pendingSlot = s;
        if (kind === 'deck') this.drawDeck(); else this.takeDiscard();
        this.pendingSlot = null;
        this.render();
      } else {
        // iptal: geldiği yere süzül, orada kaybol
        p.loc = p.start; p.tilt = 0; p.returning = true;
        this.rack.set({ incoming: null });
        this.renderPull();
        setTimeout(() => { if (this.pull?.returning) { this.pull = null; this.renderPull(); } }, 340);
      }
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  renderPull() {
    const p = this.pull, el = this.pullEl;
    if (!p) { el.classList.remove('on'); el.innerHTML = ''; return; }
    const { tileW, tileH } = this.rack.m;
    if (!el.firstChild) el.innerHTML = `<img src="${img(p.image)}" draggable="false" alt="">`;
    Object.assign(el.style, { width: `${tileW}px`, height: `${tileH}px` });
    el.classList.add('on');
    el.classList.toggle('returning', p.returning);
    el.style.transform = `translate(${p.loc.x - tileW / 2}px,${p.loc.y - tileH * 0.18 - tileH / 2}px) rotate(${p.tilt}deg) scale(${p.returning ? 0.9 : 1.16})`;
  }
}
