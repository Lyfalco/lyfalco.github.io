// AuthService.swift'in web karşılığı: takma adla misafir (anonim), Google ve Facebook girişi; Firestore users/{uid} profili.
import { fb } from './fb.js';
import { avatarKey, avatarUrl } from './avatar.js';
import { GUEST_MAX, MEMBER_START } from './progress.js';

export const cleanNick = (s) => String(s ?? '').trim().split(/\s+/).join(' ').slice(0, 16);

/** Hesaptaki ilk ad (Ayşe Nur Yılmaz → Ayşe). */
const firstName = (u, pid) => ((pid && u.providerData.find((d) => d.providerId === pid)?.displayName) || u.displayName || u.providerData[0]?.displayName || '').trim().split(/\s+/)[0] ?? '';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 6 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
const isDefault = (n) => /^Misafir \d{4}$/.test(n ?? '');

class AuthState {
  constructor() { this.user = null; this.profile = null; this.listeners = new Set(); this.started = false; }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  emit() { for (const f of this.listeners) f(this); }
  get uid() { return this.user?.uid ?? null; }
  get name() { return this.profile?.name ?? 'Oyuncu'; }
  get isGuest() { return this.user?.isAnonymous ?? true; }
  /** Google / Facebook hesabındaki fotoğraf. */
  get accountPhoto() {
    const all = [localStorage.getItem(`foto-${this.uid}`), this.user?.photoURL, ...(this.user?.providerData ?? []).map((d) => d.photoURL)];
    return all.find((u) => avatarUrl(u))?.replace('=s96-c', '=s192-c') ?? null;
  }
  /** Masada herkese görünen avatar: seçtiğin hazır avatar, yoksa hesabının fotoğrafı. */
  get photo() { const u = this.user?.photoURL; return avatarKey(u) ? u : this.accountPhoto; }
  /** Hazır avatar seç; null: hesap fotoğrafı ya da baş harf. Firebase hesabında durur, her cihazda aynı. */
  async chooseAvatar(key) {
    const { A, auth } = await fb();
    try { await A.updateProfile(auth.currentUser, { photoURL: key ? `avatar:${key}` : (this.accountPhoto ?? '') }); } catch (e) { console.warn(e); }
    this.user = auth.currentUser; this.emit(); await this.publish();
  }
  /** Hesapla girdi ama adı gelmedi: "Misafir 1234" kaldı. */
  get needsName() { return !this.isGuest && isDefault(this.name); }

  /** Firebase oturumunu dinle (sayfa yenilense de misafir hesabı korunur). */
  async start() {
    if (this.started) return; this.started = true;
    const { A, auth } = await fb();
    await new Promise((res) => {
      A.onAuthStateChanged(auth, async (u) => {
        const p = u ? await this.loadProfile(u) : null;
        this.user = u; this.profile = p;
        this.watchProfile(u);
        this.emit(); res();
      });
    });
  }

  /** Ana hesabı canlı dinle: başka cihazda değişen altın hemen burada da görünür. */
  async watchProfile(u) {
    this.unwatch?.(); this.unwatch = null;
    if (!u) return;
    const { F, fs } = await fb();
    if (this.user?.uid !== u.uid) return;
    this.unwatch?.();
    this.unwatch = F.onSnapshot(F.doc(fs, 'users', u.uid), (s) => {
      if (!s.exists() || s.metadata.hasPendingWrites || this.user?.uid !== u.uid) return;
      if (this.holdProfile) { this.heldProfile = s.data(); return; }   // cüzdan yazarken bekle
      this.applyProfile(s.data());
    }, () => {});
  }

  applyProfile(d) {
    const o = this.profile, same = o && ['name', 'chips', 'games', 'wins', 'rp', 'frame', 'title', 'bg'].every((k) => (o[k] ?? 0) === (d[k] ?? 0));
    this.profile = { ...o, ...d };
    if (!same) this.emit();
    // ekrandaki altın göstergesi (lobi, masalar) yerinde güncellenir
    if (!same) import('./wallet.js').then(({ Wallet }) => { for (const b of document.querySelectorAll('.chips > b')) b.textContent = Wallet.chips.toLocaleString('tr-TR'); });
  }

  async loadProfile(u) {
    const { F, fs } = await fb();
    const ref = F.doc(fs, 'users', u.uid);
    try {
      const s = await F.getDoc(ref);
      if (s.exists()) {
        const d = s.data(), n = u.isAnonymous ? '' : cleanNick(firstName(u));
        if (isDefault(d.name) && n) { d.name = n; F.setDoc(ref, { name: n }, { merge: true }).catch(() => {}); }   // hesaptaki adı yaz
        return d;
      }
    } catch { /* yeni */ }
    const first = u.isAnonymous ? '' : cleanNick(firstName(u));
    const p = { name: this.pendingNick ?? (first || null) ?? `Misafir ${1000 + Math.floor(Math.random() * 9000)}`, chips: u.isAnonymous ? GUEST_MAX : MEMBER_START, level: 1,
      provider: u.isAnonymous ? 'guest' : (u.providerData[0]?.providerId ?? 'other'), code: newCode(), ...(u.isAnonymous ? {} : { uye: true }) };
    try { await F.setDoc(ref, p); } catch { /* kural reddi: yine de yerelde kullan */ }
    return p;
  }

