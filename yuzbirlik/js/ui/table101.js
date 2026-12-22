// Table101.swift'in web karşılığı.
import { Game101, defaultRules101, Move101Error } from '../engine/game101.js';
import { execute101, apply101 } from '../engine/moves.js';
import { play101 } from '../engine/bots.js';
import { Melds, flatImageName, imageName } from '../engine/core.js';
import { SEATS, Sound, hsb, esc, RACK, stageRect, icon } from './base.js';
import { TableBase, chipText } from './table-base.js';
import { playerCard, discardSlot, deckStack, okeyTile, tileImg, gameButton, sortControl, statusPill, roundIcon, resultSheet, genitive, flatTile } from './components.js';
import { faceTitle } from '../engine/core.js';
import { BOARD, boardHTML, openBadge, openFan } from './board101.js';

const randSeed = () => BigInt(Math.floor(Math.random() * 2 ** 32)) * 4294967296n + BigInt(Math.floor(Math.random() * 2 ** 32));

export class Table101 extends TableBase {
  get kind() { return 't101'; }
  get modeName() { return 'okey101'; }
  constructor(host, onExit, online = null, opts = {}) {
    super(host, onExit, online, { len: 7, ...opts });
    this.initOnline(online);
    this.timeoutSec = 45;
    this.game = this.newGame();
    this.botDelay = 900; this.toastY = 0.40;
    this.progress = { points: 0, pairs: 0 };
    this.meldRects = {}; this.dragging = null; this.hoverMeld = null;
    this.autoArrange(false);
    this.lastHand = new Set(this.hand.map((t) => t.id));
    this.syncHand();
    this.render();
    this.scheduleBots();
  }

  get hand() { return this.game?.hands[0] ?? []; }
  get myTurn() { const g = this.game; return g.current === 0 && (g.phase === 'draw' || g.phase === 'play'); }
  newGame() {
    const rules = defaultRules101();
    rules.hands = this.opts.len;
    const dbg = Number(new URLSearchParams(location.search).get('ybAcma'));   // deneme: açma barajı (yalnız çevrimdışı)
    if (dbg > 0 && !this.online) rules.openPoints = dbg;
    return new Game101(rules, this.online ? this.online.seed : randSeed(), this.online?.mySeat ?? 0);
  }
  applyMove(g, m, p) { return apply101(g, m, p); }
  isOver() { return this.game.phase === 'matchOver'; }
  botPhase(ph) { return ph === 'draw' || ph === 'play'; }

  syncHand() {
    super.syncHand();
    const g = this.game;
    if (g && g.opened[0] === null) this.progress = { points: g.solver.best(this.hand, 'points').points, pairs: g.solver.pairs(this.hand).pairs.length };
  }

  announce(p, wasOpen) {
    if (p === 0) return;
    const o = this.game.opened[p];
    if (!wasOpen && o) this.sayOpen(p);
    if (this.game.lastEvent) this.say(`${this.seat(p).name}: ${this.game.lastEvent}`, true);
  }

  /** Açış duyurusu: yelpaze + "ÇİFT AÇTI · 6 çift". */
  sayOpen(p) {
    const o = this.game.opened[p]; if (!o) return;
    this.say(p === 0 ? (o.pairs ? `${o.n} çiftle açtın` : `${o.n} ile açtın`) : (o.pairs ? `${this.seat(p).name} çift açtı · ${o.n} çift` : `${this.seat(p).name} seri açtı · ${o.n}`), false, openFan(o, true));
  }

  planBot(g, p) { const c = g.copy(), out = []; play101(c, p, (m) => { const ok = apply101(c, m, p); if (ok) out.push(m); return ok; }); return out; }
  botPlay(g, p) {
    const wasOpen = g.opened[p] !== null;
    g.lastEvent = null;
    play101(g, p, (m) => { const ok = apply101(g, m, p); if (ok) { Sound.tile(true); this.send(p, m); } return ok; });
    this.announce(p, wasOpen);
  }

