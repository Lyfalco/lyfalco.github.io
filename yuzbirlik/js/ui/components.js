// Components.swift / ClassicTable.swift parçalarının web karşılığı (HTML dizgisi üretir).
import { ART, seatHue, img, icon, esc, hsb, Sound } from './base.js';
import { Fullscreen } from './fullscreen.js';
import { flatImageName, faceTitle } from '../engine/core.js';
import { avatarKey, avatarUrl, botKey } from '../net/avatar.js';

export const coin = (w = 16) => `<img class="coin" src="${img('altin')}" style="width:${w}px;height:${w}px" alt="" draggable="false">`;
export const tileImg = (name, w, extra = '') => `<img class="tile" src="${img(name)}" style="width:${w}px" draggable="false" alt="" ${extra}>`;

/** Adın yanında bot işareti. */
export const BOT_ICON = `<img class="boti" src="${ART}avatar_robot.png" alt="bot" draggable="false">`;
/** photo: "avatar:kedi" ya da hesap fotoğrafının adresi; bot: adından seçilen hazır avatar. */
export function avatar({ name = '', initials = name.slice(0, 1).toLocaleUpperCase('tr'), hue, level, active, turnStart, turnSeconds = 0, size = 40, photo = null, bot = false, frame = null }) {
  const key = bot ? botKey(name || initials) : avatarKey(photo), url = key ? null : avatarUrl(photo);
  if (key && !bot) hue = seatHue(key);   // hazır avatarın zemini her yerde aynı
  const elapsed = (Date.now() - turnStart) / 1000;
  // süre yoksa (botlarla) halka dolu durur
  const ring = active ? `<svg class="ring" viewBox="0 0 46 46"><circle cx="23" cy="23" r="21.5" pathLength="100"
      style="${turnSeconds ? `animation-duration:${turnSeconds}s;animation-delay:${-elapsed}s` : 'animation:none'}"/></svg>` : '';
  return `<div class="avatar ${frame ? 'framed' : ''}" style="width:${size}px;height:${size}px;background:linear-gradient(135deg,${hsb(hue, 0.5, 0.9)},${hsb(hue, 0.75, 0.45)})">
    ${key ? `<img class="animal" src="${img(`avatar_${key}`)}" alt="" draggable="false">` : `<span style="font-size:${size * 0.42}px">${esc(initials)}</span>`}${url ? `<img class="photo" src="${esc(url)}" alt="" referrerpolicy="no-referrer" draggable="false" onerror="this.remove()">` : ''}${frame ? `<img class="frame" src="${ART}cerceve-${frame}.webp" alt="" draggable="false">` : ''}${ring}
    ${level != null ? `<b class="lvl">${level}</b>` : ''}</div>`;
}

export function playerCard({ name, detail, initials, hue, level, vertical = false, active = false, badge = null, turnStart = Date.now(), turnSeconds = 0, attrs = '', photo = null, bot = false, frame = null, say = null, below = false, bare = false, size = 40, badgeHTML = null }) {
  // bare: masada kutusuz oyuncu (avatar, ad, puan); seviye rozeti yalnız lobide
  return `<div class="pcard ${bare ? 'bare' : 'glass'} ${say ? 'talk' : ''} ${vertical ? 'v' : 'h'} ${active ? 'glow' : ''}" ${attrs}>
    ${say ? `<div class="saybub ${below ? 'below' : ''} ${EMOJI[say] ? 'emo' : ''}">${emojiImg(say, 34)}</div>` : ''}${avatar({ name, initials, hue, level, active, turnStart, turnSeconds, photo, bot, size, frame })}
    <div class="ptext"><div class="pname">${bot ? BOT_ICON : ''}${esc(name)}</div><div class="pdetail">${esc(detail)}</div>
    ${badge ? `<div class="pbadge">${esc(badge)}</div>` : ''}</div>${badgeHTML ?? ''}</div>`;
}

export function discardSlot({ tile, count, active = false, attrs = '', pile = null }) {
  const inner = tile ? `<div class="dtile">${count > 1 ? `<img class="tile under" src="${img(flatImageName(tile))}" draggable="false" alt="">` : ''}
      <img class="tile top" src="${img(flatImageName(tile))}" draggable="false" alt=""></div>` : '';
  return `<div class="dslot ${active ? 'active' : ''}" ${attrs}>${inner}${count > 1 ? `<b class="dcount" ${pile !== null ? `data-act="pile" data-p="${pile}"` : ''}>${count}</b>` : ''}</div>`;
}

