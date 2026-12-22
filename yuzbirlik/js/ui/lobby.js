// LobbyView.swift'in web karşılığı.
import { icon, esc, seatHue, Sound } from './base.js';
import { tileImg, playerCard, gameButton, toast } from './components.js';

const tile = (c, n) => `duz_${['kirmizi', 'sari', 'mavi', 'siyah'][c]}-${n}`;

function modeCard({ title, subtitle, detail, tiles, highlight = false, locked = false, mode }) {
  const art = locked ? `<span class="lockart">${icon('suit.spade.fill', 44)}</span>`
    : tiles.map((t, i) => `<div class="mtile" style="transform:translate(${(i - 1) * 34}px,${Math.abs(i - 1) * 6}px) rotate(${(i - 1) * 12}deg)">${tileImg(t, 46)}</div>`).join('');
  return `<div class="mcard glass strong ${highlight ? 'glow' : ''} ${locked ? 'locked' : ''}">
    <div class="mart">${art}</div>
    <div class="mtitles"><div class="mt">${esc(title)}</div><div class="ms">${esc(subtitle)}</div></div>
    <div class="md">${esc(detail)}</div>
    <div class="mbtn">${gameButton({ title: locked ? 'Yakında' : 'Online Oyna', ic: locked ? 'lock.fill' : 'globe', primary: !locked, enabled: !locked, act: `online:${mode}` })}</div>
    ${locked ? '<span class="mbot"> </span>' : `<button class="mbot" data-act="bots:${mode}">Botlarla pratik</button>`}</div>`;
}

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
      if (kind === 'nick') { this.onNickChange?.(); return; }
      if (kind === 'bots') this.onPlay(mode);
      if (kind === 'online') {
        if (this.onOnline) this.onOnline(mode);
        else this.say('Online masalar bu sürümde henüz açık değil; şimdilik botlarla pratik yap');
      }
    });
    this.render();
  }

  say(t) {
    this.msg = t; this.render();
    clearTimeout(this.tm); this.tm = setTimeout(() => { this.msg = null; this.render(); }, 2600);
  }

  render() {
    const p = this.profile;
    this.root.innerHTML = `<div class="tbg dim35"></div><div class="lcontent">
      <div class="lhead"><div><div class="brand">YÜZBİRLİK</div><div class="brandsub">Okey · 101 · Batak</div></div><div class="sp"></div>
        <div class="chips glass">${icon('circle.hexagongrid.circle.fill', 16, 'style="color:var(--gold)"')}<b>${p.chips.toLocaleString('tr-TR')}</b></div>
        <button class="pcbtn" data-act="nick:" title="Ad ve giriş">${playerCard({ name: p.name, detail: p.guest ? 'Misafir' : `Seviye ${p.level}`, initials: p.name.slice(0, 1), hue: seatHue(p.name), level: p.level, photo: p.photo })}</button></div>
      <div class="lcards">
        ${modeCard({ title: 'Okey', subtitle: 'Klasik · 4 kişi · 14 taş', detail: 'Perleri diz, 15. taşı at, bitir. 20 puandan geri sayım.', tiles: [tile(0, 7), tile(2, 7), tile(3, 7)], mode: 'classic' })}
        ${modeCard({ title: '101 Okey', subtitle: '101 ile aç · 7 el', detail: '101 sayı ya da 5 çiftle aç, masaya işle, en düşük puan kazanır.', tiles: [tile(1, 10), tile(1, 11), tile(1, 12)], highlight: true, mode: 'okey101' })}
        ${modeCard({ title: 'Batak', subtitle: 'Yakında', detail: 'İhaleli, eşli ve tekli batak sonraki sürümde.', tiles: [], locked: true, mode: 'batak' })}
      </div>
      <div class="lfoot">Online Oyna gerçek oyuncularla eşleştirir; boş koltuklar botla dolar</div>
      ${this.msg ? `<div class="ltoast">${toast(this.msg)}</div>` : ''}</div>`;
  }

  destroy() { this.root.remove(); }
}
