// LoginView.swift'in web karşılığı: takma adla gir (şifre yok).
import { esc, Sound, icon } from './base.js';
import { tileImg, gameButton } from './components.js';
import { cleanNick } from '../net/auth.js';

export class Login {
  constructor(host, onNick) {
    this.onNick = onNick;
    this.root = document.createElement('div');
    this.root.className = 'lobby login';
    host.appendChild(this.root);
    const last = localStorage.getItem('sonNick') ?? '';
    const tiles = [[0, 13], [2, 13], [3, 13], [1, 13]].map(([c, n], i) =>
      `<div class="ltile" style="transform:rotate(${i * 7 - 10}deg)">${tileImg(`duz_${['kirmizi', 'sari', 'mavi', 'siyah'][c]}-${n}`, 54)}</div>`).join('');
    this.root.innerHTML = `<div class="tbg dim35"></div><div class="lgwrap">
      <div class="lgleft"><div class="brand big">YÜZBİRLİK</div><div class="brandsub">Okey ve 101 Okey · gerçek oyuncularla</div><div class="ltiles">${tiles}</div></div>
      <form class="lgpanel glass strong" autocomplete="off">
        <div class="lgtitle">Takma adınla oyna</div>
        <label class="nick">${icon('person.fill', 13)}<input name="nick" maxlength="16" placeholder="Takma ad" value="${esc(last)}" spellcheck="false" autocapitalize="words"></label>
        <button class="gold-btn" type="submit">${icon('arrow.right.circle.fill', 15)}<span>Masaya otur</span></button>
        <button class="lglink" type="button" data-anon>Adsız misafir olarak gir</button>
        <div class="lgerr"></div>
        <div class="lgnote">Çipler yalnız oyun içindir; satılamaz, paraya çevrilemez.</div>
      </form></div>`;
    const form = this.root.querySelector('form'), input = form.nick, btn = form.querySelector('.gold-btn');
    const upd = () => { btn.disabled = cleanNick(input.value).length < 2; };
    input.addEventListener('input', upd); upd();
    form.addEventListener('submit', (e) => {
      e.preventDefault(); Sound.unlock();
      const n = cleanNick(input.value);
      if (n.length >= 2) this.go(n);
    });
    this.root.querySelector('[data-anon]').addEventListener('click', () => { Sound.unlock(); this.go(null); });
  }

  async go(nick) {
    const err = this.root.querySelector('.lgerr');
    this.root.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    err.textContent = '';
    try { await this.onNick(nick); } catch (e) {
      console.warn(e);
      err.textContent = 'Giriş yapılamadı. Bağlantını kontrol edip tekrar dene.';
      this.root.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    }
  }

  destroy() { this.root.remove(); }
}