  perform(m, quiet = false) {
    try { execute101(this.game, m, 0); } catch (e) {
      if (e instanceof Move101Error) { if (!quiet) this.say(e.text, true); this.syncHand(); this.render(); return false; }
      throw e;
    }
    this.send(0, m);
    if (this.isOver()) { this.settle(); this.online?.finish(); }
    if (m.t !== 'next') Sound.tile(false);
    if (m.t === 'next') { this.layout.slots.fill(null); this.autoArrange(false); this.lastHand = new Set(this.hand.map((t) => t.id)); }
    if (m.t === 'next') this.showHistory = false;
    if (m.t === 'discard') this.turnStart = Date.now();
    this.syncHand();
    this.render();
    this.scheduleBots();
    return true;
  }

  pullEnabled() { return this.myTurn && this.game.phase === 'draw'; }
  pullImage(kind) {
    if (kind === 'deck') return this.game.deckCount > 0 ? 'tas_arka' : null;
    const t = this.game.topDiscard(3);
    return t ? imageName(t) : null;
  }

  drawDeck() {
    if (!this.myTurn) return;
    if (this.game.phase !== 'draw') { this.say('Bu tur zaten taş çektin'); return; }
    this.perform({ t: 'draw' });
  }

  takeDiscard() {
    const g = this.game;
    if (!(this.myTurn && g.phase === 'draw')) return;
    const d = g.topDiscard(3);
    if (!d) return;
    if (g.ctx.isWild(d)) { this.say('Atılan okey alınamaz', true); return; }
    if (this.perform({ t: 'take' })) this.say(g.opened[0] === null ? 'Aldığın taşla bu tur açmalısın' : 'Aldığın taşı bu tur kullanmalısın');
  }

  get openingPoints() { const g = this.game; return g.opened[0] === null && g.phase === 'play' && this.myTurn ? g.bestOpening(0)?.points ?? null : null; }
  get openingPairs() { const g = this.game; return g.opened[0] === null && g.phase === 'play' && this.myTurn ? g.bestPairs(0)?.length ?? null : null; }
  get layableCount() {
    const g = this.game;
    if (!(this.myTurn && g.phase === 'play' && g.opened[0] !== null)) return 0;
    return g.layable(0).filter((m) => this.hand.length > m.length).length;
  }

  open() {
    const g = this.game, o = g.bestOpening(0);
    if (!o) return;
    const ids = (ts) => ts.map((t) => t.id);
    if (!this.perform({ t: 'open', melds: o.melds.map(ids) }, true)) {
      const pts = (m) => Melds.evaluate(m, g.ctx, false)?.points ?? 0;
      const sorted = o.melds.slice().sort((a, b) => pts(a) - pts(b));
      if (!(sorted.length > 1 && this.perform({ t: 'open', melds: sorted.slice(1).map(ids) }))) return;
    }
    this.sayOpen(0);
  }

  openPairs() {
    const pr = this.game.bestPairs(0);
    if (!pr) return;
    const n = Math.min(pr.length, Math.trunc((this.hand.length - 1) / 2));
    if (this.perform({ t: 'openPairs', melds: pr.slice(0, n).map((p) => p.map((t) => t.id)) })) this.sayOpen(0);
  }

  layAll() {
    for (const m of this.game.layable(0)) if (this.game.hands[0].length > m.length) this.perform({ t: 'lay', ids: m.map((t) => t.id) });
  }

  targets(t) {
    const g = this.game;
    if (!(t && this.myTurn && g.phase === 'play' && g.opened[0] !== null)) return new Set();
    return new Set(g.table.filter((m) => g.canAdd(t, m.id)).map((m) => m.id));
  }

  autoRules() {
    const g = this.game, o = g.opened[0];
    return { table: g.table.map((m) => m.tiles), workable: (t) => g.isWorkable(t), pairsMode: !!o?.pairs, pairGoal: 4, opened: !!o, toward101: !o };
  }

