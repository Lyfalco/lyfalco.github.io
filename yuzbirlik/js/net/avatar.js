// Oyuncu görseli (iOS Services/Avatar.swift): hazır avatar ("avatar:kedi") ya da Google/Facebook profil fotoğrafı.
export const AVATARS = [['kedi', 'Kedi'], ['aslan', 'Aslan'], ['tilki', 'Tilki'], ['panda', 'Panda'], ['baykus', 'Baykuş'], ['kurt', 'Kurt'], ['ayi', 'Ayı'],
  ['kartal', 'Kartal'], ['tekboynuz', 'Tek boynuz'], ['kaplan', 'Kaplan'], ['penguen', 'Penguen']];
/** Başka oyuncudan gelen adres yalnız bu sunuculardansa açılır. */
const HOSTS = ['googleusercontent.com', 'fbcdn.net', 'fbsbx.com'];

export const avatarKey = (s) => (typeof s === 'string' && s.startsWith('avatar:') && AVATARS.some((a) => a[0] === s.slice(7)) ? s.slice(7) : null);
export function avatarUrl(s) {
  try { const u = new URL(s); return u.protocol === 'https:' && HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)) ? s : null; } catch { return null; }
}
export const cleanPhoto = (s) => (avatarKey(s) || avatarUrl(s) ? s : null);
/** Botun avatarı adından gelir (iki istemcide aynı). */
export function botKey(name) { let a = 0; for (const ch of name) a = (a * 11 + ch.codePointAt(0)) % 1013; return AVATARS[a % AVATARS.length][0]; }
