// Masalar: açık masalar, hemen oyna, masa kur, kodla katıl (iOS TablesView.swift ile aynı).
import { icon, esc, seatHue, hsb, Sound } from './base.js';
import { gameButton, roundIcon, panel, toast } from './components.js';
import { OnlineSession, cleanCode } from '../net/online.js';
import { Wallet, STAKES } from '../net/wallet.js';

export const LENS = { classic: [10, 20], okey101: [1, 3, 5, 7] };
export const lenText = (mode, n) => (mode === 'classic' ? `${n} puan` : `${n} el`);
const chip = (n) => (n ? `${n.toLocaleString('tr-TR')} çip` : 'Ücretsiz');

/** Gerçek masa azsa liste bot masalarıyla dolar; bot oldukları açıkça yazar. */
export const BOT_ROOMS = {
  classic: [{ name: 'Çaylak masası', stake: 0, len: 10 }, { name: 'Kahvehane', stake: 100, len: 20 }, { name: 'Usta masası', stake: 500, len: 20 }, { name: 'Şampiyonlar', stake: 1000, len: 20 }],
  okey101: [{ name: 'Çaylak masası', stake: 0, len: 1 }, { name: 'Kahvehane', stake: 100, len: 3 }, { name: 'Usta masası', stake: 500, len: 5 }, { name: 'Şampiyonlar', stake: 1000, len: 7 }],
};

