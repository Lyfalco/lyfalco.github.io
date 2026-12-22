// Ortak: görsel yolları, ıstaka ölçüleri (istaka.json / tas.json), simgeler, ses, sahne koordinatı.

export const ART = 'assets/art/';
export const img = (name) => `${ART}${name}.png`;

// Blender'ın yazdığı ölçüler (OkeyMasa/Resources/Art/istaka.json, tas.json)
export const RACK = { orto: 17.0, resW: 3000, resH: 720, slot: 1.04, nslot: 15, rowV: [1.0272749565206443, -0.7429124324240425] };
export const SPRITE = { w: 1.7, h: 2.5 };

/** Yatay iPhone mantıksal ekranı (iPhone 18 Pro Max: 956×440), iOS'taki güvenli alanlarla: yanlarda 62, altta 21.
 *  Masa içeriği bu alanın içinde, iOS ile aynı ölçülerde çizilir. */
export const STAGE = { W: 956, H: 440, side: 62, bottom: 21, pad: 8 };
export const CONTENT = { x: STAGE.side + STAGE.pad, w: STAGE.W - 2 * (STAGE.side + STAGE.pad), h: STAGE.H - STAGE.bottom };
/** Screen.rackWidth */
export const rackWidth = (w, h, extra) => Math.max(300, Math.min(w + extra * 2 - (64 + 104 + 2 * 10 + 6), h * 1.66));

/** 101: ıstaka küçük, orta masa büyük (Screen.rackWidth101). Düğmeler ıstakanın yanında iki sütun. */
export const ACTS101 = 214;
export const rackWidth101 = (w, h, extra) => Math.max(280, Math.min(w + extra * 2 - (64 + ACTS101 + 2 * 10 + 6), h * 1.4));

