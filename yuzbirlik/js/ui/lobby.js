// LobbyView.swift'in web karşılığı.
import { icon, esc, Sound } from './base.js';
import { Wallet } from '../net/wallet.js';
import { OnlineSession } from '../net/online.js';
import { Social } from '../net/social.js';
import { badge, badges, face } from './hub.js';
import { rankOf, titleOf } from '../net/progress.js';
import { tileImg, gameButton, toast, coin } from './components.js';

const tile = (c, n) => `duz_${['kirmizi', 'sari', 'mavi', 'siyah'][c]}-${n}`;

/** Taş yelpazesi: ortadan açılır. */
const fan = (tiles, w, gap, deg) => `<div class="fan">${tiles.map((t, i) => { const k = i - (tiles.length - 1) / 2;
  return `<div style="transform:translate(${k * gap}px,${k * k * gap * 0.09}px) rotate(${k * deg}deg)">${tileImg(t, w)}</div>`; }).join('')}</div>`;

const HERO = `<div class="hero glass strong">
    <div class="htext"><h2>101 Okey</h2><p>101 sayı ya da 5 çiftle aç,<br>masaya işle.<br>En düşük puan kazanır.</p>
      <div class="hbtns">${gameButton({ title: 'Masalara gir', ic: 'globe', primary: true, act: 'online:okey101' })}${gameButton({ title: 'Botlarla oyna', ic: 'person.fill', act: 'bots:okey101' })}</div></div>
    ${fan([tile(1, 11), tile(1, 12), tile(1, 13)], 84, 62, 10)}</div>`;
const SIDE = `<div class="scol">
    <div class="side glass strong"><div class="htext"><h3>Okey</h3><p>Klasik · 14 taş</p>
      <div class="hbtns">${gameButton({ title: 'Masalar', ic: 'globe', primary: true, act: 'online:classic' })}${gameButton({ title: 'Botlarla', ic: 'person.fill', act: 'bots:classic' })}</div></div>
      ${fan([tile(0, 7), tile(2, 7), tile(3, 7)], 40, 24, 10)}</div>
    <div class="side glass strong locked"><div class="htext"><h3>Batak</h3><p>İhaleli, eşli ve tekli · yakında</p></div><span class="spade">${icon('suit.spade.fill', 44)}</span></div></div>`;

export class Lobby {
  constructor(host, onPlay, profile, onOnline = null) {
    this.onPlay = onPlay; this.profile = profile; this.onOnline = onOnline; this.onNickChange = null;
    this.root = document.createElement('div');
    this.root.className = 'lobby';
    host.appendChild(this.root);
    this.root.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]');
      if (!a || a.disabled) return;
      Sound.unlock();
      const [kind, mode] = a.dataset.act.split(':');
      if (kind === 'hub') { this.onHub?.(mode); return; }
      if (kind === 'rankOk') { const c = Wallet.claims.find((x) => x.kind === 'rank'); if (c) Wallet.claim(c); this.render(); return; }
      if (kind === 'return') { this.onReturn?.(this.last); return; }
      if (kind === 'nick') { this.onNickChange?.(); return; }
      if (kind === 'bots') this.onPlay(mode);
      if (kind === 'online') {
        if (this.onOnline) this.onOnline(mode);
        else this.say('Online masalar bu sürümde henüz açık değil; şimdilik botlarla pratik yap');
      }
    });
    const up = () => { if (this.root.isConnected) this.render(); }, a = Social.on(up); Wallet.listeners.add(up); this.off = () => { a(); Wallet.listeners.delete(up); };
    this.render();
    if (onOnline) OnlineSession.last().then((m) => { if (m && this.root.isConnected) { this.last = m; this.render(); } });
  }

  say(t) {
    this.msg = t; this.render();
    clearTimeout(this.tm); this.tm = setTimeout(() => { this.msg = null; this.render(); }, 2600);
  }

  render() {
    const p = this.profile;
    const d = { ...Wallet.doc, name: p.name, photo: p.photo }, r = rankOf(d.rp), b = this.onHub ? badges() : {}, on = Social.friends.filter((f) => f.online).length;
    const up = this.onHub ? Wallet.claims.find((c) => c.kind === 'rank') : null;
    const nav = (k, t, ic, sub = '') => `<button class="lnav" data-act="hub:${k}">${icon(ic, 18)}<span>${t}</span>${sub ? `<em>${sub}</em>` : ''}${b[k] ? `<u>${b[k]}</u>` : ''}</button>`;
    this.root.innerHTML = `<div class="tbg dim35"></div><div class="lcontent">
      <div class="lhead"><div><div class="brand">YÜZBİRLİK</div><div class="brandsub">Okey · 101 · Batak</div></div><div class="sp"></div>
        <div class="chips solid">${coin(18)}<b>${Wallet.chips.toLocaleString('tr-TR')}</b>${this.onHub && Wallet.gift.ready ? `<button class="daily" data-act="hub:gorev">${icon('gift.fill', 12)}<span>Hediye</span></button>` : ''}</div>
        <button class="pcbtn lprof solid" data-act="${this.onHub ? 'hub:gorunum' : 'nick:'}" title="Profil">${face(d, 38)}<span class="rr1"><b>${esc(p.name)}</b><em>${esc(titleOf(d))}</em></span><span class="lrank">${badge(r.tier, 34)}<em>${r.name}</em></span></button></div>
      <div class="lcards">
        ${HERO}${SIDE}
      </div>
      ${this.onHub ? `<div class="lnavs">${nav('gorev', 'Görevler', 'checklist')}${nav('dost', 'Arkadaşlar', 'person.2.fill', on ? `${on}` : '')}${nav('sira', 'Sıralama', 'trophy.fill')}${nav('ist', 'İstatistik', 'chart.bar.fill')}${nav('basari', 'Başarılar', 'medal.fill')}</div>` : ''}
      ${this.last ? `<button class="retbar" data-act="return:">${icon('arrow.uturn.backward', 13)}<span>Yarım kalan masana dön</span></button>` : ''}
      ${this.msg ? `<div class="ltoast">${toast(this.msg)}</div>` : ''}</div>
      ${up ? `<div class="overlay rankup"><div class="dim"></div><div class="rucard"><div class="ruglow"></div>${badge(up.tier, 170)}<span>Yeni rütbe</span><b>${up.tier.name}</b><p>${up.tier.name} çerçevesi açıldı</p>${gameButton({ title: `${up.gold.toLocaleString('tr-TR')} altını al`, ic: 'gift.fill', primary: true, act: 'rankOk:' })}</div></div>` : ''}`;
  }

  destroy() { this.off?.(); this.root.remove(); }
}
