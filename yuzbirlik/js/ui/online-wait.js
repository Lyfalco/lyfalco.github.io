// OnlineGameView.swift'in web karşılığı: masa ara → oyuncu bekle (8 sn sonra boşluklar botla dolar) → oyna.
import { esc, icon } from './base.js';
import { gameButton } from './components.js';
import { OnlineSession } from '../net/online.js';

export class OnlineWait {
  constructor(host, mode, opts, onPlaying, onExit) {
    this.mode = mode; this.onPlaying = onPlaying; this.onExitCb = onExit;
    this.root = document.createElement('div');
    this.root.className = 'lobby owait';
    host.appendChild(this.root);
    this.root.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'cancel') { this.session.leave(); this.destroy(); this.onExitCb(); }
      if (a === 'start') this.session.fillAndStart();
      if (a === 'share') this.share();
    });
    this.session = new OnlineSession(mode, opts);
    this.session.onChange = () => {
      if (this.session.state === 'playing' && !this.started) {
        this.started = true; this.destroy(); this.onPlaying(this.session); return;
      }
      this.render();
    };
    this.render();
    this.session.start();
  }

  /** Davet: telefonda paylaş penceresi, bilgisayarda bağlantıyı kopyala. */
  async share() {
    const url = `${location.origin}${location.pathname}?kod=${this.session.code}`;
    const text = `Yüzbirlik'te masam hazır! Kod: ${this.session.code}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Yüzbirlik', text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); this.copied = true; this.render(); setTimeout(() => { this.copied = false; this.render(); }, 2000); }
    } catch { /* vazgeçildi */ }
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
      const note = s.code ? (s.isHost ? 'Kodu arkadaşlarına gönder; hazır olunca başlat' : 'Masa sahibi başlatınca oyun açılır') : `${s.waitingCount}/4 oyuncu · dolmazsa boş koltuklara bot oturur`;
      body = `${s.code ? `<div class="owcode">${esc(s.code)}</div>` : '<div class="owtitle">Oyuncular bekleniyor</div>'}<div class="owseats">${seats}</div>
        <div class="owsub">${note}</div>
        ${s.code || (s.isHost && s.wait > 8) ? `<div class="owrow">${s.code ? gameButton({ title: this.copied ? 'Kopyalandı' : 'Davet et', ic: 'square.and.arrow.up', act: 'share' }) : ''}
          ${s.isHost ? gameButton({ title: s.waitingCount < 4 ? 'Botlarla başlat' : 'Başlat', ic: 'bolt.fill', primary: true, act: 'start' }) : ''}</div>` : '<div class="spin"></div>'}`;
    } else body = '<div class="owtitle">Masa aranıyor…</div><div class="spin"></div>';
    this.root.innerHTML = `<div class="tbg dim35"></div><div class="owpanel glass strong">
      <div class="owmode">${s.mode === 'classic' ? 'OKEY' : '101 OKEY'}${s.state === 'waiting' ? ` · ${s.mode === 'classic' ? `${s.len} PUAN` : `${s.len} EL`} · ${s.stake ? `${s.stake.toLocaleString('tr-TR')} ÇİP` : 'ÜCRETSİZ'}` : ''}</div>${body}
      <div class="owbtn">${gameButton({ title: 'Vazgeç', ic: 'xmark', act: 'cancel' })}</div></div>`;
  }

  destroy() { this.root.remove(); }
}