export function hsb(h, s, b) {
  const i = Math.floor(h * 6), f = h * 6 - i;
  const p = b * (1 - s), q = b * (1 - f * s), t = b * (1 - (1 - f) * s);
  const [r, g, bl] = [[b, t, p], [q, b, p], [p, b, t], [p, q, b], [t, p, b], [b, p, q]][((i % 6) + 6) % 6];
  return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(bl * 255)})`;
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// SF Symbols'ün web karşılıkları (basit çizgi simgeler)
const P = {
  'chevron.left': '<path d="M15 5l-7 7 7 7"/>',
  'gearshape.fill': '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  'music.note': '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="17.5" cy="16" r="2.5" fill="currentColor"/>',
  'music.note.slash': '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><path d="M3 3l18 18"/>',
  'speaker.wave.2.fill': '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11"/>',
  'speaker.slash.fill': '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M3 3l18 18"/>',
  'eye.fill': '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  'checkmark.seal.fill': '<path d="M12 2l2.4 2 3.1-.3.9 3 2.6 1.8-1.2 2.9 1.2 2.9-2.6 1.8-.9 3-3.1-.3L12 22l-2.4-2-3.1.3-.9-3L3 15.5l1.2-2.9L3 9.7l2.6-1.8.9-3 3.1.3z" fill="currentColor" stroke="none"/><path d="M8 12l3 3 5-6" stroke="#381f05"/>',
  'arrow.up.forward': '<path d="M7 17L17 7M9 7h8v8"/>',
  'arrow.right': '<path d="M4 12h15M13 6l6 6-6 6"/>',
  'arrow.right.to.line': '<path d="M3 12h12M10 7l5 5-5 5M20 5v14"/>',
  'square.on.square': '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 4H6a2 2 0 00-2 2v10"/>',
  'rectangle.stack.badge.plus': '<rect x="3" y="8" width="13" height="12" rx="2"/><path d="M6 5h11a2 2 0 012 2v9M19 1v6M16 4h6"/>',
  'arrow.uturn.backward': '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  'hand.tap.fill': '<path d="M9 11V5a2 2 0 114 0v6l4.5 1a2.5 2.5 0 012 2.9L19 19a3 3 0 01-3 2.5h-4.6a3 3 0 01-2.3-1.1L5.5 16a1.6 1.6 0 012.4-2.1L9 15z" fill="currentColor" stroke="none"/>',
  'hourglass': '<path d="M6 2h12M6 22h12M7 2c0 6 10 6 10 10S7 16 7 22M17 2c0 6-10 6-10 10s10 4 10 10"/>',
  'info.circle.fill': '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M12 11v6M12 7.5v.5" stroke="#000"/>',
  'exclamationmark.triangle.fill': '<path d="M12 2.5L22.5 21h-21z" fill="currentColor" stroke="none"/><path d="M12 9v5M12 17v.5" stroke="#000"/>',
  'exclamationmark.octagon.fill': '<path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z" fill="currentColor" stroke="none"/><path d="M12 7v6M12 16.5v.5" stroke="#000"/>',
  'rectangle.portrait.rotate': '<rect x="6" y="3" width="10" height="15" rx="2"/><path d="M19 9a8 8 0 01-3 11M14 21l2-1 0-2.5"/>',
  'xmark': '<path d="M6 6l12 12M18 6L6 18"/>',
  'person.fill': '<circle cx="12" cy="8" r="4" fill="currentColor" stroke="none"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" fill="currentColor" stroke="none"/>',
  'arrow.right.circle.fill': '<circle cx="12" cy="12" r="9.5"/><path d="M8 12h8M13 8l4 4-4 4"/>',
  'arrow.up.left.and.arrow.down.right': '<path d="M4 10V4h6M4 4l6 6M20 14v6h-6M20 20l-6-6"/>',
  'arrow.down.right.and.arrow.up.left': '<path d="M10 4v6H4M10 10L4 4M14 20v-6h6M14 14l6 6"/>',
  'bubble.left.fill': '<path d="M4 4h16a2 2 0 012 2v9a2 2 0 01-2 2H11l-5 4v-4H4a2 2 0 01-2-2V6a2 2 0 012-2z" fill="currentColor" stroke="none"/>',
  'person.2.fill': '<circle cx="9" cy="8" r="3.6" fill="currentColor"/><path d="M2.500 19.500c0-4 3-6 6.500-6s6.500 2 6.500 6z" fill="currentColor"/><circle cx="17" cy="9" r="2.800" fill="currentColor"/><path d="M17.500 13.600c2.600.2 4.300 2 4.300 5.200h-4.300" fill="currentColor"/>',
  'chart.bar.fill': '<path d="M4 20V11h4v9zM10 20V4h4v16zM16 20v-6h4v6z" fill="currentColor"/>',
  'checklist': '<path d="M4 6l1.800 1.800L9 4.500M4 13l1.800 1.800L9 11.500M4 20l1.800 1.800M12 6.500h8M12 13.500h8M12 20h8"/>',
  'paintbrush.fill': '<path d="M20 3c-5 2-9 6-10.500 9.500l2 2C15 13 19 8 21 4z" fill="currentColor"/><path d="M8.500 13.500c-3 0-3.500 2.500-3.700 4.300-.1 1-.8 1.700-1.800 2 3.500 1.600 8 .6 8-3.300z" fill="currentColor"/>',
  'medal.fill': '<path d="M8 2l3 6M16 2l-3 6"/><circle cx="12" cy="15" r="6.500" fill="currentColor"/>',
  'doc.on.doc': '<rect x="8" y="8" width="12" height="13" rx="2.500"/><path d="M16 5.500V5a2 2 0 00-2-2H6a2 2 0 00-2 2v10a2 2 0 002 2h.5"/>',
  'checkmark': '<path d="M5 12.500l4.500 4.500L19 7.500"/>', 'hand.raised': '<circle cx="12" cy="12" r="9"/><path d="M5.500 5.500l13 13"/>', 'lock.fill': '<rect x="5" y="10.500" width="14" height="10" rx="2.500" fill="currentColor"/><path d="M8 10.500V7.500a4 4 0 018 0v3"/>',
  'trophy.fill': '<path d="M7 3h10v7a5 5 0 01-10 0zM7 5H3.500c0 3.500 1.500 5 3.800 5.300M17 5h3.500c0 3.500-1.500 5-3.800 5.300" fill="currentColor"/><path d="M12 15v4M8 21h8"/>',
  'plus': '<path d="M12 5v14M5 12h14"/>',
  'key.fill': '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v4"/>',
  'bolt.fill': '<path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor" stroke="none"/>',
  'square.and.arrow.up': '<path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8"/>',
  'gift.fill': '<path d="M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-2-5-7-4-5 0M12 7c2-5 7-4 5 0"/>',
  'globe': '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c3 3 3 16 0 19M12 2.5c-3 3-3 16 0 19"/>',
  'lock.fill': '<rect x="4.5" y="10.5" width="15" height="11" rx="2" fill="currentColor" stroke="none"/><path d="M8 10.5V7a4 4 0 018 0v3.5"/>',
  'suit.spade.fill': '<path d="M12 2C9 6 3 9 3 13.5A4.5 4.5 0 0011 16c-.3 2.4-1.4 4.4-3 6h8c-1.6-1.6-2.7-3.6-3-6a4.5 4.5 0 008-2.5C21 9 15 6 12 2z" fill="currentColor" stroke="none"/>',
};
export function icon(name, size = 13, extra = '') {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" ${extra}>${P[name] ?? ''}</svg>`;
}

