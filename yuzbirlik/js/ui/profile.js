// Profil penceresi (iOS ProfileView.swift): avatar, ad, hesap bağlama.
import { esc, icon, seatHue, Sound } from './base.js';
import { avatar, gameButton, panel } from './components.js';
import { Auth, cleanNick } from '../net/auth.js';
import { AVATARS, avatarKey } from '../net/avatar.js';
import { socialButtons, errorText } from './login.js';

const PROV = { 'google.com': 'Google', 'facebook.com': 'Facebook', 'apple.com': 'Apple' };

export class Profile {
  /** onClose(): lobi yenilenir; onSignOut(): giriş ekranı. */
  constructor(host, { onClose, onSignOut }) {
    this.onClose = onClose; this.err = ''; this.nick = Auth.needsName ? '' : Auth.name;
    this.root = document.createElement('div');
    this.root.className = 'lobby profile';
    host.appendChild(this.root);
    this.root.addEventListener('input', (e) => { this.nick = e.target.value; this.root.querySelector('[data-act="save"]').disabled = cleanNick(this.nick).length < 2; });
    this.root.addEventListener('submit', (e) => { e.preventDefault(); this.close(); });
    this.root.addEventListener('click', async (e) => {
      const p = e.target.closest('[data-prov]'), a = e.target.closest('[data-act]');
      if (p) {
        Sound.unlock(); this.err = '';
        try { await Auth.signInWith(p.dataset.prov); this.nick = Auth.name; } catch (x) { console.warn(x); this.err = errorText(x?.code, p.dataset.prov); }
        this.render(); return;
      }
      if (!a || a.disabled) return;
      switch (a.dataset.act) {
        case 'panelClose': case 'save': this.close(); break;
        case 'avatar': await Auth.chooseAvatar(a.dataset.k || null); this.render(); break;
        case 'out': this.sure = true; this.render(); break;
        case 'outYes': await Auth.signOut(); this.destroy(); onSignOut(); break;
      }
    });
    this.render();
  }

  async close() {
    const n = cleanNick(this.nick);
    if (n.length >= 2 && n !== Auth.name) { try { await Auth.rename(Auth.uid, n); localStorage.setItem('sonNick', n); } catch { /* bağlantı yok */ } }
    this.destroy(); this.onClose();
  }

  render() {
    const k = avatarKey(Auth.photo), hue = seatHue(Auth.name);
    const pick = (key, label, photo) => `<button data-act="avatar" data-k="${key}" class="${(k ?? '') === key ? 'on' : ''}" aria-label="${label}" title="${label}">${avatar({ name: Auth.name, hue: key ? seatHue(key) : hue, photo, size: 48 })}</button>`;
    this.root.innerHTML = panel(Auth.needsName ? 'Adını seç' : 'Profil', `<div class="prof"><form class="profl">${avatar({ name: Auth.name, hue, photo: Auth.photo, size: 84 })}
        <label class="nick"><input name="nick" maxlength="16" placeholder="Takma ad" value="${esc(this.nick)}" spellcheck="false" autocomplete="off" autocapitalize="words"></label>
        ${gameButton({ title: 'Kaydet', ic: 'checkmark.seal.fill', primary: true, enabled: cleanNick(this.nick).length >= 2, act: 'save', extra: 'type="button"' })}</form>
      <div class="profr"><span class="plbl">Avatarın · masada herkes görür</span>
        <div class="pgrid">${pick('', Auth.accountPhoto ? 'Hesap fotoğrafım' : 'Baş harf', Auth.accountPhoto)}${AVATARS.map(([key, t]) => pick(key, t, `avatar:${key}`)).join('')}</div>
        ${Auth.isGuest ? `<span class="plbl">Hesabını bağla · altınların kaybolmaz</span>${socialButtons()}`
          : `<div class="pacc"><span>${PROV[Auth.profile?.provider] ?? 'Oyun'} hesabınla bağlısın</span><button data-act="${this.sure ? 'outYes' : 'out'}">${this.sure ? 'Emin misin? Çık' : 'Çıkış yap'}</button></div>`}
        <div class="lgerr">${esc(this.err)}</div></div></div>`, 'wide prof');
  }

  destroy() { this.root.remove(); }
}