  discard(tile = null, confirmed = false) {
    const g = this.game;
    if (!this.myTurn) { this.render(); return; }
    if (g.phase !== 'play') { this.say('Önce desteden ya da soldan çek'); return; }
    const t = tile ?? this.discardTile;
    if (!t) return;
    if (!confirmed) {
      if (this.hand.length > 1 && (g.ctx.isWild(t) || g.isWorkable(t))) {
        const wild = g.ctx.isWild(t), pen = g.rules.penalty;
        const m = wild ? null : g.table.find((x) => g.canAdd(t, x.id));
        if (m) {
          const shown = g.extended(m, t) ?? [...m.tiles, t];
          const f = g.ctx.face(t);
          this.ask = { title: `İşlek taş: +${pen} ceza`,
            message: `${f ? faceTitle(f) : 'Bu taş'} ${genitive(this.seat(m.owner).name)} açtığı pere işlenir. İşlek taşı atan +${pen} ceza yer; ` +
              (g.opened[0] ? 'atmak yerine pere sürükleyip işleyebilirsin.' : 'elini açınca bu taşı o pere işleyebilirsin.'),
            confirm: 'Cezayla at', icon: 'exclamationmark.octagon.fill', tile: t, meld: shown, meldId: m.id };
        } else {
          this.ask = { title: `Okey atarsan +${pen} ceza`, message: 'Okeyi atmak cezalıdır. Okey elinde kalırsa da el sonunda ceza yazılır.',
            confirm: 'Cezayla at', icon: 'exclamationmark.octagon.fill', tile: t };
        }
        this.render(); return;
      }
      if (this.flipped.has(t.id)) {
        this.ask = { title: 'Ters çevirdiğin taş', message: 'Bu taşı ters çevirip ayırmıştın. Atılsın mı?', confirm: 'At',
          icon: 'rectangle.portrait.rotate', tile: t, danger: false };
        this.render(); return;
      }
    }
    this.selected = null;
    g.lastEvent = null;
    if (this.perform({ t: 'discard', id: t.id }) && g.lastEvent) this.say(g.lastEvent, true);
  }

  autoArrange(pairs) {
    const s = this.game.solver;
    if (pairs) { const p = s.pairs(this.hand); this.layout.arrange(p.pairs, this.sortedLeftovers(p.leftovers)); }
    else { const a = s.best(this.hand, 'points'); this.layout.arrange(a.melds, this.sortedLeftovers(a.leftovers)); }
  }

  get arrangedPoints() {
    const byId = new Map(this.hand.map((t) => [t.id, t]));
    return this.layout.groups().reduce((sum, g) => {
      const ts = g.ids.map((i) => byId.get(i)).filter(Boolean);
      return sum + (Melds.evaluate(ts, this.game.ctx, false)?.points ?? 0);
    }, 0);
  }

  groupLabel(ts) {
    if (ts.length >= 3) { const e = Melds.evaluate(ts, this.game.ctx, false); if (e) return `${e.points}`; }
    if (ts.length === 2 && Melds.isPair(ts, this.game.ctx)) return 'ÇİFT';
    return null;
  }

  highlightTiles() {
    const g = this.game;
    if (!(g && this.myTurn && g.phase === 'play' && g.opened[0] !== null)) return new Set();
    return new Set(this.hand.filter((t) => g.table.some((m) => g.canAdd(t, m.id))).map((t) => t.id));
  }

  // pere sürükleyerek işleme
  // -1: okeyin üstü; elde tek taş kaldıysa oraya bırakmak da eli bitirir
  get lastTile() { const g = this.game; return this.myTurn && g.phase === 'play' && g.opened[0] !== null && this.hand.length === 1 && !g.mustUseTaken; }
  zones() { return this.meldRects; }
  zoneAccepts(t, id) { return id === -1 ? this.lastTile : this.targets(t).has(id); }
  dropZone(t, id) { this.selected = null; if (id === -1) { this.discard(t, true); return; } this.perform({ t: 'add', id: t.id, meld: id }); }
  zoneHover(id) { this.hoverMeld = id; this.renderLayer(); }
  dragTile(t) { this.dragging = t; this.renderLayer(); }

