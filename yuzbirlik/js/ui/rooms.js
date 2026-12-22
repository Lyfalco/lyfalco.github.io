// Masalar (iOS RoomsView.swift): solda liste / masa kur / kod / bekleme, sağda hep aynı büyük masa.
// Pencere açılmaz: seçme, oturma, bekleme ve başlama bu masanın üstünde olur.
import { icon, esc, seatHue, Sound, SEATS, stageRect, ART } from './base.js';
import { gameButton, roundIcon, toast, avatar, coin } from './components.js';
import { Fullscreen } from './fullscreen.js';
import { OnlineSession, cleanCode } from '../net/online.js';
import { Wallet, STAKES } from '../net/wallet.js';
import { Auth } from '../net/auth.js';
import { Social } from '../net/social.js';
import { rankOf } from '../net/progress.js';
import { personPanel } from './hub.js';
import { SeatStage, gold, pile } from './seat-stage.js';

/** Türkçe ilgi eki: "Selin'in", "Ayşe'nin", "Uğur'un". */
export function genitive(name) {
  const V = 'aeıioöuüAEIİOÖUÜ', vs = [...name].filter((c) => V.includes(c)), last = (vs.at(-1) ?? 'e').toLocaleLowerCase('tr');
  const v = 'aı'.includes(last) ? 'ı' : ('ei'.includes(last) ? 'i' : ('ou'.includes(last) ? 'u' : 'ü'));
  return `${name}'${V.includes(name.at(-1)) ? 'n' : ''}${v}n`;
}
export const LENS = { classic: [10, 20], okey101: [1, 3, 5, 7] };
export const lenText = (mode, n) => (mode === 'classic' ? `${n} puan` : `${n} el`);
/** Gerçek masa azsa liste bot masalarıyla dolar; bot oldukları açıkça yazar. */
const BOT_ROOMS = [['Çaylaklar', 0, 10, 1], ['Kahvehane', 100, 20, 3], ['Ustalar', 500, 20, 5], ['Şampiyonlar', 1000, 20, 7]];
const TW = 500, TX = 374, TY = 44;   // büyük masanın yeri