export class Tables {
  /** cb: { onBack, onSession(opts), onBots({stake,len}) } */
  constructor(host, mode, cb, { code = '' } = {}) {
    this.mode = mode; this.cb = cb; this.list = null; this.pop = code ? 'code' : null; this.code = cleanCode(code);
    this.form = { stake: Wallet.chips >= 100 ? 100 : 0, len: mode === 'classic' ? 20 : 3, priv: false };
    this.root = document.createElement('div');
    this.root.className = 'lobby tables';
    host.appendChild(this.root);
    this.root.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]'); if (!a || a.disabled) return;
      Sound.unlock(); this.act(a.dataset.act, a.dataset);
    });
    this.root.addEventListener('input', (e) => { if (e.target.name === 'code') { e.target.value = cleanCode(e.target.value); this.code = e.target.value; this.root.querySelector('[data-act="codeGo"]').disabled = this.code.length !== 5; } });
    this.root.addEventListener('submit', (e) => { e.preventDefault(); if (this.code.length === 5) this.go({ kind: 'code', code: this.code }); });
    this.render();
    OnlineSession.watch(mode, (l) => { this.list = l; if (!this.gone) this.renderList(); })
      .then((stop) => { if (this.gone) stop(); else this.stop = stop; }).catch(() => { this.list = []; this.renderList(); });
  }

  say(t) { this.msg = t; this.render(); clearTimeout(this.tm); this.tm = setTimeout(() => { this.msg = null; if (!this.gone) this.render(); }, 2600); }
  go(o) { this.cb.onSession(o); }

  act(name, d) {
    switch (name) {
      case 'back': this.cb.onBack(); break;
      case 'quick': { const stake = Wallet.chips >= 100 ? 100 : 0; this.go({ kind: 'quick', stake, len: this.mode === 'classic' ? 20 : 3 }); break; }
      case 'create': case 'code': this.pop = name; this.render(); break;
      case 'panelClose': this.pop = null; this.render(); break;
      case 'stake': this.form.stake = Number(d.v); this.render(); break;
      case 'len': this.form.len = Number(d.v); this.render(); break;
      case 'priv': this.form.priv = d.v === '1'; this.render(); break;
      case 'createGo': this.go({ kind: 'create', ...this.form }); break;
      case 'codeGo': this.go({ kind: 'code', code: this.code }); break;
      case 'join':
        if (Number(d.stake) > Wallet.chips) { this.say('Bu masa için çipin yetmiyor'); return; }
        this.go({ kind: 'join', id: d.id }); break;
      case 'bot':
        if (Number(d.stake) > Wallet.chips) { this.say('Bu masa için çipin yetmiyor'); return; }
        this.cb.onBots({ stake: Number(d.stake), len: Number(d.len) }); break;
    }
  }

  rowHTML(t) {
    const wait = t.status === 'waiting', dots = [0, 1, 2, 3].map((i) => `<i class="${i < t.n ? 'on' : ''}"></i>`).join('');
    const hue = seatHue(t.name);
    return `<div class="trow glass"><span class="tav" style="background:linear-gradient(135deg,${hsb(hue, 0.5, 0.9)},${hsb(hue, 0.75, 0.45)})">${t.bot ? icon('person.fill', 15) : esc(t.name.slice(0, 1))}</span>
      <div class="tname"><b>${esc(t.name)}</b><span>${t.bot ? 'Botlarla · hemen başlar' : (wait ? `${t.n}/4 oyuncu bekliyor` : 'Oyun sürüyor')}</span></div>
      <span class="tlen">${lenText(this.mode, t.len)}</span><span class="tstake">${chip(t.stake)}</span>
      <span class="tdots">${t.bot ? '<em>BOT</em>' : dots}</span>
      <div class="tgo">${t.bot ? gameButton({ title: 'Oyna', ic: 'arrow.right', act: 'bot', extra: `data-stake="${t.stake}" data-len="${t.len}"` })
        : gameButton({ title: wait ? 'Otur' : 'Dolu', ic: wait ? 'arrow.right' : 'hourglass', primary: wait, enabled: wait, act: 'join', extra: `data-id="${esc(t.id)}" data-stake="${t.stake}"` })}</div></div>`;
  }

  rows() {
    const real = this.list ?? [];
    const bots = BOT_ROOMS[this.mode].slice(0, Math.max(0, 4 - real.length)).map((b) => ({ ...b, bot: true }));
    return [...real, ...bots];
  }
  renderList() {
    const el = this.root.querySelector('.tlist'); if (!el) return;
    el.innerHTML = this.rows().map((t) => this.rowHTML(t)).join('');
    const n = (this.list ?? []).length;
    this.root.querySelector('.tcount').textContent = this.list === null ? 'Masalar yükleniyor…' : (n ? `${n} oyuncu masası açık` : 'Şu an açık oyuncu masası yok · botlarla başlayabilir ya da masa kurabilirsin');
  }

  popHTML() {
    const seg = (act, vals, cur, f, dis = () => false) => `<div class="seg">${vals.map((v) => `<button data-act="${act}" data-v="${v}" class="${v === cur ? 'on' : ''}" ${dis(v) ? 'disabled' : ''}>${f(v)}</button>`).join('')}</div>`;
    if (this.pop === 'create') {
      const f = this.form;
      return panel('Masa kur', `<div class="tform"><label>Kimler girebilir</label>${seg('priv', ['0', '1'], f.priv ? '1' : '0', (v) => (v === '1' ? 'Arkadaşlarım (kodla)' : 'Herkes'))}
        <label>Giriş çipi · kazanan dört girişi alır</label>${seg('stake', STAKES, f.stake, (v) => (v ? v.toLocaleString('tr-TR') : 'Ücretsiz'), (v) => v > Wallet.chips)}
        <label>Oyun uzunluğu</label>${seg('len', LENS[this.mode], f.len, (v) => lenText(this.mode, v))}
        <div class="tnote">${f.priv ? 'Masa listede görünmez; arkadaşın kodla ya da linkle girer. Boş koltuklara bot oturtabilirsin.' : 'Masan listede herkese görünür. 45 saniyede dolmazsa boş koltuklara bot oturur.'}</div>
        ${gameButton({ title: 'Masayı aç', ic: 'plus', primary: true, act: 'createGo' })}</div>`, 'wide');
    }
    if (this.pop === 'code') return panel('Kodla katıl', `<form class="tform"><label>Arkadaşının verdiği 5 harfli kod</label>
        <input name="code" class="codein" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC23" value="${esc(this.code)}">
        ${gameButton({ title: 'Masaya gir', ic: 'arrow.right', primary: true, enabled: this.code.length === 5, act: 'codeGo', extra: 'type="button"' })}</form>`);
    return '';
  }

  render() {
    const top = this.root.querySelector('.tlist')?.scrollTop ?? 0;
    this.root.innerHTML = `<div class="tbg dim35"></div><div class="tcontent">
      <div class="thead">${roundIcon('chevron.left', 'back')}<div><div class="ttitle">${this.mode === 'classic' ? 'Okey masaları' : '101 masaları'}</div><div class="tcount"></div></div><div class="sp"></div>
        <div class="chips glass">${icon('circle.hexagongrid.circle.fill', 16, 'style="color:var(--gold)"')}<b>${Wallet.chips.toLocaleString('tr-TR')}</b></div></div>
      <div class="tbody"><div class="tlist"></div><div class="tside">
        ${gameButton({ title: 'Hemen oyna', ic: 'bolt.fill', primary: true, act: 'quick' })}<div class="tnote">${chip(Wallet.chips >= 100 ? 100 : 0)} · ${lenText(this.mode, this.mode === 'classic' ? 20 : 3)}<br>8 saniyede eşleşmezse bot oturur</div>
        ${gameButton({ title: 'Masa kur', ic: 'plus', act: 'create' })}${gameButton({ title: 'Kodla katıl', ic: 'key.fill', act: 'code' })}</div></div>
      </div>${this.popHTML()}${this.msg ? `<div class="ltoast">${toast(this.msg)}</div>` : ''}`;
    this.renderList();
    this.root.querySelector('.tlist').scrollTop = top;
    if (this.pop === 'code') this.root.querySelector('.codein')?.focus();
  }

  destroy() { this.gone = true; this.stop?.(); clearTimeout(this.tm); this.root.remove(); }
}