  act(name, el) {
    if (this.commonAct(name, el)) return;
    switch (name) {
      case 'deck': this.drawDeck(); break;
      case 'left': this.takeDiscard(); break;
      case 'open': this.open(); break;
      case 'openPairs': this.openPairs(); break;
      case 'lay': this.layAll(); break;
      case 'giveBack': this.perform({ t: 'giveBack' }); break;
      case 'discard': this.discard(); break;
      case 'meld': {
        const t = this.selectedTile;
        // elinde seçili taş varsa pere işle, yoksa masayı büyüt
        if (!t || !this.targets(t).has(Number(el.dataset.meld))) { this.bigTable = true; this.render(); return; }
        this.perform({ t: 'add', id: t.id, meld: Number(el.dataset.meld) });
        break;
      }
      case 'bigTable': this.bigTable = true; this.render(); break;
      case 'bigClose': this.bigTable = false; this.render(); break;
      case 'resultNext':
        if (this.game.phase === 'matchOver') this.exit();
        else if (this.game.phase === 'handOver') { this.perform({ t: 'next' }); this.turnStart = Date.now(); }
        break;
    }
  }

  // ---- görünüm
  player(p, vertical) {
    const s = this.seat(p), g = this.game, o = g.opened[p];
    const badge = o && p !== 0 ? openBadge(o) : null;   // senin rozetin ıstakanın üstünde
    return playerCard({ name: s.name, detail: `Toplam ${g.totals[p]}`, initials: s.initials, hue: s.hue, level: null, photo: s.photo, bare: true, size: vertical ? (p === 0 ? 46 : 42) : 36, vertical,
      active: g.current === p && (g.phase === 'draw' || g.phase === 'play'), badgeHTML: badge, turnStart: this.turnStart, turnSeconds: this.turnLimit,
      say: this.says[p] ?? null, below: p === 2, attrs: `data-seat="${p}"` });
  }

  discardHTML(p, attrs = '') {
    const g = this.game, top = this.shownTop(p);
    const takeable = p === 3 && this.myTurn && g.phase === 'draw' && top !== null && !g.ctx.isWild(top);
    return discardSlot({ tile: top, count: this.shownCount(p), active: takeable || (p === 0 && this.dropHover), attrs: `${attrs} data-disc="${p}"`, pile: p === 0 || p === 3 ? p : null });
  }

  renderLayer() {
    const g = this.game, w = this.w, h = this.h;
    const pos = (x, y, inner) => `<div class="at" style="left:${x}px;top:${y}px">${inner}</div>`;
    const rackTop = h - this.rw * RACK.resH / RACK.resW - 2;
    const pillY = rackTop - 16;
    this.pillY = pillY;
    // oyuncular ve atılan taşlar kenara yanaşır, orta masa genişler
    // yan sütun (yukarıdan aşağı): atılan taş, oyuncu, atılan taş
    const seatX = 28, discTop = 81, discBottom = h - 163, seatY = (discTop + discBottom) / 2;
    const boardTop = h * 0.085 + 23, boardBottom = pillY - 13;
    this.layer.innerHTML = [
      pos(w * 0.5, h * 0.085, this.player(2, false)),
      pos(seatX, seatY, this.player(3, true)),
      pos(w - seatX, seatY, this.player(1, true)),
      pos(seatX, discTop, this.discardHTML(2)),
      pos(w - seatX, discTop, this.discardHTML(1)),
      pos(w - seatX, discBottom, this.discardHTML(0, 'data-drop="1"')),
      pos(seatX, discBottom, this.discardHTML(3, 'data-act="left" data-pull="left"')),
      pos(w * 0.5, (boardTop + boardBottom) / 2, this.board(w - 2 * BOARD.side, Math.max(120, boardBottom - boardTop))),
      `<div class="topbar" style="width:${w - 12}px">${roundIcon('chevron.left', 'back')}
        <div class="tinfo glass"><b class="gold">101 OKEY</b><i></i><span>El ${g.handNumber}/${g.rules.hands}</span><i></i>${this.opts.stake ? `<span class="gold">${chipText(this.opts.stake)} çip</span>` : `<span>Açma ${g.rules.openPoints} · 5 çift</span>`}</div>
        <div class="sp"></div>${this.online ? roundIcon('bubble.left.fill', 'chat') : ''}${roundIcon('gearshape.fill', 'gear')}</div>`,
    ].join('');
    // per çerçeveleri (sürükleyerek işleme hedefleri)
    const rects = {};
    for (const el of this.layer.querySelectorAll('[data-meld]')) rects[el.dataset.meld] = stageRect(el);
    const ok = this.layer.querySelector('[data-okey]'); if (ok) rects['-1'] = stageRect(ok);
    this.meldRects = rects;
    if (this.rack) this.rack.props.dropZones = rects;
  }