// ---- Ses: taş "şık şık" (4 çeşit, üst üste) + masa müziği; ayarlar kalıcı (iOS ile aynı anahtarlar)
class SoundBox {
  constructor() {
    this.effectsOn = localStorage.getItem('sesAcik') !== '0';
    this.musicOn = localStorage.getItem('muzikAcik') !== '0';
    this.buffers = []; this.ctx = null; this.last = -1;
    this.music = null; this.musicWanted = false; this.fade = null;
    this.listeners = new Set();
  }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    for (let k = 1; k <= 4; k++) {
      fetch(`assets/sound/tas-${k}.wav`).then((r) => r.arrayBuffer()).then((b) => this.ctx.decodeAudioData(b))
        .then((buf) => this.buffers.push(buf)).catch(() => {});
    }
  }
  tile(soft = false) {
    if (!this.effectsOn || !this.ctx || !this.buffers.length) return;
    let i = Math.floor(Math.random() * this.buffers.length);
    if (i === this.last) i = (i + 1) % this.buffers.length;
    this.last = i;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[i];
    src.playbackRate.value = 0.94 + Math.random() * 0.13;
    const g = this.ctx.createGain();
    g.gain.value = soft ? 0.32 + Math.random() * 0.1 : 0.6 + Math.random() * 0.15;
    src.connect(g).connect(this.ctx.destination);
    src.start();
  }
  rampMusic(to, ms, done) {
    clearInterval(this.fade);
    const m = this.music; if (!m) return;
    const from = m.volume, t0 = performance.now();
    this.fade = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      m.volume = from + (to - from) * k;
      if (k >= 1) { clearInterval(this.fade); done?.(); }
    }, 40);
  }
  startMusic() {
    this.musicWanted = true;
    if (!this.musicOn) return;
    if (!this.music) { this.music = new Audio('assets/sound/muzik-masa.m4a'); this.music.loop = true; this.music.volume = 0; }
    if (!this.music.paused) return;
    this.music.play().catch(() => {});
    this.rampMusic(0.32, 2500);
  }
  stopMusic() {
    this.musicWanted = false;
    this.rampMusic(0, 600, () => { if (!this.musicWanted) this.music?.pause(); });
  }
  toggleEffects() { this.effectsOn = !this.effectsOn; localStorage.setItem('sesAcik', this.effectsOn ? '1' : '0'); if (this.effectsOn) this.tile(); this.emit(); }
  toggleMusic() {
    this.musicOn = !this.musicOn; localStorage.setItem('muzikAcik', this.musicOn ? '1' : '0');
    if (this.musicOn) { if (this.musicWanted) this.startMusic(); } else this.music?.pause();
    this.emit();
  }
  emit() { for (const f of this.listeners) f(); }
}
export const Sound = new SoundBox();

// ---- Sahne koordinatı: sayfa noktası → sahne (mantıksal) noktası (ölçek ve dikey ekranda döndürme dahil)
export const stageInfo = { el: null, scale: 1, rotated: false };
export function toStage(clientX, clientY) {
  const r = stageInfo.el.getBoundingClientRect();
  const s = stageInfo.scale;
  if (!stageInfo.rotated) return { x: (clientX - r.left) / s, y: (clientY - r.top) / s };
  // 90° saat yönünde döndürülmüş sahne: sahnenin sol üstü ekranın sağ üstünde
  return { x: (clientY - r.top) / s, y: (r.right - clientX) / s };
}
/** Bir öğenin sahnedeki dikdörtgeni. */
export function stageRect(el) {
  const r = el.getBoundingClientRect();
  const a = toStage(r.left, r.top), b = toStage(r.right, r.bottom);
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
  return { x: x0, y: y0, w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}
export const inRect = (p, r, dx = 0, dy = 0) => p.x >= r.x - dx && p.x <= r.x + r.w + dx && p.y >= r.y - dy && p.y <= r.y + r.h + dy;

/** Titreşim (destekleyen telefonlarda; iOS'taki dokunsal geri bildirimin karşılığı). */
export const haptic = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* yok */ } };

export function seatHue(name) {
  let a = 7;
  for (const ch of name) a = (a * 31 + ch.codePointAt(0)) % 997;
  return a / 997;
}
/** Masa çuhası rengi (iOS Felt ile aynı anahtar). */
export const FELTS = [['zumrut', 'Zümrüt', '#17694d'], ['gece', 'Gece', '#1f4a80'], ['bordo', 'Bordo', '#7a2238'], ['antrasit', 'Antrasit', '#4b4f59']];
export const felt = {
  get id() { const v = localStorage.getItem('masaRengi'); return FELTS.some((f) => f[0] === v) ? v : 'zumrut'; },
  set(id) { localStorage.setItem('masaRengi', id); this.apply(); },
  apply() { document.documentElement.style.setProperty('--felt', `url("${new URL(`assets/art/cuha-${this.id}.jpg`, location.href)}")`); },
};
felt.apply();

export const SEATS = [
  { name: 'Sen', initials: 'S', hue: 0.13, level: 18 },
  { name: 'Ayşe', initials: 'A', hue: seatHue('Ayşe'), level: 9, bot: true },
  { name: 'Selin', initials: 'S', hue: seatHue('Selin'), level: 24, bot: true },
  { name: 'Mert', initials: 'M', hue: seatHue('Mert'), level: 41, bot: true },
];
