// AuthService.swift'in web karşılığı: takma adla misafir (anonim) giriş, Firestore users/{uid} profili.
import { fb } from './fb.js';

export const cleanNick = (s) => String(s ?? '').trim().split(/\s+/).join(' ').slice(0, 16);

class AuthState {
  constructor() { this.user = null; this.profile = null; this.listeners = new Set(); this.started = false; }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  emit() { for (const f of this.listeners) f(this); }
  get uid() { return this.user?.uid ?? null; }
  get name() { return this.profile?.name ?? 'Oyuncu'; }

  /** Firebase oturumunu dinle (sayfa yenilense de misafir hesabı korunur). */
  async start() {
    if (this.started) return; this.started = true;
    const { A, auth } = await fb();
    await new Promise((res) => {
      A.onAuthStateChanged(auth, async (u) => {
        this.user = u;
        this.profile = u ? await this.loadProfile(u) : null;
        this.emit(); res();
      });
    });
  }

  async loadProfile(u) {
    const { F, fs } = await fb();
    const ref = F.doc(fs, 'users', u.uid);
    try {
      const s = await F.getDoc(ref);
      if (s.exists()) return s.data();
    } catch { /* yeni */ }
    const p = { name: this.pendingNick ?? `Misafir ${1000 + Math.floor(Math.random() * 9000)}`, chips: 10000, level: 1,
      provider: u.isAnonymous ? 'guest' : (u.providerData[0]?.providerId ?? 'other') };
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

  async rename(uid, name) {
    const { F, fs } = await fb();
    await F.setDoc(F.doc(fs, 'users', uid), { name, provider: this.profile?.provider ?? 'guest' }, { merge: true });
    if (this.profile) this.profile.name = name;
  }

  async signOut() { const { A, auth } = await fb(); await A.signOut(auth); }
}

export const Auth = new AuthState();