/** Katlı deste (kutu yok; çekme sırası sendeyse altta nefes alan altın parıltı). */
export function deckStack({ count, width = 40, active = false, badge = false }) {
  const layers = count === 0 ? 0 : Math.min(5, Math.max(2, Math.floor(count / 10) + 1));
  const step = Math.max(2.2, width * 0.09);
  const r = width * 0.16;
  let s = '';
  if (count === 0) s += `<div class="deck-empty" style="width:${width}px;height:${width * 1.34}px;border-radius:${r}px"></div>`;
  for (let i = 0; i < layers; i++) {
    const top = i === layers - 1;
    s += `<div class="deck-layer" style="width:${width}px;border-radius:${r}px;transform:translate(${i * step * 0.12}px,${-i * step}px);
      filter:brightness(${top ? 1 : 1 - 0.06 * (layers - 1 - i)}) drop-shadow(0 ${i === 0 ? 3 : 0.6}px ${i === 0 ? 4 : 0.6}px rgba(0,0,0,${i === 0 ? 0.55 : 0.12}));z-index:${i}">
      <img src="${img('duz_arka')}" draggable="false" alt="">
      <i style="border-radius:${r}px;border-color:rgba(107,87,56,${top ? 0.35 : 0.55})"></i>
      ${top ? `<u style="inset:${width * 0.16}px;border-radius:${r * 0.7}px"></u>` : ''}</div>`;
  }
  const pad = Math.max(0, layers - 1) * step;
  return `<div class="deck ${active ? 'active' : ''}" style="width:${width}px;padding-top:${pad}px;--w:${width}px">
    ${active ? `<div class="deck-glow" style="width:${width * 1.5}px;height:${width * 0.5}px;filter:blur(${width * 0.35}px);bottom:${-width * 0.37}px"></div>` : ''}
    <div class="deck-stack" style="height:${width * 1.34}px">${s}</div>
    ${badge && count > 0 ? `<b class="deck-badge">${count}</b>` : ''}</div>`;
}

export function okeyTile(face, width = 40) {
  return `<div class="okeytile" style="width:${width}px">${tileImg(`duz_${['kirmizi', 'sari', 'mavi', 'siyah'][face.color]}-${face.number}`, width)}</div>`;
}

export function gameButton({ title, ic, primary = false, enabled = true, badge = null, act, extra = '' }) {
  return `<button class="gbtn ${primary ? 'primary' : ''}" ${enabled ? '' : 'disabled'} data-act="${act}" ${extra}>
    <span class="gic">${icon(ic, 12)}</span><span class="gtitle">${esc(title)}</span>
    ${badge != null ? `<b class="gbadge">${esc(badge)}</b>` : ''}</button>`;
}

export function sortControl() {
  return `<div class="sortc"><div class="sortlbl">DİZ</div><div class="sortseg glassline">
    <button data-act="sortSeries">${icon('arrow.right.to.line', 10)}<span>Seri</span></button><i></i>
    <button data-act="sortPairs">${icon('square.on.square', 10)}<span>Çift</span></button></div></div>`;
}

export const roundIcon = (name, act) => `<button class="roundicon glass" data-act="${act}">${icon(name, 13)}</button>`;

/** Masada üst sağ: yalnız mesaj ve menü; ses, müzik, tam ekran ve masa rengi menüde. */
export function soundToggles() {
  const fs = Fullscreen.supported ? `<button class="rtoggle" data-act="fullscreen" aria-label="${Fullscreen.on ? 'Tam ekrandan çık' : 'Tam ekran'}">${icon(Fullscreen.on ? 'arrow.down.right.and.arrow.up.left' : 'arrow.up.left.and.arrow.down.right', 14)}</button>` : '';
  return `<div class="toggles">${fs}
    <button class="rtoggle" data-act="music" aria-label="${Sound.musicOn ? 'Müziği kapat' : 'Müziği aç'}">${icon(Sound.musicOn ? 'music.note' : 'music.note.slash', 15)}</button>
    <button class="rtoggle" data-act="effects" aria-label="${Sound.effectsOn ? 'Sesi kapat' : 'Sesi aç'}">${icon(Sound.effectsOn ? 'speaker.wave.2.fill' : 'speaker.slash.fill', 15)}</button></div>`;
}

