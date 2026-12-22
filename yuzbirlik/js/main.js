// Giriş noktası: sahneyi pencereye ölçekler (dikey ekranda yatay çevirir), lobi ↔ masa geçişi.
import { STAGE, stageInfo, Sound, SEATS } from './ui/base.js';
import { Lobby } from './ui/lobby.js';
import { ClassicTable } from './ui/classic.js';
import { Table101 } from './ui/table101.js';
import { Login } from './ui/login.js';
import { Tables } from './ui/tables.js';
import { OnlineWait } from './ui/online-wait.js';
import { Fullscreen } from './ui/fullscreen.js';
import { Auth } from './net/auth.js';
import { configured } from './net/config.js';

const stage = document.getElementById('stage');
stageInfo.el = stage;

function fit() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const rotated = vh > vw * 1.1;   // dikey telefon: yatay masa 90° döner
  const W = rotated ? vh : vw, H = rotated ? vw : vh;
  const s = Math.min(W / STAGE.W, H / STAGE.H);
  stageInfo.scale = s; stageInfo.rotated = rotated;
  stage.style.width = `${STAGE.W}px`; stage.style.height = `${STAGE.H}px`;
  const sw = STAGE.W * s, sh = STAGE.H * s;
  // zemin ve karartma sahnenin dışına, ekranın kenarına kadar uzar (kenarda siyah şerit kalmaz)
  stage.style.setProperty('--bx', `${Math.ceil((W - sw) / 2 / s) + 1}px`);
  stage.style.setProperty('--by', `${Math.ceil((H - sh) / 2 / s) + 1}px`);
  if (rotated) {
    stage.style.transform = `translate(${(vw + sh) / 2}px,${(vh - sw) / 2}px) rotate(90deg) scale(${s})`;
  } else {
    stage.style.transform = `translate(${(vw - sw) / 2}px,${(vh - sh) / 2}px) scale(${s})`;
  }
}
window.addEventListener('resize', fit);
fit();

// Profil: Firebase yapılandırılmışsa takma adla misafir hesap (online için), değilse yalnız bu tarayıcıda.
const localProfile = () => {
  try { const p = JSON.parse(localStorage.getItem('profil')); if (p?.name) return p; } catch { /* yok */ }
  return null;
};
let profile = null;
const fromAuth = () => ({ name: Auth.name, chips: Auth.profile?.chips ?? 10000, level: Auth.profile?.level ?? 1, guest: Auth.isGuest, photo: Auth.photo });
const online = configured();

async function signIn(nick) {
  if (online) {
    await Auth.signInGuest(nick);
    profile = fromAuth();
  } else {
    profile = { name: nick ?? `Misafir ${1000 + Math.floor(Math.random() * 9000)}`, chips: 10000, level: 1, guest: true };
    if (nick) localStorage.setItem('sonNick', nick);
  }
  localStorage.setItem('profil', JSON.stringify(profile));
}

let lobby = null, login = null;
function showLogin() {
  const done = () => { login.destroy(); login = null; Object.assign(SEATS[0], { photo: profile?.photo ?? null }); showLobby(); };
  const linked = online && Auth.user && !Auth.isGuest;
  login = new Login(stage, async (nick) => { await signIn(nick); done(); }, {
    onProvider: online ? async (kind) => { await Auth.signInWith(kind); profile = fromAuth(); done(); } : null,
    nick: linked ? Auth.name : null,
    account: linked ? { label: `${Auth.profile?.provider === 'facebook.com' ? 'Facebook' : 'Google'} hesabınla bağlısın`,
      onSignOut: async () => { await Auth.signOut(); profile = null; SEATS[0].photo = null; login.destroy(); showLogin(); } } : null,
  });
}
function showLobby() {
  if (inviteCode && online) { const c = inviteCode; inviteCode = null; showTables('okey101', c); return; }
  Fullscreen.exit();   // oyundan çıkınca pencereye dön
  lobby = new Lobby(stage, (m) => play(m), profile, online ? (m) => showTables(m) : null);
  lobby.onReturn = (m) => playOnline(m.mode, { kind: 'rejoin', id: m.id });
  lobby.onNickChange = () => { lobby.destroy(); lobby = null; showLogin(); };
}
/** Davet linki: …/?kod=ABC23 */
let inviteCode = new URLSearchParams(location.search).get('kod');
let tables = null;
function showTables(mode, code = '') {
  Fullscreen.exit();
  lobby?.destroy(); lobby = null;
  const close = () => { tables.destroy(); tables = null; };
  tables = new Tables(stage, mode, {
    onBack: () => { close(); showLobby(); },
    onSession: (o) => { close(); playOnline(mode, o); },
    onBots: (o) => { close(); play(mode, o, () => showTables(mode)); },
  }, { code });
}
function play(mode, opts = {}, after = showLobby) {
  Fullscreen.enter();   // ilk iş: tarayıcı yalnız tıklama anında izin verir
  lobby?.destroy(); lobby = null;
  Sound.unlock();
  const back = () => after();
  if (mode === 'classic') new ClassicTable(stage, back, null, opts);
  else new Table101(stage, back, null, opts);
}
function playOnline(mode, opts = {}) {
  Fullscreen.enter();
  lobby?.destroy(); lobby = null;
  Sound.unlock();
  const back = () => showTables(mode);
  new OnlineWait(stage, mode, opts, (session) => {
    if (session.mode === 'classic') new ClassicTable(stage, back, session);
    else new Table101(stage, back, session);
  }, back);
}

async function boot() {
  const q = new URLSearchParams(location.search).get('masa');
  if (online) {
    try { await Auth.start(); } catch (e) { console.warn(e); }
    if (Auth.user && Auth.profile) { profile = fromAuth(); SEATS[0].photo = profile.photo; }
  } else profile = localProfile();
  if (q === 'okey' || q === '101') {
    profile = profile ?? { name: 'Misafir', chips: 10000, level: 1, guest: true };
    play(q === 'okey' ? 'classic' : 'okey101'); return;
  }
  if (profile) showLobby(); else showLogin();
}
boot();
document.addEventListener('contextmenu', (e) => e.preventDefault());
