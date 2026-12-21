// OnlineGameView.swift'in web karşılığı: masa ara → oyuncu bekle (8 sn sonra boşluklar botla dolar) → oyna.
import { esc, icon } from './base.js';
import { gameButton } from './components.js';
import { OnlineSession } from '../net/online.js';

export class OnlineWait {
  constructor(host, mode, onPlaying, onExit) {
    this.mode = mode; this.onPlaying = onPlaying; this.onExitCb = onExit;
    this.root = document.createElement('div');
    this.root.className = 'lobby owait';
    host.appendChild(this.root);
    this.root.addEventListener('click', (e) => {
      if (e.target.closest('[data-act="cancel"]')) { this.session.leave(); this.destroy(); this.onExitCb(); }
    });
    this.session = new OnlineSession(mode);
    this.session.onChange = () => {
      if (this.session.state === 'playing' && !this.started) {
        this.started = true; this.destroy(); this.onPlaying(this.session); return;
      }
      this.render();
    };
    this.render();
    this.session.start();
  }

  render() {
    if (this.started) return;
    const s = this.session;
    let body;
    if (s.state === 'failed') body = `<div class="owtitle">${esc(s.error ?? 'Bağlantı yok')}</div>`;
    else if (s.state === 'waiting') {
      const seats = s.seats.map((x, i) => {
        const on = x.uid || x.bot;
        return `<div class="owseat"><div class="owav ${on ? 'on' : ''}">${on ? esc(x.name.slice(0, 1)) : '?'}</div><span>${on ? (i === s.mySeat ? 'Sen' : esc(x.name)) : 'Boş'}</span></div>`;
      }).join('');
      body = `<div class="owtitle">Oyuncular bekleniyor</div><div class="owseats">${seats}</div>
        <div class="owsub">${s.waitingCount}/4 oyuncu · boş koltuklar birazdan botla dolacak</div><div class="spin"></div>`;
    } else body = '<div class="owtitle">Masa aranıyor…</div><div class="spin"></div>';
    this.root.innerHTML = `<div class="tbg dim35"></div><div class="owpanel glass strong">
      <div class="owmode">${this.mode === 'classic' ? 'OKEY · ONLINE' : '101 OKEY · ONLINE'}</div>${body}
      <div class="owbtn">${gameButton({ title: 'Vazgeç', ic: 'xmark', act: 'cancel' })}</div></div>`;
  }

  destroy() { this.root.remove(); }
}
