// Gelen masa daveti: üstte iner, "Katıl" doğrudan masaya oturtur (iOS InviteBanner). Oyun sırasında bekletilir.
import { esc, seatHue, Sound, haptic } from './base.js';
import { avatar, coin, gameButton } from './components.js';
import { Social } from '../net/social.js';

export class InviteBanner {
  /** can(): şu an gösterilebilir mi; onJoin({ table, mode }) */
  constructor(host, can, onJoin) {
    this.can = can; this.el = document.createElement('div'); this.el.className = 'invban'; host.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]')?.dataset.act, c = this.call; if (!a || !c) return;
      Social.dismiss(c.from); if (a === 'join') { Sound.unlock(); onJoin({ id: c.table, mode: c.mode }); }
    });
    Social.on(() => this.render()); setInterval(() => this.render(), 3000);
  }
  render() {
    const c = this.can() ? Social.calls[0] ?? null : null, key = c ? c.from + c.t : '';
    if (key === this.key) return;
    this.key = key; this.call = c; this.el.classList.toggle('on', !!c);
    if (!c) return;
    Sound.tile(); haptic(20);
    this.el.innerHTML = `${avatar({ name: c.name, hue: seatHue(c.name), photo: c.photo, size: 38 })}<span class="rr1"><b>${esc(c.name)} masasına çağırıyor</b><em>${c.mode === 'classic' ? `Okey · ${c.len} puan` : `101 · ${c.len} el`} · ${c.stake ? `${coin(13)} ${Number(c.stake).toLocaleString('tr-TR')}` : 'ücretsiz'}</em></span>
      ${gameButton({ title: 'Katıl', ic: 'arrow.right', primary: true, act: 'join' })}${gameButton({ title: 'Sonra', ic: 'xmark', act: 'later' })}`;
  }
}