  async signInGuest(nick) {
    const n = cleanNick(nick);
    this.pendingNick = n.length >= 2 ? n : null;
    if (this.pendingNick) localStorage.setItem('sonNick', this.pendingNick);
    const { A, auth } = await fb();
    const r = auth.currentUser ?? (await A.signInAnonymously(auth)).user;
    for (let i = 0; i < 30 && !this.profile; i++) await new Promise((x) => setTimeout(x, 100));
    if (this.pendingNick && this.profile?.name !== this.pendingNick) await this.rename(r.uid, this.pendingNick);
    this.emit();
  }

  /**
   * Google ya da Facebook. Misafir hesabı varsa ona bağlanır (altınlar kaybolmaz); o hesap zaten varsa ona geçilir.
   * Açılır pencere tıklamayla aynı anda açılmalı: Firebase sayfa açılışında yüklenmiş olur (start).
   */
  async signInWith(kind) {
    const { A, auth } = await fb();
    const P = kind === 'facebook' ? A.FacebookAuthProvider : A.GoogleAuthProvider;
    const provider = new P();
    if (kind === 'google') provider.setCustomParameters({ prompt: 'select_account' });
    this.pendingNick = null;
    let r, wasGuest = false;
    const cur = auth.currentUser;
    if (cur?.isAnonymous) {
      wasGuest = true;
      try { r = await A.linkWithPopup(cur, provider); } catch (e) {
        const cred = e.code === 'auth/credential-already-in-use' ? P.credentialFromError(e) : null;
        if (!cred) throw e;
        r = await A.signInWithCredential(auth, cred); wasGuest = false;
      }
    } else r = await A.signInWithPopup(auth, provider);
    const u = r.user;
    for (let i = 0; i < 50 && !(this.profile && this.user?.uid === u.uid); i++) await new Promise((x) => setTimeout(x, 100));
    this.user = u;
    await u.getIdToken(true);   // misafirlikten çıkan hesap: kurallar yeni türü görsün
    await this.savePhoto(kind, u, P.credentialFromResult(r)?.accessToken);
    // misafirken bağlandı ya da profil hâlâ misafir adıyla: hesabın ilk adını yaz
    const name = cleanNick(firstName(u, `${kind}.com`));
    if (name && (wasGuest || this.profile?.provider === 'guest' || isDefault(this.name))) await this.rename(u.uid, name, `${kind}.com`);
    this.emit();
  }

  async savePhoto(kind, u, token) {
    let url = u.providerData.find((d) => d.providerId === `${kind}.com`)?.photoURL ?? u.photoURL;
    if (kind === 'facebook' && token) {
      try {   // Facebook'un sabit adresi jetonsuz boş resim verir; gerçek adresi sor
        const j = await (await fetch(`https://graph.facebook.com/me/picture?redirect=0&width=160&height=160&access_token=${encodeURIComponent(token)}`)).json();
        if (j?.data?.url && !j.data.is_silhouette) url = j.data.url;
      } catch { /* adı ve baş harfi kalır */ }
    }
    if (url) localStorage.setItem(`foto-${u.uid}`, url);
  }

  /** Görünüm ve herkese açık alanlar: çerçeve, unvan, kart rengi, fotoğraf, arkadaş kodu. */
  async look(v) {
    if (!this.uid || !this.profile) return;
    Object.assign(this.profile, v); this.profile = { ...this.profile }; this.emit();
    const { F, fs } = await fb();
    try { await F.updateDoc(F.doc(fs, 'users', this.uid), v); } catch (e) { console.warn('görünüm', e.code); }
  }
  /** Girişten sonra eksik herkese açık alanları tamamla (eski hesaplar). */
  async publish() {
    const p = this.profile, v = {}; if (!p) return;
    if (!p.code) v.code = newCode();
    if ((this.photo ?? '') !== (p.photo ?? '')) v.photo = this.photo ?? '';
    if (Object.keys(v).length) await this.look(v);
  }

  async rename(uid, name, provider = this.profile?.provider ?? 'guest') {
    const { F, fs } = await fb();
    await F.setDoc(F.doc(fs, 'users', uid), { name, provider }, { merge: true });
    if (this.profile) { this.profile.name = name; this.profile.provider = provider; }
  }

  async signOut() { const { A, auth } = await fb(); await A.signOut(auth); }
}

export const Auth = new AuthState();
