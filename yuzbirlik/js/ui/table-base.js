// İki masanın ortak iskeleti: zemin, alt sıra (oyuncu · ıstaka · düğmeler), ortadan/soldan sürükleyerek çekme
// (TablePull.swift), bildirim, onay, ses düğmeleri, botların zamanlaması.
import { Fullscreen } from './fullscreen.js';
import { CONTENT, STAGE, rackWidth, rackWidth101, ACTS101, img, toStage, Sound, haptic, SEATS, seatHue, FELTS, felt } from './base.js';
import { encodeMove, decodeMove } from '../engine/moves.js';
import { RackView, RackLayout } from './rack.js';
import { toast, confirmCard, gameButton, panel, SAYS, emojiImg, RULES_TEXT } from './components.js';
import { flatImageName } from '../engine/core.js';
import { icon } from './base.js';
import { autoDiscard } from './auto-discard.js';
import { edgeLight } from './edge-light.js';
import { Wallet } from '../net/wallet.js';
import { frameOf, rankOf, rpDelta } from '../net/progress.js';
import { Social } from '../net/social.js';
import { personPanel } from './hub.js';

export const chipText = (n) => n.toLocaleString('tr-TR');

export class TableBase {
  /** opts: { stake, len } — botlarla masada giriş çipi ve uzunluk; online'da oturumdan gelir. */
  constructor(host, onExit, online = null, opts = {}) {
    this.opts = online ? { stake: online.stake, len: online.len } : { stake: 0, ...opts };
    this.tableKey = online ? online.tableId : `bot-${Date.now()}-${Math.random()}`;
    this.says = {}; this.panelName = null; this.showHistory = false; this.muted = localStorage.getItem('mesajKapali') === '1';
    if (this.opts.stake > 0) Wallet.once(`giris-${this.tableKey}`, { t: 'g', n: -this.opts.stake });
    this.openedAt = Date.now();
    this.ticker = setInterval(() => this.tick(), 1000);
    this.onExitCb = onExit;
    this.w = CONTENT.w; this.h = CONTENT.h; this.ext = STAGE.side * 0.5;
    const is101 = this.kind === 't101';
    this.rw = (is101 ? rackWidth101 : rackWidth)(this.w, this.h, this.ext);
    this.root = document.createElement('div');
    this.root.className = `table ${this.kind}`;
    this.root.innerHTML = `<div class="tbg"></div><div class="content" style="left:${CONTENT.x}px;width:${this.w}px;height:${this.h}px">
      <div class="layer"></div>
      <div class="pillslot"></div><div class="bottom"><div class="brow" style="width:${this.w + this.ext * 2}px">
        <div class="p0slot"></div><div class="rackslot"></div><div class="actslot" style="width:${is101 ? ACTS101 : 104}px"></div></div></div>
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
      onFlip: () => {},
    });
    this.root.querySelector('.rackslot').appendChild(this.rack.el);
    this.rack.el.style.zIndex = 5;
    // sıra sendeyken ıstakanın kenarında dolaşan altın ışık
    this.turnLight = edgeLight(this.rw, this.rack.m.height);
    this.root.querySelector('.rackslot').prepend(this.turnLight.el);

    this.root.addEventListener('click', (e) => {
      if (this.suppressClick) { this.suppressClick = false; return; }
      const a = e.target.closest('[data-act]');
      if (!a) { const q = e.target.closest('.pcard[data-seat]'); if (q) this.openPerson(Number(q.dataset.seat)); return; }
      if (a.disabled) return;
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
      tiles: new Map(this.hand.map((t) => [t.id, t])), layout: this.layout, selected: this.selected,
      flipped: this.flipped, dropTarget: this.dropRect(),
      incoming: this.pull ? this.incomingSlot(this.pull.loc) : null, dropZones: this.zones?.() ?? {},
      zoneAccepts: (t, id) => this.zoneAccepts?.(t, id) ?? false,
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
    this.turnLight.set(this.myTurn && !this.isOver());
    this.pillEl.innerHTML = this.statusPill(this.timeWarn());
    this.p0El.innerHTML = this.player(0, true);
    this.actEl.innerHTML = this.actions();
    this.toastEl.innerHTML = this.toastMsg ? `<div class="toastpos" style="top:${this.h * this.toastY}px">${toast(this.toastMsg.text, this.toastMsg.warning, this.toastMsg.lead)}</div>` : '';
    let over = this.resultHTML();
    if (this.ask) over += confirmCard(this.ask);
    over += this.panelHTML();
    if (this.overEl.innerHTML !== over) this.overEl.innerHTML = over;
    this.rack.set(this.rackProps());
    this.renderPull();
  }

  say(text, warning = false, lead = null) {
    this.toastMsg = { text, warning, lead };
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toastMsg = null; this.render(); }, 2300);
    this.render();
  }

  syncHand() {
    this.noteHand();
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

  get selectedTile() { return this.hand.find((t) => t.id === this.selected) ?? null; }

  /** "Taş At"ın atacağı taş: seçtiğin; seçmediysen boştaki en işlevsiz taş (auto-discard.js). */
  get discardTile() {
    if (this.selected !== null) return this.hand.find((t) => t.id === this.selected) ?? null;
    if (!this.myTurn || !['play', 'discard'].includes(this.game.phase)) return null;
    const byId = new Map(this.hand.map((t) => [t.id, t]));
    const groups = this.layout.groups().map((g) => g.ids.map((i) => byId.get(i)).filter(Boolean));
    const key = JSON.stringify([groups.map((g) => g.map((t) => t.id)), [...this.flipped], this.fresh, this.game.deckCount, this.game.opened?.[0], this.game.table?.map((m) => m.tiles.length)]);
    if (this.autoKey !== key) {
      this.autoKey = key;
      this.autoTile = autoDiscard({ hand: this.hand, fresh: this.fresh, solver: this.game.solver, discards: this.game.discards, indicator: this.game.indicatorTile, groups, flipped: this.flipped, ...this.autoRules() });
    }
    return this.autoTile;
  }
  autoRules() { return {}; }

  // ---- süre (online): son 10 saniyede uyarı; dolunca ev sahibi senin yerine oynar
  get turnLimit() { return this.online ? this.timeoutSec : 0; }
  timeWarn() {
    if (!this.online || !this.game || !this.myTurn) return null;
    const left = Math.ceil(this.turnLimit - (Date.now() - this.turnStart) / 1000);
    return left <= 10 ? `Süren bitiyor · ${Math.max(0, left)}` : null;
  }
  tick() {
    const w = this.timeWarn();
    if (w) { this.pillEl.innerHTML = this.statusPill(w); haptic(15); }
  }

  // ---- hazır mesajlar
  showSay(p, i) {
    if (p !== 0 && this.muted) return;
    const text = SAYS[i]; if (!text) return;
    this.says[p] = text; this.render();
    setTimeout(() => { if (this.says[p] === text) { delete this.says[p]; if (!this.stopped) this.render(); } }, 3500);
  }

  needsLeaveAsk() { return !this.isOver() && (this.opts.stake > 0 || !!this.online); }

  get mk() { return this.modeName === 'classic' ? 'ok' : 'yb'; }
  /** Masada benden başka gerçek oyuncu var mı (rütbe puanı büyür). */
  get real() { return !!this.online && this.online.seats.filter((x) => x.uid && !x.bot).length > 1; }
  get short() { return this.opts.len <= (this.modeName === 'classic' ? 10 : 1); }
  /** Maç sıram: 0 birinci … 3 sonuncu. */
  myPlace() {
    const g = this.game, v = g.totals ? g.totals : g.scores.map((x) => -x), r = g.rotation ?? 0;
    return [0, 1, 2, 3].sort((a, b) => v[a] - v[b] || ((a + r) % 4) - ((b + r) % 4)).indexOf(0);
  }

  /** Biten el istatistiğe bir kez yazılır. */
  noteHand() {
    const g = this.game, r = g?.result;
    if (!r || !['handOver', 'gameOver', 'matchOver'].includes(g.phase)) return;
    const w = r.winner === 0, o = g.opened?.[0] ?? null;
    Wallet.once(`el-${this.tableKey}-${g.handNumber}`, { t: 'h', m: this.mk, w: w ? 1 : 0, okb: w && r.byOkey ? 1 : 0, cb: w && (r.byPairs || o?.pairs) ? 1 : 0, el: w && r.direct ? 1 : 0, ac: o ? 1 : 0, op: o && !o.pairs ? o.n : 0 });
  }

  /** Oyun bitti: ödül, rütbe puanı ve istatistik (bir kez). Kazanan dört girişin tamamını alır. */
  settle() {
    if (!this.isOver()) return;
    this.noteHand();
    const pl = this.myPlace(), s = this.opts.stake, e = { t: 'r', m: this.mk, pl, on: this.real ? 1 : 0, sh: this.short ? 1 : 0, s };
    const before = Wallet.rp, gain = rpDelta(before, pl, this.real, this.short);
    if (Wallet.once(`son-${this.tableKey}`, ...(pl === 0 && s ? [{ t: 'g', n: s * 4 }] : []), e)) this.rankNote = { gain, from: rankOf(before), to: rankOf(before + gain) };
    if (this.online) Wallet.closeMatch();
  }
  chipsLine() {
    if (!this.isOver()) return null;
    const win = this.game.leader === 0, s = this.opts.stake, r = this.rankNote, out = [];
    if (s) out.push(win ? `+${chipText(s * 4)} altın` : `${chipText(s)} altın kazanana gitti`);
    if (r) out.push(r.gain ? `${r.gain > 0 ? '+' : ''}${r.gain} rütbe puanı · ${r.to.name}` : r.to.name);
    return out.join('   ·   ') || null;
  }

  panelHTML() {
    switch (this.panelName) {
      case 'chat': return panel('Mesaj gönder', `<div class="saygrid">${SAYS.map((t, i) => `<button data-act="say" data-i="${i}" class="${i >= 8 ? 'emo' : ''}">${emojiImg(t, 26)}</button>`).join('')}</div>`);
      case 'gear': return panel('Masa', `<div class="mlist">
          ${gameButton({ title: Sound.musicOn ? 'Müzik: açık' : 'Müzik: kapalı', ic: Sound.musicOn ? 'music.note' : 'music.note.slash', act: 'music' })}
          ${gameButton({ title: Sound.effectsOn ? 'Ses: açık' : 'Ses: kapalı', ic: Sound.effectsOn ? 'speaker.wave.2.fill' : 'speaker.slash.fill', act: 'effects' })}
          ${Fullscreen.supported ? gameButton({ title: Fullscreen.on ? 'Tam ekrandan çık' : 'Tam ekran', ic: Fullscreen.on ? 'arrow.down.right.and.arrow.up.left' : 'arrow.up.left.and.arrow.down.right', act: 'fullscreen' }) : ''}
          ${this.online ? gameButton({ title: this.muted ? 'Mesajlar: kapalı' : 'Mesajlar: açık', ic: 'bubble.left.fill', act: 'mute' }) : ''}
          ${gameButton({ title: 'Kurallar', ic: 'info.circle.fill', act: 'rules' })}
          ${gameButton({ title: 'Masadan çık', ic: 'chevron.left', act: 'back' })}</div>
          <div class="felts"><span>Masa rengi</span>${FELTS.map(([id, name, c]) => `<button data-act="felt" data-id="${id}" class="${felt.id === id ? 'on' : ''}" style="--c:${c}" aria-label="${name}"></button>`).join('')}</div>`);
      case 'rules': return panel('Kurallar', `<ul class="mrules">${RULES_TEXT[this.modeName].map((t) => `<li>${t}</li>`).join('')}</ul>`, 'wide');
      case 'pile': return panel(this.pileOf === 0 ? 'Attığın taşlar' : `${this.seat(this.pileOf).name}: attığı taşlar`,
        `<div class="mpile">${this.game.discards[this.pileOf].slice().reverse().map((t) => `<img src="${img(flatImageName(t))}" alt="" draggable="false">`).join('')}</div><div class="mnote">En son atılan başta</div>`, 'wide');
      case 'leave': return panel('Masadan çıkılsın mı?', `<div class="mmsg">${this.opts.stake ? `Çıkarsan ${chipText(this.opts.stake)} altınlık girişin geri verilmez. ` : ''}${this.online ? 'Sen yokken yerine bot oynar; oyun sürerken lobiden masana dönebilirsin.' : ''}</div>
          <div class="mrow">${gameButton({ title: 'Kal', ic: 'xmark', act: 'panelClose' })}${gameButton({ title: 'Çık', ic: 'arrow.right', primary: true, act: 'leaveNow' })}</div>`);
      case 'person': return this.person ? personPanel(this.person) : '';
      default: return '';
    }
  }

  /** Oyuncunun avatarına dokun: kartı aç (yalnız gerçek oyuncu). */
  async openPerson(p) {
    const uid = p === 0 ? null : this.seat(p).uid; if (!uid) return;
    this.person = await Social.user(uid, true); if (!this.person || this.stopped) return;
    this.panelName = 'person'; this.render();
  }

  commonAct(name, el) {
    const uid = el?.dataset?.uid;
    switch (name) {
      case 'request': Social.request(uid).then((t) => this.say(t)); this.panelName = null; this.render(); return true;
      case 'accept': Social.accept(uid).then(() => this.say('Artık arkadaşsınız')); this.panelName = null; this.render(); return true;
      case 'remove': Social.remove(uid); this.panelName = null; this.render(); return true;
      case 'block': Social.block(uid).then(() => this.say('Oyuncu engellendi')); this.panelName = null; this.render(); return true;
      case 'back': if (this.needsLeaveAsk()) { this.panelName = 'leave'; this.render(); } else this.exit(); return true;
      case 'leaveNow': this.exit(); return true;
      case 'panelClose': this.panelName = null; this.render(); return true;
      case 'rules': this.panelName = 'rules'; this.render(); return true;
      case 'chat': this.panelName = 'chat'; this.render(); return true;
      case 'mute': this.muted = !this.muted; localStorage.setItem('mesajKapali', this.muted ? '1' : '0'); this.render(); return true;
      case 'say': { const i = Number(el.dataset.i); this.panelName = null; this.showSay(0, i); this.online?.say(i); return true; }
      case 'pile': this.pileOf = Number(el.dataset.p); this.panelName = 'pile'; this.render(); return true;
      case 'histToggle': this.showHistory = !this.showHistory; this.render(); return true;
      case 'fullscreen': Fullscreen.toggle(); return true;
      case 'felt': felt.set(el.dataset.id); this.render(); return true;
      case 'music': Sound.toggleMusic(); return true;
      case 'effects': Sound.toggleEffects(); return true;
      case 'sortSeries': this.autoArrange(false); this.render(); return true;
      case 'sortPairs': this.autoArrange(true); this.render(); return true;
      case 'askCancel': this.ask = null; this.render(); return true;
      case 'askConfirm': { const a = this.ask; this.ask = null; this.discard(a.tile, true); return true; }
      case 'gear': this.panelName = 'gear'; this.render(); return true;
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
    online.onHost = () => { if (this.game) this.scheduleBots(); };
    Wallet.openMatch({ key: online.tableId, m: this.mk, on: this.real ? 1 : 0, sh: this.short ? 1 : 0, s: this.opts.stake });
    Social.here({ play: true });
    online.onSay = (s, i) => { const p = online.local(s); if (p !== 0) this.showSay(p, i); };
  }

  /** Yerel koltuk p'nin hamlesini gönder. */
  send(p, m) { if (this.online) this.online.sent(this.online.global(p), encodeMove(m)); }

  /** Uzak hamle: uygula; geçersizse false (oturum baştan kurar). */
  remote(s, json) {
    let m; try { m = decodeMove(json); } catch { return false; }
    const p = this.online.local(s);
    const wasOpen = this.game.opened ? this.game.opened[p] !== null : false;
    if (this.game.lastEvent !== undefined) this.game.lastEvent = null;
    const f = this.flyInfo(m, p);
    if (!this.applyMove(this.game, m, p)) return false;
    if (m.t !== 'next') Sound.tile(p !== 0);
    if (m.t === 'next') { this.layout.slots.fill(null); this.autoArrange(false); this.lastHand = new Set(this.hand.map((t) => t.id)); }
    this.announce?.(p, wasOpen, m);
    if (m.t === 'discard' || m.t === 'next') this.turnStart = Date.now();
    if (m.t === 'next') this.showHistory = false;
    if (this.isOver()) { this.settle(); this.online.finish(); }
    this.syncHand(); this.render(); this.scheduleBots();
    if (Date.now() - this.openedAt > 1500) this.fly(f);   // masaya dönüşte eski hamleler uçmaz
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
    if (!this.online) return p === 0 ? { ...SEATS[0], level: Wallet.level, frame: frameOf(Wallet.doc) } : SEATS[p];
    const i = this.online.seats[this.online.global(p)];
    if (p === 0) return { ...SEATS[0], level: i.level, photo: i.photo, frame: i.frame ?? 'bronz' };
    return { name: i.name, initials: (i.name || '?').slice(0, 1).toLocaleUpperCase('tr'), hue: seatHue(i.name), level: i.level, photo: i.photo, bot: i.bot, frame: i.bot ? null : (i.frame ?? 'bronz'), uid: i.uid, away: !i.online };
  }

  botShouldPlay(p) {
    const o = this.online;
    if (!o) return p !== 0;
    if (!o.isHost) return false;
    const i = o.seats[o.global(p)];
    if (i.bot || !i.online) return true;
    return Date.now() - this.turnStart > (this.timeoutSec + 1) * 1000;   // süre doldu: ev sahibi otomatik oynar
  }

  exit() {
    this.online?.leave(); if (this.online) Social.here(null);
    // altınlı bot masasını bırakmak sonunculuk sayılır (dönüş yok)
    if (!this.online && this.opts.stake > 0 && !this.isOver()) Wallet.once(`son-${this.tableKey}`, { t: 'r', m: this.mk, pl: 3, on: 0, sh: this.short ? 1 : 0, s: this.opts.stake });
    this.stopped = true;
    clearInterval(this.ticker);
    clearTimeout(this.botTimer); clearTimeout(this.toastTimer);
    Sound.listeners.delete(this.soundListener);
    Sound.stopMusic();
    this.root.remove();
    this.onExitCb();
  }

  // ---- taş hareketi: rakibin çektiği, aldığı, attığı ve indirdiği taş masada uçar
  /** Hamleden önce: uçacak taşlar. */
  flyInfo(m, p) {
    const g = this.game, find = (id) => g.hands[p].find((t) => t.id === id);
    switch (m.t) {
      case 'draw': return { kind: 'draw', p, name: 'duz_arka' };
      case 'take': { const t = g.topDiscard((p + 3) % 4); return t ? { kind: 'take', p, name: flatImageName(t) } : null; }
      case 'discard': case 'finish': { const t = find(m.id); return t ? { kind: 'discard', p, name: flatImageName(t) } : null; }
      case 'open': case 'openPairs': return { kind: 'meld', p, before: new Set(g.table.map((x) => x.id)) };
      case 'lay': return { kind: 'meld', p, before: new Set(g.table.map((x) => x.id)) };
      case 'add': { const t = find(m.id); return t ? { kind: 'add', p, name: flatImageName(t), meld: m.meld } : null; }
      default: return null;
    }
  }
  /** Uçan taş yuvaya inene dek yuvada bir önceki taş görünür. */
  shownTop(p) { const d = this.game.discards[p], n = d.length - (this.landing?.has(p) ? 1 : 0); return n > 0 ? d[n - 1] : null; }
  shownCount(p) { return this.game.discards[p].length - (this.landing?.has(p) ? 1 : 0); }

  spot(sel) {
    const el = this.root.querySelector(sel); if (!el) return null;
    const r = el.getBoundingClientRect(), a = toStage(r.left, r.top), b = toStage(r.right, r.bottom);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: Math.abs(b.x - a.x) };
  }
  ghost(name, from, to, { w0 = 34, w1 = 34, ms = 430, delay = 0, fadeOut = false } = {}) {
    if (!from || !to) return Promise.resolve();
    const el = document.createElement('img');
    el.src = img(name); el.className = 'ghost'; el.draggable = false; el.style.width = `${w1}px`;
    this.root.appendChild(el);
    const k = w0 / w1, mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - 16 };
    const at = (q, s) => `translate(${q.x}px,${q.y}px) translate(-50%,-50%) scale(${s})`;
    const a = el.animate([
      { transform: at(from, k), opacity: fadeOut ? 1 : 0.3 },
      { transform: at(mid, (k + 1) / 2 * 1.12), opacity: 1, offset: 0.5 },
      { transform: at(to, 1), opacity: fadeOut ? 0.15 : 1 }], { duration: ms, delay, easing: 'cubic-bezier(.35,.05,.3,1)', fill: 'both' });
    return a.finished.catch(() => {}).then(() => el.remove());
  }
  /** Hamleden sonra: uçur. Beklenebilir. */
  async fly(f) {
    if (!f || f.p === 0 || this.stopped || document.hidden) return;
    const me = this.spot(`[data-seat="${f.p}"] .avatar`);
    if (f.kind === 'draw') await this.ghost(f.name, this.spot('[data-act="deck"]'), me, { w0: 32, w1: 22, fadeOut: true });
    else if (f.kind === 'take') await this.ghost(f.name, this.spot(`[data-disc="${(f.p + 3) % 4}"]`), me, { w0: 34, w1: 24, fadeOut: true });
    else if (f.kind === 'discard') {
      this.landing = this.landing ?? new Set(); this.landing.add(f.p); this.renderLayer();
      await this.ghost(f.name, me, this.spot(`[data-disc="${f.p}"]`), { w0: 22, w1: 34 });
      this.landing.delete(f.p); if (!this.stopped) this.render();
    } else if (f.kind === 'add') {
      const to = this.spot(`[data-meld="${f.meld}"]`);
      await this.ghost(f.name, me, to, { w0: 24, w1: 20 });
    } else if (f.kind === 'meld') {
      const fresh = this.game.table.filter((x) => !f.before.has(x.id));
      await Promise.all(fresh.map((m, i) => {
        const el = this.root.querySelector(`[data-meld="${m.id}"]`), to = this.spot(`[data-meld="${m.id}"]`);
        el?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], { duration: 430 + i * 140, fill: 'backwards' });
        return this.ghost(flatImageName(m.tiles[m.tiles.length >> 1]), me, to, { w0: 24, w1: 20, delay: i * 140 });
      }));
    }
  }

  /** Bot hamleleri arasındaki düşünme süresi (ms). Gerçek oyuncu gibi: önce çeker, bakar, sonra atar. */
  pace(m) {
    const r = (a, b) => a + Math.random() * (b - a);
    switch (m.t) {
      case 'draw': case 'take': return r(700, 1300);
      case 'open': case 'openPairs': return r(1000, 1700);
      case 'lay': case 'add': return r(550, 850);
      case 'discard': return r(900, 1700);
      case 'finish': return 1100;
      default: return 600;
    }
  }
  async pacedBot(g, p) {
    this.pacing = true;
    const gone = () => this.stopped || this.game !== g || g.current !== p;
    try {
      for (const m of this.planBot(g, p)) {
        await new Promise((x) => setTimeout(x, this.pace(m)));
        if (gone()) return;
        const wasOpen = g.opened ? g.opened[p] !== null : false, f = this.flyInfo(m, p);
        if (g.lastEvent !== undefined) g.lastEvent = null;
        if (!this.applyMove(g, m, p)) return;
        this.send(p, m); Sound.tile(p !== 0);
        this.announce?.(p, wasOpen, m);
        if (m.t === 'discard' || m.t === 'finish') this.turnStart = Date.now();
        if (this.isOver()) { this.settle(); this.online?.finish(); }
        this.syncHand();
        if (f?.kind === 'discard' && p !== 0) (this.landing = this.landing ?? new Set()).add(p);
        this.render();
        await this.fly(f);
      }
    } finally {
      this.pacing = false; this.landing?.clear();
      if (!this.stopped) { this.render(); this.scheduleBots(); }
    }
  }

  // ---- botlar (çevrimdışı: hep; online: yalnız ev sahibi, bot koltukları ve süresi dolanlar)
  scheduleBots() {
    clearTimeout(this.botTimer);
    if (this.stopped || this.pacing) return;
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
      if (this.stopped || this.pacing || this.game !== g || g.current !== p) return;
      if (!self && !(oto > 0 && g.deckCount > oto)) { this.pacedBot(g, p); return; }
      this.botPlay(g, p);
      this.turnStart = Date.now();
      if (this.isOver()) { this.settle(); this.online?.finish(); }
      this.syncHand();
      this.render();
      this.scheduleBots();
    }, 120);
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
