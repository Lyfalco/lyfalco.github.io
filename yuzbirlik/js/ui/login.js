// LoginView.swift'in web karşılığı: takma adla gir (şifre yok) ya da Google / Facebook.
import { esc, Sound, icon } from './base.js';
import { tileImg, gameButton } from './components.js';
import { cleanNick } from '../net/auth.js';

const G_LOGO = `<svg width="16" height="16" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.5 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.500-4.800 7.200l7.700 6C44.400 38 47 31.900 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 010-9.200l-8-6.200a24 24 0 000 21.600z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>`;
const F_LOGO = `<svg width="16" height="16" viewBox="0 0 24 24"><path fill="#fff" d="M24 12a12 12 0 10-13.900 11.900v-8.400H7.100V12h3V9.400c0-3 1.800-4.700 4.500-4.700 1.300 0 2.700.2 2.700.2v3h-1.500c-1.500 0-2 .9-2 1.900V12h3.400l-.5 3.500h-2.800v8.400A12 12 0 0024 12z"/></svg>`;

function errorText(code, kind) {
  const ad = kind === 'facebook' ? 'Facebook' : 'Google';
  switch (code) {
    case 'auth/popup-closed-by-user': case 'auth/cancelled-popup-request': case 'auth/user-cancelled': return '';
    case 'auth/popup-blocked': return 'Tarayıcı giriş penceresini engelledi. İzin verip tekrar dene.';
    case 'auth/operation-not-allowed': return `${ad} ile giriş henüz açılmadı.`;
    case 'auth/account-exists-with-different-credential': case 'auth/email-already-in-use': return 'Bu e-posta başka bir giriş yöntemiyle kayıtlı. Onunla gir.';
    default: return 'Giriş yapılamadı. Bağlantını kontrol edip tekrar dene.';
  }
}

export class Login {
  /** onProvider(kind): Google/Facebook; null ise düğmeler çizilmez. account: bağlı hesap { label, onSignOut } ya da null. */
  constructor(host, onNick, { onProvider = null, account = null, nick = null } = {}) {
    this.onNick = onNick;
    this.root = document.createElement('div');
    this.root.className = 'lobby login';
    host.appendChild(this.root);
    const last = nick ?? localStorage.getItem('sonNick') ?? '';
    const social = !onProvider || account ? '' : `<div class="lgor"><i></i><span>ya da</span><i></i></div>
        <div class="lgsoc"><button type="button" class="soc g" data-prov="google">${G_LOGO}<span>Google</span></button>
        <button type="button" class="soc f" data-prov="facebook">${F_LOGO}<span>Facebook</span></button></div>`;
    const tiles = [[0, 13], [2, 13], [3, 13], [1, 13]].map(([c, n], i) =>
      `<div class="ltile" style="transform:rotate(${i * 7 - 10}deg)">${tileImg(`duz_${['kirmizi', 'sari', 'mavi', 'siyah'][c]}-${n}`, 54)}</div>`).join('');
    this.root.innerHTML = `<div class="tbg dim35"></div><div class="lgwrap">
      <div class="lgleft"><div class="brand big">YÜZBİRLİK</div><div class="brandsub">Okey ve 101 Okey · gerçek oyuncularla</div><div class="ltiles">${tiles}</div></div>
      <form class="lgpanel glass strong" autocomplete="off">
        <div class="lgtitle">Takma adınla oyna</div>
        <label class="nick">${icon('person.fill', 13)}<input name="nick" maxlength="16" placeholder="Takma ad" value="${esc(last)}" spellcheck="false" autocapitalize="words"></label>
        <button class="gold-btn" type="submit">${icon('arrow.right.circle.fill', 15)}<span>Masaya otur</span></button>
        ${social}
        ${account ? `<div class="lgnote">${esc(account.label)}</div><button class="lglink" type="button" data-out>Çıkış yap</button>`
          : '<button class="lglink" type="button" data-anon>Adsız misafir olarak gir</button>'}
        <div class="lgerr"></div>
        <div class="lgnote">Çipler yalnız oyun içindir; satılamaz, paraya çevrilemez.</div>
      </form></div>`;
    const form = this.root.querySelector('form'), input = form.nick, btn = form.querySelector('.gold-btn');
    const upd = () => { btn.disabled = cleanNick(input.value).length < 2; };
    this.upd = upd;
    input.addEventListener('input', upd); upd();
    form.addEventListener('submit', (e) => {
      e.preventDefault(); Sound.unlock();
      const n = cleanNick(input.value);
      if (n.length >= 2) this.go(n);
    });
    this.root.querySelector('[data-anon]')?.addEventListener('click', () => { Sound.unlock(); this.go(null); });
    this.root.querySelector('[data-out]')?.addEventListener('click', () => account.onSignOut());
    this.root.querySelectorAll('[data-prov]').forEach((b) => b.addEventListener('click', () => { Sound.unlock(); this.run(() => onProvider(b.dataset.prov), b.dataset.prov); }));
  }

  go(nick) { return this.run(() => this.onNick(nick)); }

  async run(f, kind = null) {
    const err = this.root.querySelector('.lgerr');
    this.root.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    err.textContent = '';
    try { await f(); } catch (e) {
      console.warn(e);
      err.textContent = errorText(e?.code, kind);
      this.root.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      this.upd();
    }
  }

  destroy() { this.root.remove(); }
}
