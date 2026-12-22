// ClassicTable.swift'in web karşılığı.
import { ClassicGame } from '../engine/classic.js';
import { applyClassic } from '../engine/moves.js';
import { playClassic } from '../engine/bots.js';
import { Melds, faceTitle, flatImageName } from '../engine/core.js';
import { SEATS, Sound, RACK, stageRect } from './base.js';
import { TableBase, chipText } from './table-base.js';
import { playerCard, discardSlot, deckStack, okeyTile, consoleColumn, consoleDivider, tileImg, gameButton, sortControl,
  statusPill, roundIcon, resultSheet } from './components.js';

const randSeed = () => BigInt(Math.floor(Math.random() * 2 ** 32)) * 4294967296n + BigInt(Math.floor(Math.random() * 2 ** 32));

export class ClassicTable extends TableBase {
  get kind() { return 'classic'; }
  get modeName() { return 'classic'; }
  constructor(host, onExit, online = null, opts = {}) {
    super(host, onExit, online, { len: 20, ...opts });
    this.initOnline(online);
    this.timeoutSec = 35;
    this.game = this.newGame();
    this.botDelay = 850; this.toastY = 0.62;
    this.autoArrange(false);
    this.lastHand = new Set(this.hand.map((t) => t.id));
    this.render();
    this.scheduleBots();
  }

  get hand() { return this.game?.hands[0] ?? []; }
  get myTurn() { const g = this.game; return g.current === 0 && (g.phase === 'draw' || g.phase === 'discard'); }
  newGame() { return new ClassicGame(this.online ? this.online.seed : randSeed(), this.online?.mySeat ?? 0, this.opts.len); }
  applyMove(g, m, p) { return applyClassic(g, m, p); }
  isOver() { return this.game.phase === 'gameOver'; }
  botPhase(ph) { return ph === 'draw' || ph === 'discard'; }
  planBot(g, p) { const c = g.copy(), out = []; playClassic(c, p, (m) => { const ok = applyClassic(c, m, p); if (ok) out.push(m); return ok; }); return out; }
  announce(p, wasOpen, m) { if (m?.t === 'show' && p !== 0) this.say(`${this.seat(p).name} göstergeyi gösterdi`); }
  botPlay(g, p) {
    playClassic(g, p, (m) => {
      const ok = applyClassic(g, m, p);
      if (ok) { Sound.tile(true); this.send(p, m); }
      if (ok && m.t === 'show') this.say(`${this.seat(p).name} göstergeyi gösterdi`);
      return ok;
    });
  }

  perform(m) {
    const ok = applyClassic(this.game, m, 0);
    if (!ok) return false;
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
    return t ? `tas_${t.color === null ? 'sahte' : ['kirmizi', 'sari', 'mavi', 'siyah'][t.color] + '-' + t.number}` : null;
  }

  drawDeck() { if (this.myTurn && this.game.phase === 'draw') this.perform({ t: 'draw' }); }
  takeDiscard() { if (this.myTurn && this.game.phase === 'draw') this.perform({ t: 'take' }); }

  discard(tile = null, confirmed = false) {
    const g = this.game;
    const t = tile ?? this.discardTile;
    if (!(this.myTurn && g.phase === 'discard' && t)) {
      if (g.phase === 'draw' && this.myTurn) this.say('Önce desteden ya da soldan taş çek');
      this.render();
      return;
    }
    if (!confirmed) {
      if (g.ctx.isWild(t)) {
        this.ask = { title: 'Okeyi atıyorsun', message: 'Okey her taşın yerine geçer; atarsan sağındaki oyuncunun işine yarayabilir.',
          confirm: 'Yine de at', icon: 'exclamationmark.triangle.fill', tile: t };
        this.render(); return;
      }
      if (this.flipped.has(t.id)) {
        this.ask = { title: 'Ters çevirdiğin taş', message: 'Bu taşı ters çevirip ayırmıştın. Atılsın mı?', confirm: 'At',
          icon: 'rectangle.portrait.rotate', tile: t, danger: false };
        this.render(); return;
      }
    }
    this.selected = null;
    this.perform({ t: 'discard', id: t.id });
  }

  /** "Bitir" düğmesi: el biter durumda ve sen taşları ıstakada dizmişsin (dizmeden de okeyin üstüne bırakarak bitirebilirsin). */
  get canFinish() {
    const g = this.game;
    if (!(this.myTurn && g.phase === 'discard')) return false;
    const byId = new Map(this.hand.map((t) => [t.id, t]));
    const gs = this.layout.groups().map((x) => x.ids.map((i) => byId.get(i)).filter(Boolean));
    const inMelds = gs.filter((ts) => Melds.evaluate(ts, g.ctx, true)).reduce((a, ts) => a + ts.length, 0);
    return (inMelds >= 14 || gs.filter((ts) => Melds.isPair(ts, g.ctx)).length >= 7) && g.finishingTiles(0).length > 0;
  }