  board(width, height) {
    const g = this.game;
    const ghost = this.dragging ?? this.selectedTile;   // yeni çekilen taşın yeri de yanar
    const targets = this.targets(ghost);
    if (this.ask?.meldId) targets.add(this.ask.meldId);
    return boardHTML({ game: g, width, height, seat: (p) => this.seat(p), targets, ghost: ghost ?? this.ask?.tile ?? null, hot: this.hoverMeld, consoleHTML: this.consoleHTML() });
  }

  /** Gösterge · okey · deste: iki masa bölmesinin arasında dikey. */
  consoleHTML() {
    const g = this.game, canDraw = this.myTurn && g.phase === 'draw';
    return `<div class="cok"><span>GÖSTERGE</span>${tileImg(flatImageName(g.indicatorTile), 19)}</div>
      <div class="cok gold okzone ${this.lastTile ? 'fin' : ''} ${this.hoverMeld === -1 ? 'hot' : ''}" data-okey><span>${this.lastTile ? 'BİTİR' : 'OKEY'}</span>${okeyTile(g.ctx.okey, 25)}</div>
      <div class="cdeck ${canDraw ? 'lit' : ''}" data-act="deck" data-pull="deck">${deckStack({ count: g.deckCount, width: 27, active: canDraw })}<b>${g.deckCount}</b></div>`;
  }

  ownerBadge(p, size) {
    const s = this.seat(p);
    return `<i class="obadge" style="width:${size}px;height:${size}px;font-size:${size * 0.58}px;background:linear-gradient(135deg,${hsb(s.hue, 0.5, 0.95)},${hsb(s.hue, 0.75, 0.5)})">${p === 0 ? 'S' : esc(s.initials)}</i>`;
  }

  meldHTML(m, target, hot, tw) {
    const hue = this.seat(m.owner).hue;
    const b = Math.max(10, Math.min(15, tw * 0.5));
    return `<div class="meld ${target ? 'target' : ''} ${hot ? 'hot' : ''}" data-act="meld" data-meld="${m.id}"
      style="border-radius:${Math.max(4, tw * 0.2)}px;--own:${hsb(hue, 0.55, 0.85)}">${this.ownerBadge(m.owner, b)}
      ${m.tiles.map((t) => flatTile(flatImageName(t), tw, this.game.ctx.isWild(t), `margin-right:${-tw * 0.06}px`)).join('')}</div>`;
  }

  openLabel(p) { const o = this.game.opened[p]; return o ? (o.pairs ? `${o.n} ÇİFT` : `${o.n} AÇTI`) : 'AÇMADI'; }

  bigTableHTML() {
    const g = this.game, w = this.w, h = this.h;
    const panelW = w * 0.92, panelH = h * 0.86, nameW = 110;
    const rowH = (panelH - 50 - 3 * 6) / 4;
    const targets = this.targets(this.selected !== null ? this.selectedTile : null);
    const rows = [2, 3, 1, 0].map((p) => {
      const melds = g.table.filter((m) => m.owner === p);
      const areaW = panelW - 28 - 16 - nameW - 10 - 8;
      const tw = fitTileWidth(melds.map((m) => m.tiles.length), areaW, rowH - 8, 40);
      const s = this.seat(p);
      return `<div class="brow2 ${g.current === p ? 'cur' : ''}" style="height:${rowH}px">
        <div class="bname" style="width:${nameW}px"><div>${this.ownerBadge(p, 20)}<b>${p === 0 ? 'Sen' : esc(s.name)}</b></div>
        <span class="schip ${g.opened[p] ? 'on' : ''}">${this.openLabel(p)}</span></div>
        ${melds.length ? `<div class="mflow" style="width:${areaW}px;column-gap:${Math.max(6, tw * 0.3)}px;row-gap:5px">${melds.map((m) => this.meldHTML(m, targets.has(m.id), false, tw)).join('')}</div>`
          : '<span class="bdash">—</span>'}</div>`;
    }).join('');
    return `<div class="overlay bigt"><div class="dim" data-act="bigClose"></div>
      <div class="bigpanel glass strong" style="width:${panelW}px;height:${panelH}px">
      <div class="bigtop"><b class="gold">MASA</b><span>Okey: ${faceTitle(g.ctx.okey)}</span><span class="sp"></span>${roundIcon('xmark', 'bigClose')}</div>
      ${rows}</div></div>`;
  }

