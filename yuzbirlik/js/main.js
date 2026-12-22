// Giriş noktası: sahneyi pencereye ölçekler (dikey ekranda yatay çevirir), lobi ↔ masa geçişi.
import { STAGE, stageInfo, Sound, SEATS } from './ui/base.js';
import { Lobby } from './ui/lobby.js';
import { ClassicTable } from './ui/classic.js';
import { Table101 } from './ui/table101.js';
import { Login } from './ui/login.js';
import { Hub } from './ui/hub.js';
import { InviteBanner } from './ui/invite-banner.js';
import { Social } from './net/social.js';
import { Wallet } from './net/wallet.js';
import { Rooms } from './ui/rooms.js';
import { Fullscreen } from './ui/fullscreen.js';
import { Auth } from './net/auth.js';
import { configured } from './net/config.js';
import { intro } from './ui/intro.js';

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
intro(stage);   // oyun arkada yüklenir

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
    profile = { name: nick ?? `Misafir ${1000 + Math.floor(Math.random() * 9000)}`, chips: 500, level: 1, guest: true };
    if (nick) localStorage.setItem('sonNick', nick);
  }
  localStorage.setItem('profil', JSON.stringify(profile));
}

let lobby = null, login = null, askedName = false;
function showLogin() {
  const done = () => { login.destroy(); login = null; Object.assign(SEATS[0], { photo: profile?.photo ?? null }); showLobby(); };
  login = new Login(stage, async (nick) => { await signIn(nick); done(); }, {
    onProvider: online ? async (kind) => { await Auth.signInWith(kind); profile = fromAuth(); done(); } : null,
  });
}
function showLobby() {
  if (inviteTable && online) { const t = inviteTable; inviteTable = null; showRooms(new URLSearchParams(location.search).get('oyun') === 'classic' ? 'classic' : 'okey101', { start: { kind: 'join', id: t } }); return; }
  if (inviteCode && online) { const c = inviteCode; inviteCode = null; showRooms('okey101', { code: c }); return; }
  Fullscreen.exit();   // oyundan çıkınca pencereye dön
  lobby = new Lobby(stage, (m) => play(m), profile, online ? (m) => showRooms(m) : null);
  lobby.onReturn = (m) => showRooms(m.mode, { start: { kind: 'rejoin', id: m.id } });
  lobby.onNickChange = () => { lobby.destroy(); lobby = null; showLogin(); };   // Firebase yokken ad değiştirme
  if (!online) return;
  lobby.onHub = (t) => showHub(t); lobby.render();
  banner ??= new InviteBanner(stage, () => !document.querySelector('.table') && !document.querySelector('.rooms [data-act="leave"]'), (t) => { hub?.destroy(); hub = null; showRooms(t.mode, { start: { kind: 'join', id: t.id } }); });
  if (Auth.needsName && !askedName) { askedName = true; showHub('gorunum'); }   // hesap ad vermediyse sor
}
let hub = null, banner = null;
function showHub(tab) {
  lobby?.destroy(); lobby = null;
  const leave = () => { hub.destroy(); hub = null; profile = fromAuth(); SEATS[0].photo = profile.photo; };
  hub = new Hub(stage, tab, {
    onBack: () => { leave(); showLobby(); },
    onSignOut: () => { hub.destroy(); hub = null; profile = null; SEATS[0].photo = null; showLogin(); },
    onJoin: (t) => { leave(); showRooms(t.mode, { start: { kind: 'join', id: t.id } }); },
  });
}
/** Davet linki: …/?kod=ABC23 ya da …/?masa-id=…&oyun=… */
let inviteCode = new URLSearchParams(location.search).get('kod'), inviteTable = new URLSearchParams(location.search).get('masa-id');
function showRooms(mode, opts = {}) {
  if (!opts.start) Fullscreen.exit();
  lobby?.destroy(); lobby = null;
  const again = () => showRooms(mode);
  const rooms = new Rooms(stage, mode, {
    onBack: () => { rooms.destroy(); showLobby(); },
    onBots: (o) => play(mode, o, again),
    onPlaying: (session) => (session.mode === 'classic' ? new ClassicTable(stage, again, session) : new Table101(stage, again, session)),
  }, opts);
}
function play(mode, opts = {}, after = showLobby) {
  Fullscreen.enter();   // ilk iş: tarayıcı yalnız tıklama anında izin verir
  lobby?.destroy(); lobby = null;
  Sound.unlock();
  const back = () => after();
  if (mode === 'classic') new ClassicTable(stage, back, null, opts);
  else new Table101(stage, back, null, opts);
}

/** Oturum değişince: arkadaşlar, eksik alanlar, üyelik hediyesi. */
function onAccount() {
  if (Social.uid === Auth.uid && !(!Auth.isGuest && Auth.profile && !Auth.profile.uye)) return;
  Social.start().catch((e) => console.warn('sosyal', e)); if (!Auth.uid || !Auth.profile) return;
  Auth.publish(); if (!Auth.isGuest && !Wallet.doc.uye) Wallet.add({ t: 'u' });
}
async function boot() {
  if (online) Auth.on(onAccount);
  const q = new URLSearchParams(location.search).get('masa');
  if (online) {
    try { await Auth.start(); } catch (e) { console.warn(e); }
    if (Auth.user && Auth.profile) { profile = fromAuth(); SEATS[0].photo = profile.photo; }
  } else profile = localProfile();
  if (q === 'okey' || q === '101') {
    profile = profile ?? { name: 'Misafir', chips: 500, level: 1, guest: true };
    play(q === 'okey' ? 'classic' : 'okey101'); return;
  }
  if (profile) showLobby(); else showLogin();
}
boot();
document.addEventListener('contextmenu', (e) => e.preventDefault());