export function statusPill(text, mine) {
  return `<div class="spill ${mine ? 'mine' : ''}">${icon(mine ? 'hand.tap.fill' : 'hourglass', 12)}<span>${esc(text)}</span></div>`;
}

export function toast(text, warning = false, lead = null) {
  return `<div class="toast glass strong">${lead ?? icon(warning ? 'exclamationmark.triangle.fill' : 'info.circle.fill', 14, `style="color:${warning ? 'orange' : 'var(--gold)'}"`)}<span>${esc(text)}</span></div>`;
}

export function consoleColumn(title, content, footer, gold = false) {
  return `<div class="ccol"><div class="ctitle ${gold ? 'gold' : ''}">${title}</div><div class="ccontent">${content}</div><div class="cfoot">${footer}</div></div>`;
}
export const consoleDivider = (h = 88) => `<div class="cdiv" style="height:${h}px"></div>`;

export function confirmCard(a) {
  return `<div class="overlay confirm"><div class="dim" data-act="askCancel"></div>
    <div class="ccard glass strong">${tileImg(flatImageName(a.tile), 48, 'style="filter:drop-shadow(0 2px 4px rgba(0,0,0,.4))"')}
      <div class="cbody"><div class="ctitle2">${icon(a.icon, 16, `style="color:${a.danger !== false ? 'rgb(255,115,102)' : 'var(--gold)'}"`)}<span>${esc(a.title)}</span></div>
      <div class="cmsg">${esc(a.message)}</div>
      <div class="cbtns">${gameButton({ title: 'Vazgeç', ic: 'xmark', act: 'askCancel' })}${gameButton({ title: a.confirm, ic: 'arrow.up.forward', primary: true, act: 'askConfirm' })}</div></div></div></div>`;
}

/** Yatık taş. Okey altın çerçeve ve "OKEY" etiketiyle belli olur (Swift FlatTile). */
export const flatTile = (name, w, okey, style = '') => `<i class="rtile ${okey ? 'okey' : ''}" style="--w:${w}px;${style}"><img src="${img(name)}" draggable="false" alt=""></i>`;

/** El sonu tablosu. rows: { name, me, win, groups (perler, sonra artanlar), tags, hand, total }; ctx: OkeyContext; finish: bitiş taşı; history: [[4 sayı]]; chips: "+2.000 çip" gibi ya da null. */
export function resultSheet({ title, subtitle, rows, columns, button, history = [], names = [], showHistory = false, chips = null, histTitle = '', ctx, finish = null }) {
  // Taşlar satıra sığan en büyük boyda (en çok 34).
  const tiles = (gs) => {
    const n = gs.reduce((a, g) => a + g.length, 0);
    if (!n) return '<em>elinde taş kalmadı</em>';
    const gap = n > 16 ? 6 : 9, w = Math.min(34, (524 - gap * (gs.length - 1) - (n - gs.length)) / n);
    return gs.map((g) => `<span style="margin-right:${gap}px">${g.map((t) => flatTile(flatImageName(t), w, ctx.isWild(t))).join('')}</span>`).join('');
  };
  const legend = (label, name, gold) => `<span class="rleg">${label}${flatTile(name, 20, gold)}</span>`;
  const ok = ctx.okey;
  const body = showHistory
    ? `<div class="rhist"><div class="rhrow head"><span>${esc(histTitle)}</span>${names.map((n) => `<span>${esc(n)}</span>`).join('')}</div>
        <div class="rhbody">${history.map((h, i) => `<div class="rhrow"><span>${i + 1}. el</span>${h.map((v) => `<span>${v}</span>`).join('')}</div>`).join('')}</div></div>`
    : `<div class="rrows"><div class="rrow head"><span class="rlegs">${legend('Okey', `duz_${['kirmizi', 'sari', 'mavi', 'siyah'][ok.color]}-${ok.number}`, true)}${finish ? legend('Bitiş taşı', flatImageName(finish), ctx.isWild(finish)) : ''}</span><span>${esc(columns[0])}</span><span>${esc(columns[1])}</span></div>
      ${rows.map((r) => `<div class="rrow ${r.me ? 'me' : ''} ${r.win ? 'win' : ''}"><span class="rwho"><span class="rn">${esc(r.name)}</span>
        ${r.tags.length ? `<span class="rtags">${r.tags.map((t) => `<b>${esc(t)}</b>`).join('')}</span>` : ''}</span>
        <span class="rtiles">${tiles(r.groups)}</span><span class="rv">${esc(r.hand)}</span><span class="rg">${esc(r.total)}</span></div>`).join('')}</div>`;
  return `<div class="overlay result"><div class="dim"></div><div class="rsheet glass strong">
    <div class="rtitle">${/(kazandın|bitirdin)!$/.test(title) ? `<img class="emo3d" src="${img('emoji_kupa')}" style="width:30px;height:30px" alt="Kupa" draggable="false">` : ''}${esc(title)}</div>${subtitle || chips ? '<div class="rline">' : ''}${subtitle ? `<div class="rsub">${esc(subtitle)}</div>` : ''}
    ${chips ? `<div class="rchips">${coin(18)}<span>${esc(chips)}</span></div>` : ''}${subtitle || chips ? '</div>' : ''}${body}
    <div class="rbtns">${history.length ? gameButton({ title: showHistory ? 'Bu el' : 'Bütün eller', ic: 'square.on.square', act: 'histToggle' }) : ''}
      ${gameButton({ title: button, ic: 'arrow.right', primary: true, act: 'resultNext' })}</div></div></div>`;
}