  openMeter() {
    const pts = this.progress.points, prs = this.progress.pairs;
    const need = this.game.rules.openPoints, needP = this.game.rules.openPairs;
    const meter = (title, value, frac, done) => `<div class="meter"><div class="mrow"><span class="bl-t">${title}</span><b class="${done ? 'gold' : ''}">${value}</b></div>
      <div class="mbar"><i class="${done ? 'done' : ''}" style="width:${50 * Math.min(1, Math.max(0.04, frac))}px"></i></div></div>`;
    return `<div class="ometer">${meter('SERİ', `${pts}/${need}`, pts / need, pts >= need)}${meter('ÇİFT', `${prs}/${needP}`, prs / needP, prs >= needP)}</div>`;
  }

  statusPill(warn = null) {
    const g = this.game;
    let text;
    if (warn) text = warn;
    else if (!this.myTurn) text = `${this.seat(g.current).name} oynuyor…`;
    else if (g.phase === 'draw') text = 'Sıra sende · desteden ya da soldan çek';
    else if (g.mustUseTaken) text = g.opened[0] === null ? 'Aldığın taşla aç ya da geri koy' : 'Aldığın taşı kullan ya da geri koy';
    else if (g.opened[0] === null) { const p = this.openingPoints; text = p ? `${p} ile açabilirsin!` : 'Bir taş seç ve at'; }
    else if (this.lastTile) text = "Son taş! · Bitir'e bas ya da okeyin üstüne bırak";
    else if (this.highlightTiles().size) text = 'Altın noktalı taşları masaya işleyebilirsin';
    else text = 'Bir taş seç ve at';
    return `<div class="pill101 ${warn ? 'warn' : ''}" style="top:${this.pillY ?? 0}px">${this.rackChip()}${statusPill(text, this.myTurn)}</div>`;
  }

  /** Istakanın üstü: açmadan önce seri/çift ilerlemesi, açtıktan sonra nasıl açtığın. */
  rackChip() {
    const o = this.game.opened[0];
    if (!o) return `<div class="rchip">${this.openMeter()}</div>`;
    return `<div class="rchip me ${o.pairs ? 'pair' : ''}">${openFan(o)}<b>${o.pairs ? 'ÇİFT AÇTIN' : 'SERİ AÇTIN'}</b><u>${o.n}</u></div>`;
  }

  /** Anlık sayı: açmadan önce dizili perlerin toplamı, açtıktan sonra elde kalan ceza (iOS scoreCard). */
  scoreCard() {
    const g = this.game, opened = g.opened[0] !== null, need = g.rules.openPoints;
    const arr = this.arrangedPoints;
    const value = opened ? g.pendingPenalty(0) : arr;
    const good = !opened && arr >= need;
    const sub = opened ? (g.opened[0].pairs ? 'ceza · çift ×2' : 'kalan taş cezası')
      : (good ? 'açabilirsin' : (this.progress.points > arr ? `dizersen ${this.progress.points}` : `101'e ${Math.max(0, need - arr)}`));
    return `<div class="scard ${good ? 'good' : ''} ${opened ? 'opened' : ''}"><span>${opened ? 'ELDE' : 'SAYIN'}</span><b>${value}</b><i>${sub}</i></div>`;
  }