  finish() {
    const opts = this.game.finishingTiles(0);
    const sel = this.selected !== null ? this.selectedTile : null;
    const t = sel && this.game.canFinish(0, sel) ? sel : opts[0];
    if (!t) { this.say('Bu elle henüz bitiremezsin'); return; }
    this.perform({ t: 'finish', id: t.id });
  }

  // taşı gösterge/okey üstüne bırakarak bitirme (masadaki gibi)
  zones() { return this.okeyRect ? { '-1': this.okeyRect } : {}; }
  zoneAccepts() { return this.myTurn && this.game.phase === 'discard'; }
  zoneHover(id) { this.okeyHover = id !== null; this.renderLayer(); }
  dropZone(t) {
    this.selected = null;
    if (this.game.canFinish(0, t)) this.perform({ t: 'finish', id: t.id });
    else this.say('Bu taşla el bitmiyor');
  }

  showIndicator() {
    if (!this.game.canShowIndicator(0)) return;
    if (this.perform({ t: 'show' })) this.say('Göstergeyi gösterdin: rakipler −1');
  }

  autoArrange(pairs) {
    const s = this.game.solver;
    if (pairs) { const p = s.pairs(this.hand); this.layout.arrange(p.pairs, this.sortedLeftovers(p.leftovers)); }
    else { const a = s.best(this.hand, 'tiles'); this.layout.arrange(a.melds, this.sortedLeftovers(a.leftovers)); }
  }

  act(name, el) {
    if (this.commonAct(name, el)) return;
    switch (name) {
      case 'deck': this.drawDeck(); break;
      case 'left': this.takeDiscard(); break;
      case 'show': this.showIndicator(); break;
      case 'finish': this.finish(); break;
      case 'discard': this.discard(); break;
      case 'resultNext':
        if (this.game.phase === 'gameOver') this.exit();
        else if (this.game.phase === 'handOver') { this.perform({ t: 'next' }); this.turnStart = Date.now(); }
        break;
    }
  }

  // ---- görünüm
  player(p, vertical) {
    const s = this.seat(p), g = this.game;
    return playerCard({ name: s.name, detail: `${g.scores[p]} puan`, initials: s.initials, hue: s.hue, level: null, photo: s.photo, bot: s.bot, frame: s.frame, bare: true, size: vertical ? 46 : 36, vertical,
      active: g.current === p && (g.phase === 'draw' || g.phase === 'discard'), badge: g.shownIndicator === p ? 'GÖSTERGE' : null, turnStart: this.turnStart, turnSeconds: this.turnLimit,
      say: this.says[p] ?? null, below: p === 2, attrs: `data-seat="${p}"` });
  }

  discardHTML(p, attrs = '') {
    const g = this.game;
    const takeable = p === 3 && this.myTurn && g.phase === 'draw' && g.topDiscard(3) !== null;
    return discardSlot({ tile: this.shownTop(p), count: this.shownCount(p), active: takeable || (p === 0 && this.dropHover), attrs: `${attrs} data-disc="${p}"`, pile: p === 0 || p === 3 ? p : null });
  }

  renderLayer() {
    const g = this.game, w = this.w, h = this.h;
    const pos = (x, y, inner) => `<div class="at" style="left:${x}px;top:${y}px">${inner}</div>`;
    const canDraw = this.myTurn && g.phase === 'draw';
    const drop = this.okeyHover && this.zoneAccepts();
    const cons = `<div class="console glass">${consoleColumn('DESTE',
      `<div class="pt4" data-act="deck" data-pull="deck">${deckStack({ count: g.deckCount, width: 34, active: canDraw })}</div>`, `${g.deckCount} taş`)}
      ${consoleDivider(58)}<div class="okzone ${drop ? 'fin' : ''}" data-okey>${consoleColumn('GÖSTERGE', tileImg(flatImageName(g.indicatorTile), 30, 'style="filter:drop-shadow(0 2px 2px rgba(0,0,0,.4))"'),
        faceTitle(g.indicatorTile))}
      ${consoleDivider(58)}${consoleColumn('OKEY', okeyTile(g.ctx.okey, 30), `<span class="gold">${faceTitle(g.ctx.okey)}</span>`, true)}</div></div>`;
    this.layer.innerHTML = [
      pos(w * 0.5, h * 0.10, this.player(2, false)),
      pos(w * 0.045, h * 0.35, this.player(3, true)),
      pos(w * 0.955, h * 0.35, this.player(1, true)),
      pos(w * 0.225, h * 0.225, this.discardHTML(2)),
      pos(w * 0.775, h * 0.225, this.discardHTML(1)),
      pos(w * 0.775, h * 0.445, this.discardHTML(0, 'data-drop="1"')),
      pos(w * 0.225, h * 0.445, this.discardHTML(3, 'data-act="left" data-pull="left"')),
      pos(w * 0.5, h * 0.335, cons),
      `<div class="topbar" style="width:${w - 12}px">${roundIcon('chevron.left', 'back')}
        <div class="tinfo glass"><b class="gold">OKEY</b><i></i><span>El ${g.handNumber}</span><i></i><span>${this.opts.len} puandan</span>${this.opts.stake ? `<i></i><span class="gold">${chipText(this.opts.stake)} altın</span>` : ''}</div>
        <div class="sp"></div>${this.online ? roundIcon('bubble.left.fill', 'chat') : ''}${roundIcon('gearshape.fill', 'gear')}</div>`,
    ].join('');
    this.okeyRect = stageRect(this.layer.querySelector('[data-okey]'));
    if (this.rack) this.rack.props.dropZones = this.zones();
  }