/** Mesajlardaki emojiler: Fluent 3D (iPhone ve webde aynı görünür). */
export const EMOJI = { '😀': ['gulen', 'Gülen yüz'], '👏': ['alkis', 'Alkış'], '😅': ['terli', 'Terleyen yüz'], '🔥': ['ates', 'Ateş'] };
export const emojiImg = (t, w) => (EMOJI[t] ? `<img class="emo3d" src="${img(`emoji_${EMOJI[t][0]}`)}" style="width:${w}px;height:${w}px" alt="${EMOJI[t][1]}" draggable="false">` : esc(t));
export const SAYS = ['Selam!', 'Kolay gelsin', 'Güzel el!', 'Hadi ama…', 'Bravo!', 'Şans işte', 'Teşekkürler', 'Görüşürüz', '😀', '👏', '😅', '🔥'];

/** Masa penceresi (mesaj, menü, kurallar, atılan taşlar, çıkış onayı). */
export function panel(title, body, cls = '') {
  return `<div class="overlay mpanel"><div class="dim" data-act="panelClose"></div><div class="mbox glass strong ${cls}">
    <div class="mhead"><b>${esc(title)}</b><button data-act="panelClose" aria-label="Kapat">${icon('xmark', 13)}</button></div>${body}</div></div>`;
}

export const RULES_TEXT = {
  classic: ['14 taş; başlayan 15 alır, taş atarak başlar.', 'Seri: aynı renk, ardışık en az 3 taş (12-13-1 olur, 13-1-2 olmaz). Grup: aynı sayı, 3-4 farklı renk.',
    '15. taşı atınca kalan 14 taşın hepsi perdeyse ya da 7 çiftse bitirirsin.', 'Bitiş: rakipler −2. Okey atarak ya da çiftle −4, ikisi birden −8.',
    'Gösterge taşın varsa ilk turunda, taş çekmeden göster: rakipler −1.', 'Biri 0’a inince oyun biter, en yüksek puan kazanır.'],
  okey101: ['21 taş; başlayan 22 alır. Perlerin toplamı 101 ya da 5 çift olunca açarsın.', 'Yandan aldığın taşı o tur kullanmalısın; kullanamazsan geri koyup desteden çekersin.',
    'Açtıktan sonra masadaki perlere taş işleyebilirsin. Seri yalnız iki ucundan uzar, masadaki okey yerinde kalır.', 'Ceza +101: okey atmak, masaya işlenebilecek taşı atmak, açmış olup elde okey bırakmak.',
    'Bitiren −101 yazar. Açmayan 202, açan elindeki sayıyı yazar; çiftle açan iki katını.', 'Okey atarak ya da çiftle bitiş bütün puanları ikiye katlar. Kimse açmamışken tek turda bitiren elden biter: rakipler 404.',
    'Deste biterse eller sayılır. En düşük toplam kazanır.'],
};

export function infoChip(content, lit = false, attrs = '') {
  return `<div class="ichip ${lit ? 'lit' : ''}" ${attrs}>${content}</div>`;
}

export { faceTitle };