  actions() {
    const g = this.game;
    // sol sütun: sayı, diz; sağ sütun: açma ve atma (yukarıdaki atma yuvasına değmez)
    let left = this.scoreCard(), s = '';
    const op = this.openingPoints, opr = this.openingPairs, lc = this.layableCount;
    if (g.opened[0] === null) {
      if (op) s += gameButton({ title: 'Aç', ic: 'rectangle.stack.badge.plus', primary: true, badge: `${op}`, act: 'open' });
      if (opr) s += gameButton({ title: 'Çift Aç', ic: 'square.on.square', primary: !op, badge: `${opr}`, act: 'openPairs' });
    } else if (lc > 0) {
      s += gameButton({ title: g.opened[0].pairs ? 'Çift İndir' : 'Per İndir', ic: 'rectangle.stack.badge.plus', primary: true, badge: `${lc}`, act: 'lay' });
    }
    if (g.canReturnTaken && this.myTurn) left = gameButton({ title: 'Geri Koy', ic: 'arrow.uturn.backward', act: 'giveBack' }) + left;
    left += sortControl();
    s += gameButton({ title: this.lastTile ? 'Bitir' : 'Taş At', ic: 'arrow.up.forward', primary: !op && lc === 0,
      enabled: this.myTurn && g.phase === 'play' && this.discardTile !== null && !g.mustUseTaken, act: 'discard', tile: this.discardTile });
    return `<div class="acts2"><div class="acts">${left}</div><div class="acts">${s}</div></div>`;
  }

  /** El sonu tablosu: bitirenin açtığı perler; ötekilerin kalan taşları renk renk, okey en sonda. */
  resultGroups(p) {
    if (this.game.result?.winner === p) return this.game.table.filter((m) => m.owner === p).map((m) => m.tiles);
    const m = new Map();
    for (const t of this.sortedLeftovers(this.game.hands[p])) { const c = this.game.ctx.face(t)?.color ?? 9; if (!m.has(c)) m.set(c, []); m.get(c).push(t); }
    return [...m.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
  }

  resultHTML() {
    const g = this.game;
    if (!(g.phase === 'handOver' || g.phase === 'matchOver')) return this.bigTable ? this.bigTableHTML() : '';
    const r = g.result;
    let title;
    if (g.phase === 'matchOver') title = g.leader === 0 ? 'Maçı kazandın!' : `${this.seat(g.leader).name} maçı kazandı`;
    else if (r?.winner == null) title = g.deckCount ? 'El iptal' : 'Deste bitti';
    else title = r.winner === 0 ? 'Eli bitirdin!' : `${this.seat(r.winner).name} bitirdi`;
    const notes = (r?.notes ?? []).filter((n) => n !== title);
    return resultSheet({ title, subtitle: notes.length ? notes.join(' · ') : 'Düşük puan iyidir',
      rows: [0, 1, 2, 3].map((p) => ({ name: this.seat(p).name, me: p === 0, win: r?.winner === p, groups: this.resultGroups(p),
        tags: g.reasons(p), hand: r ? `${r.points[p]}` : '—', total: `${g.totals[p]}` })),
      history: g.history, names: [0, 1, 2, 3].map((p) => this.seat(p).name), showHistory: this.showHistory, histTitle: 'Yazılan', chips: this.chipsLine(),
      columns: ['Bu el', 'Toplam'], ctx: g.ctx, finish: r?.finishTile, button: g.phase === 'matchOver' ? 'Lobiye dön' : 'Sonraki el' });
  }
}

/** Bütün perlerin alana sığdığı en büyük taş genişliği (MeldFlow.fitTileWidth ile aynı). */
export function fitTileWidth(counts, width, height, maxW) {
  if (!counts.length) return maxW;
  for (let tw = maxW; tw > 8; tw -= 0.5) {
    const gap = Math.max(4, tw * 0.3), rowH = tw * 1.341 + 4;
    let x = 0, rows = 1;
    for (const n of counts) {
      const w = n * tw * 0.94 + tw * 0.06 + 4;
      if (x > 0 && x + w > width) { rows++; x = 0; }
      x += w + gap;
    }
    if (rows * rowH + (rows - 1) * 4 <= height) return tw;
  }
  return 8;
}