  statusPill(warn = null) {
    const g = this.game;
    let text;
    if (warn) text = warn;
    else if (g.phase === 'draw' && this.myTurn) text = 'Sıra sende · desteden ya da soldan çek';
    else if (g.phase === 'discard' && this.myTurn) text = 'Bir taş seç ve at · bitiş taşını okeyin üstüne bırak';
    else text = `${this.seat(g.current).name} oynuyor…`;
    const y = this.h - 2 - this.rw * RACK.resH / RACK.resW - 6 - 12.5;
    return `<div class="pill101 ${warn ? 'warn' : ''}" style="top:${y}px">${statusPill(text, this.myTurn)}</div>`;
  }

  actions() {
    const g = this.game;
    let s = '';
    if (g.canShowIndicator(0)) s += gameButton({ title: 'Göster', ic: 'eye.fill', act: 'show' });
    s += sortControl();
    if (this.canFinish) s += gameButton({ title: 'Bitir', ic: 'checkmark.seal.fill', primary: true, act: 'finish' });
    else s += gameButton({ title: 'Taş At', ic: 'arrow.up.forward', primary: true, enabled: this.myTurn && g.phase === 'discard' && this.discardTile !== null, act: 'discard' });
    return `<div class="acts">${s}</div>`;
  }

  /** El sonunda taşlar: perler önce, artanlar sonra. */
  handForResult(p) {
    const g = this.game;
    if (g.result?.winner === p && g.result.byPairs) return g.solver.pairs(g.hands[p]).pairs;
    const a = g.solver.best(g.hands[p], 'tiles');
    return a.leftovers.length ? [...a.melds, this.sortedLeftovers(a.leftovers)] : a.melds;
  }

  resultHTML() {
    const g = this.game;
    if (!(g.phase === 'handOver' || g.phase === 'gameOver')) return '';
    const r = g.result;
    let title;
    if (g.phase === 'gameOver') title = g.leader === 0 ? 'Oyunu kazandın!' : `${this.seat(g.leader).name} oyunu kazandı`;
    else if (r?.winner == null) title = 'Deste bitti · berabere';
    else title = r.winner === 0 ? 'Eli bitirdin!' : `${this.seat(r.winner).name} bitirdi`;
    const sub = [];
    if (r?.byOkey) sub.push('okey atarak');
    if (r?.byPairs) sub.push('çiftle');
    return resultSheet({ title, subtitle: sub.length ? sub.join(' · ') : null,
      rows: [0, 1, 2, 3].map((p) => ({ name: this.seat(p).name, me: p === 0, win: r?.winner === p, groups: this.handForResult(p),
        tags: r?.winner === p ? ['Bitirdi', ...(r.byOkey ? ['Okeyle ×2'] : []), ...(r.byPairs ? ['Çiftle ×2'] : [])] : (g.shownIndicator === p ? ['Gösterge'] : []),
        hand: r && r.deltas[p] !== 0 ? `${r.deltas[p]}` : '—', total: `${g.scores[p]}` })),
      history: g.history, names: [0, 1, 2, 3].map((p) => this.seat(p).name), showHistory: this.showHistory, histTitle: 'Kalan puan', chips: this.chipsLine(),
      columns: ['Bu el', 'Puan'], ctx: g.ctx, finish: r?.finishTile, button: g.phase === 'gameOver' ? 'Lobiye dön' : 'Sonraki el' });
  }
}