export class Rooms {
  /** cb: { onBack, onBots({stake,len}), onPlaying(session) }: son ikisi oyunu alta kurar, bu ekran geçişle kapanır. start: açılışta oturum seçeneği (yarım kalan masa). */
  constructor(host, mode, cb, { code = '', start = null } = {}) {
    this.mode = mode; this.cb = cb; this.list = null; this.view = code ? 'code' : 'list'; this.code = cleanCode(code); this.sel = null;
    this.form = { stake: Wallet.chips >= 100 ? 100 : 0, len: mode === 'classic' ? 20 : 3, priv: false };
    this.root = document.createElement('div');
    this.root.className = 'lobby rooms';
    this.root.innerHTML = `<div class="tbg"></div><div class="rmfade"></div>
      <div class="rmhead">${roundIcon('chevron.left', 'back')}<div class="rmtitle">${mode === 'classic' ? 'Okey masaları' : '101 masaları'}</div></div>
      <div class="rmside solid"></div><div class="rminfo"></div><div class="rmme solid"></div><div class="rmcta"></div><div class="rmwin"></div><div class="hpop"></div><div class="rmtoast"></div>`;
    host.appendChild(this.root);
    this.$ = (s) => this.root.querySelector(s);
    this.stage = new SeatStage(this.root, TW, (i) => this.sit(i));
    Object.assign(this.stage.el.style, { left: `${TX}px`, top: `${TY}px` });
    this.root.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]'); if (!a || a.disabled || this.busy) return;
      Sound.unlock(); this.act(a.dataset.act, a.dataset);
    });
    this.root.addEventListener('input', (e) => { if (e.target.name === 'code') { e.target.value = cleanCode(e.target.value); this.code = e.target.value; this.$('[data-act="codeGo"]').disabled = this.code.length !== 5; } });
    this.root.addEventListener('submit', (e) => { e.preventDefault(); if (this.code.length === 5) this.open({ kind: 'code', code: this.code }); });
    this.off = Social.on(() => { if (this.view === 'friends') this.render(); });
    this.clock = setInterval(() => { const e = this.$('.rcd'); if (e && this.session) e.textContent = this.clockText(); }, 500);
    if (start) this.open(start); else this.render();
    OnlineSession.watch(mode, (l) => { this.list = l; if (!this.gone && !this.busy && this.view === 'list') this.render(); })
      .then((stop) => { if (this.gone) stop(); else this.stop = stop; }).catch(() => { this.list = []; if (this.view === 'list') this.render(); });
  }

  get me() { return { name: Auth.name, photo: Auth.photo }; }
  rows() {
    const real = this.list ?? [];
    const bots = BOT_ROOMS.slice(0, Math.max(0, 4 - real.length)).map(([name, stake, a, b]) => ({ id: `bot-${name}`, name, stake, len: this.mode === 'classic' ? a : b, bot: true, status: 'waiting',
      seats: [null, ...SEATS.slice(1).map((s) => ({ name: s.name, bot: true }))] }));
    return [...real, ...bots];
  }
  get picked() { const r = this.rows(); return r.find((t) => t.id === this.sel) ?? r.find((t) => t.status === 'waiting') ?? r[0]; }

  say(t, warn = true) { this.$('.rmtoast').innerHTML = toast(t, warn); clearTimeout(this.tm); this.tm = setTimeout(() => { this.$('.rmtoast').innerHTML = ''; }, 2600); }

  act(name, d) {
    switch (name) {
      case 'back': if (this.view === 'friends') { this.view = 'wait'; this.render(); } else if (this.session) this.leave(); else if (this.view !== 'list') { this.view = 'list'; this.render(); } else this.cb.onBack(); break;
      case 'pick': this.sel = d.id; this.render(); break;
      case 'sitAny': this.sit(this.picked.seats.indexOf(null)); break;
      case 'quick': this.open({ kind: 'quick', stake: Wallet.chips >= 100 ? 100 : 0, len: this.mode === 'classic' ? 20 : 3 }); break;
      case 'create': case 'code': this.view = name; this.render(); this.$('.codein')?.focus(); break;
      case 'stake': this.form.stake = Number(d.v); this.render(); break;
      case 'len': this.form.len = Number(d.v); this.render(); break;
      case 'priv': this.form.priv = d.v === '1'; this.render(); break;
      case 'createGo': this.open({ kind: 'create', ...this.form }); break;
      case 'codeGo': this.open({ kind: 'code', code: this.code }); break;
      case 'share': this.share(); break;
      case 'friends': this.view = 'friends'; this.render(); break;
      case 'call': { const u = d.uid; this.called = { ...this.called, [u]: 1 }; this.render(); Social.invite(u, this.session).then((ok) => { if (!ok) this.say('Davet gönderilemedi'); }); setTimeout(() => { delete this.called[u]; if (!this.gone) this.render(); }, 15000); break; }
      case 'person': Social.user(d.uid, true).then((p) => { this.person = p; if (!this.gone) this.render(); }); break;
      case 'request': Social.request(d.uid).then((t) => { this.say(t, false); }); this.person = null; this.render(); break;
      case 'accept': Social.accept(d.uid); this.person = null; this.render(); break;
      case 'remove': Social.remove(d.uid); this.person = null; this.render(); break;
      case 'block': Social.block(d.uid); this.person = null; this.render(); break;
      case 'panelClose': this.person = null; this.render(); break;
      case 'start': this.session.fillAndStart(); break;
      case 'leave': this.leave(); break;
    }
  }

  /** Koltuğa dokun: avatarım uçup oturur; bot masası hemen başlar, gerçek masada bekleme başlar. */
  async sit(i) {
    const t = this.picked;
    if (this.busy || this.session || this.view !== 'list' || !t || i < 0 || t.seats[i]) return;
    if (t.stake > Wallet.chips) { this.say('Bu masa için altının yetmiyor'); return; }
    Sound.unlock(); Fullscreen.enter();   // tam ekran izni yalnız tıklama anında
    this.busy = true; this.sel = t.id;
    if (!t.bot) this.open({ kind: 'join', id: t.id, seat: i }, true);
    const r = stageRect(this.$('.rmme .avatar')), o = stageRect(this.root);
    await this.stage.sit(i, this.me, { x: r.x + r.w / 2 - o.x - TX, y: r.y + r.h / 2 - o.y - TY });
    if (!t.bot && this.session?.state !== 'failed') await this.stage.turn(i);
    this.busy = false;
    if (this.gone) return;
    if (t.bot) this.launch(() => this.cb.onBots({ stake: t.stake, len: t.len }));
    else if (this.session?.state === 'failed') this.failed(); else if (this.session) { this.view = 'wait'; this.changed(); }
  }

  /** Online oturum aç (hızlı, kur, katıl, kod, geri dön). */
  open(o, seated = false) {
    if (!seated) Fullscreen.enter();
    this.back = this.view === 'wait' ? 'list' : this.view;
    this.session = new OnlineSession(this.mode, o); this.kind = o.kind;
    this.session.onChange = () => this.changed();
    if (!seated) { this.view = 'wait'; this.render(); }
    this.session.start();
  }
  changed() {
    const s = this.session; if (!s || this.gone || this.busy) return;
    if (s.state === 'failed') { this.failed(); return; }
    if (s.state === 'playing') { if (!this.launching) { this.render(); this.launch(() => this.cb.onPlaying(s)); } return; }
    if (this.view !== 'friends') this.view = 'wait';
    // bekleyen masama arkadaşlarım tek dokunuşla oturabilsin
    const t = s.tableId && s.state === 'waiting' ? { id: s.tableId, mode: s.mode, stake: s.stake, len: s.len } : null;
    if (t && Social.table?.id !== t.id) Social.here(t);
    this.render();
  }
  failed() { const m = this.session.error; this.session = null; this.view = this.back; this.render(); this.say(m ?? 'Bağlantı yok'); }
  leave() { Social.here(null); this.session?.leave(); this.session = null; this.view = 'list'; this.sel = null; this.render(); }

  /** Altınlar ortada toplanır; oyun alta kurulur, masaya yaklaşılarak geçilir. */
  async launch(make) {
    this.launching = this.busy = true; this.root.classList.add('go'); this.stage.el.style.left = `${(956 - TW) / 2}px`;
    if (this.kind !== 'rejoin') await this.stage.collect();
    if (this.gone) return;
    this.root.style.zIndex = 60; this.root.style.pointerEvents = 'none';
    make();
    this.root.classList.add('out');
    await this.stage.zoom();
    this.destroy();
  }

  async share() {
    const c = this.session.code, url = `${location.origin}${location.pathname}?${c ? `kod=${c}` : `masa-id=${this.session.tableId}&oyun=${this.session.mode}`}`, text = `Yüzbirlik'te masam hazır!${c ? ` Kod: ${c}` : ''}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Yüzbirlik', text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); this.copied = true; this.render(); setTimeout(() => { this.copied = false; if (!this.gone) this.render(); }, 2000); }
    } catch { /* vazgeçildi */ }
  }

  /** Botların oturmasına kalan süre. */
  clockText() { const s = this.session, t = Math.max(0, Math.ceil(s.wait - (Date.now() - (s.created ?? Date.now())) / 1000)); return `0:${String(t).padStart(2, '0')}`; }

  // ---- görünüm
  rowHTML(t, on) {
    const n = t.seats.filter(Boolean).length, play = t.status !== 'waiting';
    const heads = t.seats.map((s) => (s ? avatar({ name: s.name, hue: seatHue(s.name), photo: s.photo, bot: s.bot, size: 22 }) : '<i></i>')).join('');
    return `<button class="rrow2 ${on ? 'on' : ''} ${play ? 'play' : ''}" data-act="pick" data-id="${esc(t.id)}"><span class="rr1"><b>${esc(t.name)}</b><em>${lenText(this.mode, t.len)} · ${play ? 'oynanıyor' : (t.bot ? 'botlarla' : `${4 - n} boş yer`)}</em></span>
      <span class="rheads">${heads}</span><span class="rgold">${t.stake ? `${coin(16)}${gold(t.stake)}` : 'Ücretsiz'}</span></button>`;
  }

  sideHTML() {
    const f = this.form, s = this.session, head = (t) => `<div class="rshead"><b>${t}</b><button data-act="back" aria-label="Kapat">${icon('xmark', 12)}</button></div>`;
    if (this.view === 'create') {
      const seg = (act, vals, cur, tx) => `<div class="seg">${vals.map((v) => `<button data-act="${act}" data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}">${tx(v)}</button>`).join('')}</div>`;
      return `${head('Masa kur')}<div class="rsform"><label>Kimler oturabilir</label>${seg('priv', ['0', '1'], f.priv ? '1' : '0', (v) => (v === '1' ? `${icon('key.fill', 13)}Arkadaşlarım` : `${icon('globe', 13)}Herkes`))}
        <label>Giriş</label><div class="gsel">${STAKES.map((v) => `<button data-act="stake" data-v="${v}" class="${v === f.stake ? 'on' : ''}" ${v > Wallet.chips ? 'disabled' : ''}>${v ? `<img src="${ART}altin-${pile(v)}.png" alt="" draggable="false">` : '<u></u>'}<b>${v ? gold(v) : 'Yok'}</b></button>`).join('')}</div>
        <label>Oyun uzunluğu</label>${seg('len', LENS[this.mode], f.len, (v) => lenText(this.mode, v))}
        <p>${f.priv ? 'Listede görünmez; arkadaşın kodla ya da linkle gelir.' : '45 saniyede dolmazsa boş koltuklara bot oturur.'}</p></div>
        ${gameButton({ title: 'Masayı aç', ic: 'plus', primary: true, act: 'createGo' })}`;
    }
    if (this.view === 'code') return `${head('Kodla katıl')}<form class="rsform"><label>Arkadaşının verdiği 5 harfli kod</label>
        <input name="code" class="codein" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC23" value="${esc(this.code)}"></form>
        ${gameButton({ title: 'Masaya gir', ic: 'arrow.right', primary: true, enabled: this.code.length === 5, act: 'codeGo' })}`;
    if (this.view === 'friends') {
      const fr = Social.friends, seated = new Set(s.seats.map((x) => x.uid));
      const row = (x) => { const st = seated.has(x.uid) ? '<em>Masada</em>' : (x.online ? (x.table?.play ? '<em>Oyunda</em>' : `<button class="mini ${this.called?.[x.uid] ? '' : 'go'}" ${this.called?.[x.uid] ? 'disabled' : `data-act="call" data-uid="${esc(x.uid)}"`}>${this.called?.[x.uid] ? 'Çağrıldı' : 'Çağır'}</button>`) : '<em>Çevrimdışı</em>');
        return `<div class="wrow ${x.online ? '' : 'dimr'}"><span class="fav">${avatar({ name: x.doc.name, hue: seatHue(x.doc.name), photo: x.doc.photo, size: 32 })}<i class="${x.online ? 'on' : ''}"></i></span><b>${esc(x.doc.name)}</b>${st}</div>`; };
      return `${head('Davet et')}<div class="rlist">${fr.map(row).join('') || '<p class="hempty">Henüz arkadaşın yok. Linki gönder ya da masadaki oyuncuyu ekle.</p>'}</div>
        ${gameButton({ title: this.copied ? 'Link kopyalandı' : 'Link gönder', ic: 'square.and.arrow.up', act: 'share', primary: !fr.length })}`;
    }
    if (this.view === 'wait') {
      const w = s?.state === 'waiting' || s?.state === 'playing', n = w ? s.seats.filter((x) => x.uid || x.bot).length : 0;
      const note = !w ? 'Sana uygun masa aranıyor' : (s.state === 'playing' ? 'Herkes yerinde, iyi oyunlar!' : (s.code ? (s.isHost ? 'Kodu gönder, hazır olunca başlat' : 'Masa sahibi başlatınca oyun açılır') : `<span class="rcd">${this.clockText()}</span> sonra boş koltuklara bot oturur`));
      const row = (x, k) => (x.uid || x.bot ? `<div class="wrow" ${k && x.uid ? `data-act="person" data-uid="${esc(x.uid)}"` : ''}>${avatar({ name: x.name, hue: seatHue(x.name), photo: x.photo, bot: x.bot, size: 32, frame: x.bot ? null : x.frame ?? 'bronz' })}<b>${k ? esc(x.name) : 'Sen'}</b><em>${x.bot ? 'Bot' : rankOf(x.rp).name}</em></div>` : '<div class="wrow off"><i></i><b>Oyuncu bekleniyor</b></div>');
      return `<div class="rswait"><div class="rshead"><b>${!w ? 'Masa aranıyor' : (s.state === 'playing' ? 'Başlıyor' : 'Masadakiler')}</b>${w ? `<u>${n}/4</u>` : ''}</div>
          ${s?.code && s.state === 'waiting' ? `<div class="rcode">${esc(s.code)}</div>` : ''}${w ? [0, 1, 2, 3].map((k) => row(s.seats[s.global(k)], k)).join('') : '<div class="spin"></div>'}<p>${note}</p></div>
        <div class="rbtns2">${w && s.state === 'waiting' ? gameButton({ title: 'Davet et', ic: 'person.2.fill', act: 'friends', primary: n < 2 && !!s.code }) : ''}
          ${w && s.state === 'waiting' && s.isHost && (s.code || s.wait > 8) ? gameButton({ title: 'Başlat', ic: 'bolt.fill', primary: !s.code || n > 1, act: 'start' }) : ''}
          ${s?.state === 'playing' ? '' : gameButton({ title: 'Kalk', ic: 'xmark', act: 'leave' })}</div>`;
    }
    const p = this.picked;
    return `<button class="rquick" data-act="quick"><span>${icon('bolt.fill', 17)}</span><span class="rr1"><b>Hemen oyna</b><em>Sana uygun masayı bulur</em></span>${icon('arrow.right', 14)}</button>
      <div class="rlist">${this.rows().map((t) => this.rowHTML(t, t === p || t.id === p?.id)).join('')}</div>
      <div class="rbtns2">${gameButton({ title: 'Masa kur', ic: 'plus', act: 'create' })}${gameButton({ title: 'Kod gir', ic: 'key.fill', act: 'code' })}</div>`;
  }

  /** Sağdaki masa: seçili masa, kurulan masa ya da oturduğum masa. */
  now() {
    const s = this.session, f = this.form;
    if (this.view === 'wait' || this.view === 'friends') {
      const seats = [0, 1, 2, 3].map((k) => s.seats[s.global(k)]).map((x) => (x.uid || x.bot ? { name: x.name, photo: x.photo, bot: x.bot } : null)), w = s.tableId && seats.some(Boolean);
      const base = this.kind === 'join' ? this.picked?.seats : (this.kind === 'create' ? [this.me, null, null, null] : null);
      return { key: this.stage.s?.key ?? 'w', title: s.code ? 'Özel masa' : 'Masan', seats: w ? seats : (this.kind === 'join' ? this.stage.seats : base ?? [null, null, null, null]), me: w || this.kind === 'create' ? 0 : (this.stage.s?.me ?? null),
        stake: s.stake, line: lenText(s.mode, s.len), empty: s.state === 'searching' ? '' : 'Bekleniyor', busy: true };
    }
    if (this.view === 'create') return { key: 'yeni', title: 'Yeni masan', chip: f.priv ? 'KODLA' : 'HERKESE AÇIK', seats: [this.me, null, null, null], me: 0, stake: f.stake, line: lenText(this.mode, f.len), empty: f.priv ? 'Davetli' : 'Boş' };
    if (this.view === 'code') return { key: 'kod', title: 'Arkadaşının masası', seats: [null, null, null, null], me: null, stake: 0, line: '', center: 'Kodu yaz', empty: '', quiet: true };
    const t = this.picked, wait = t.status === 'waiting';
    return { key: t.id, title: t.bot ? t.name : `${genitive(t.name)} masası`, chip: t.bot ? 'BOTLARLA' : (wait ? `${t.seats.filter((x) => !x).length} BOŞ YER` : 'OYNANIYOR'), seats: t.seats, me: null, stake: t.stake, line: lenText(this.mode, t.len), can: wait, empty: '', cta: wait };
  }

  render() {
    const n = this.now(), put = (sel, h) => { const e = this.$(sel), k = h.replace(/(class="rcd">)[^<]*/, '$1'); if (e.h !== k) { e.innerHTML = h; e.h = k; } };
    const top = this.$('.rlist')?.scrollTop ?? 0, side = this.$('.rmside');
    if (side.dataset.view !== this.view) { side.dataset.view = this.view; side.animate?.([{ opacity: 0.2 }, { opacity: 1 }], { duration: 220 }); }
    put('.rmside', this.sideHTML());
    if (this.$('.rlist')) this.$('.rlist').scrollTop = top;
    put('.rminfo', `<b>${esc(n.title)}</b>${n.chip ? `<em>${n.chip}</em>` : ''}`);
    put('.rmme', `${avatar({ name: Auth.name, hue: seatHue(Auth.name), photo: Auth.photo, size: 30 })}${coin(17)}<b>${gold(Wallet.chips)}</b>`);
    put('.rmcta', n.cta ? gameButton({ title: n.stake ? `Otur · ${gold(n.stake)} altın` : 'Masaya otur', ic: 'arrow.right', primary: true, act: 'sitAny' }) : '');
    put('.rmwin', n.quiet ? '' : n.stake ? `${icon('trophy.fill', 14)}<span>Kazanan <b>${gold(n.stake * 4)}</b> altın alır</span>` : '<span>Dostluk masası · altın yok</span>');
    put('.hpop', this.person ? personPanel(this.person) : '');
    this.stage.set(n);
  }

  destroy() { this.gone = true; this.stop?.(); this.off?.(); clearTimeout(this.tm); clearInterval(this.clock); this.root.remove(); }
}
