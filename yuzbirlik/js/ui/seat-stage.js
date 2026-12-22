// Büyük masa (iOS SeatStage.swift): 3D çizilmiş masa, kenarında dört koltuk (halka + yuva tek parça), ortada altın.
// Kalıcı DOM: yalnız değişen koltuk canlanır. Ölçüler görseldeki yuvalarla birebir (scripts/masa-altin.py, 5,0 × 3,5 birim).
import { esc, seatHue, ART, felt, Sound, haptic, icon } from './base.js';
import { avatar, BOT_ICON } from './components.js';

const SEAT = [[0, 1.115], [1.865, 0], [0, -1.115], [-1.865, 0]];   // alt, sağ, üst, sol (oyundaki sıra)
const POD = 0.744;                                                  // yuva çapı (avatar tam bu kadar)
/** Masanın kenarı boyunca yer: q 0 alt, 1 sağ, 2 üst, 3 sol; aradakiler kenarın üstünde. */
function rim(q) {
  const n = Math.floor(q) % 4, t = n % 2 ? 1 - (q - Math.floor(q)) : q - Math.floor(q);
  const r = 0.815, a = 1.865 - r, b = 1.115 - r, arc = Math.PI * r / 2, d = t * (a + arc + b);
  let x, y;
  if (d <= a) { x = d; y = 1.115; } else if (d <= a + arc) { const k = (d - a) / r; x = a + r * Math.sin(k); y = b + r * Math.cos(k); } else { x = 1.865; y = b - (d - a - arc); }
  return [n === 2 || n === 3 ? -x : x, n === 1 || n === 2 ? -y : y];
}
const EASE = 'cubic-bezier(.22, 1, .36, 1)';
export const pile = (stake) => (stake >= 5000 ? 4 : stake >= 1000 ? 3 : stake >= 500 ? 2 : stake > 0 ? 1 : 0);
export const gold = (n) => n.toLocaleString('tr-TR');
const same = (a, b) => (a?.name ?? null) === (b?.name ?? null) && (a?.photo ?? null) === (b?.photo ?? null) && !!a?.bot === !!b?.bot;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class SeatStage {
  constructor(host, width, onSeat) {
    this.w = width; this.u = width / 5; this.h = this.u * 3.5; this.seats = [null, null, null, null];
    this.el = document.createElement('div');
    this.el.className = 'sstage';
    Object.assign(this.el.style, { width: `${width}px`, height: `${this.h}px` });
    this.el.innerHTML = `<div class="ssbody"><img class="sstable" src="${ART}lobi-masa-${felt.id}.webp" alt="" draggable="false"><div class="sspot"></div>
      ${SEAT.map((_, i) => `<div class="pod" data-i="${i}" style="left:${this.at(i).x}px;top:${this.at(i).y}px;--d:${POD * this.u}px"></div>`).join('')}</div>`;
    host.appendChild(this.el);
    this.body = this.el.querySelector('.ssbody'); this.pot = this.el.querySelector('.sspot');
    this.pods = [...this.el.querySelectorAll('.pod')];
    this.el.addEventListener('click', (e) => { const b = e.target.closest('[data-sit]'); if (b) onSeat(Number(b.dataset.sit)); });
  }

  at(i) { return { x: this.w / 2 + SEAT[i][0] * this.u, y: this.h / 2 + SEAT[i][1] * this.u }; }

  /** s: { key, seats, me, stake, line, empty, can, busy }; empty: boş yuva yazısı; can: oturulabilir; busy: oyuncu aranıyor. */
  set(s) {
    const swap = this.s && this.s.key !== s.key;
    const first = !this.s || swap;
    if (swap && !calm()) this.body.animate([{ opacity: 0, transform: 'translateX(26px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: EASE });
    const old = this.s; this.s = s;
    const pot = s.center ? `<b class="free">${esc(s.center)}</b>` : `${s.stake ? `<img src="${ART}altin-${pile(s.stake)}.png" alt="" draggable="false"><b>${gold(s.stake)}</b>` : '<b class="free">Ücretsiz</b>'}<span>${esc(s.line)}</span>`;
    if (this.potHTML !== pot) { this.pot.innerHTML = pot; this.potHTML = pot; if (!first && old.stake !== s.stake) this.pop(this.pot); }
    s.seats.forEach((p, i) => {
      const was = this.seats[i], sig = JSON.stringify([p, i === s.me, p ? 0 : [s.empty, s.can, s.busy]]);
      if (this.pods[i].sig === sig) return;
      this.pods[i].sig = sig; this.paint(i, p);
      if (p && !first && !same(was, p) && this.hold !== i) this.land(i, true);
    });
    this.seats = s.seats.slice();
  }

  paint(i, p) {
    const s = this.s, me = i === s.me, size = POD * this.u;
    this.pods[i].className = `pod ${p ? 'full' : 'empty'} ${me ? 'me' : ''}`;
    this.pods[i].innerHTML = p
      ? `<div class="face">${avatar({ name: p.name, hue: seatHue(p.name), photo: p.photo, bot: p.bot, size })}</div><div class="plate">${p.bot ? BOT_ICON : ''}${me ? 'Sen' : esc(p.name)}</div>`
      : (s.can ? `<button class="sitb" data-sit="${i}" aria-label="Bu koltuğa otur">${icon('plus', 26)}</button><div class="plate go">Otur</div>`
        : `<div class="idle ${s.busy ? 'busy' : ''}"></div>${s.empty ? `<div class="plate off">${esc(s.empty)}</div>` : ''}`);
  }

  pop(el) { if (!calm()) el.animate([{ transform: 'translate(-50%,-50%) scale(.86)' }, { transform: 'translate(-50%,-50%) scale(1.05)' }, { transform: 'translate(-50%,-50%)' }], { duration: 320, easing: 'ease-out' }); }

  /** Oturma anı: yuvanın çevresini altın ışık dolaşır, isimlik alttan çıkar, masa hafifçe esner. */
  land(i, drop) {
    const pod = this.pods[i]; if (calm()) return;
    if (drop) pod.querySelector('.face')?.animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'ease-out' });
    const d = POD * this.u + 10, at = drop ? 240 : 0;
    pod.insertAdjacentHTML('beforeend', `<svg class="sweep" width="${d + 24}" height="${d + 24}" viewBox="0 0 ${d + 24} ${d + 24}"><circle cx="${d / 2 + 12}" cy="${d / 2 + 12}" r="${d / 2}" pathLength="100"/></svg>`);
    const sw = pod.lastElementChild;
    sw.firstElementChild.animate([{ strokeDasharray: '0 100', strokeDashoffset: 0, opacity: 1 }, { strokeDasharray: '55 100', strokeDashoffset: -30, opacity: 1, offset: 0.55 }, { strokeDasharray: '0 100', strokeDashoffset: -100, opacity: 1 }],
      { duration: 780, delay: at, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' }).finished.finally(() => sw.remove());
    pod.querySelector('.plate')?.animate([{ transform: 'translate(-50%,-14px) scale(.7)', opacity: 0 }, { transform: 'translate(-50%,0)', opacity: 1 }], { duration: 340, delay: at + 60, easing: EASE, fill: 'backwards' });
    const [x, y] = SEAT[i];
    this.body.animate([{ transform: 'none' }, { transform: `translate(${Math.sign(x) * 3}px,${Math.sign(y) * 3}px)` }, { transform: 'none' }], { duration: 300, delay: at, easing: 'ease-out' });
    setTimeout(() => { Sound.tile(); haptic(12); }, at);
  }

  /** Avatarım `from` noktasından (masanın kendi koordinatı) kavisle uçup yuvaya oturur. */
  async sit(i, p, from) {
    this.hold = i; this.set({ ...this.s, me: i, seats: this.s.seats.map((x, k) => (k === i ? p : x)) });
    const face = this.pods[i].querySelector('.face'), plate = this.pods[i].querySelector('.plate'), to = this.at(i);
    if (!calm()) {
      const dx = from.x - to.x, dy = from.y - to.y, k = 34 / (POD * this.u);
      plate.style.opacity = 0; this.pods[i].style.zIndex = 9;
      const pts = Array.from({ length: 13 }, (_, n) => { const t = n / 12, e = 1 - (1 - t) ** 2.4, lift = Math.sin(Math.PI * t);
        return { transform: `translate(${dx * (1 - e)}px,${dy * (1 - e) - 26 * lift}px) scale(${k + (1 - k) * e + 0.22 * lift})` }; });
      await face.animate(pts, { duration: 560, easing: 'linear' }).finished.catch(() => {});
      plate.style.opacity = ''; this.pods[i].style.zIndex = '';
      face.animate([{ transform: 'scale(1)' }, { transform: 'scale(.92)' }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
    }
    this.land(i, false); this.hold = null;
    await wait(calm() ? 0 : 300);
  }

  /** Oturduğum koltuk masanın kenarı boyunca kayıp alta gelir (oyunda da hep alttayım); koltuk ve avatar tek parça hareket eder. */
  async turn(me) {
    if (!me) return;
    const s = this.s, seats = [0, 1, 2, 3].map((k) => s.seats[(k + me) % 4]);
    this.seats = seats.slice(); this.set({ ...s, seats, me: 0, can: false, empty: 'Bekleniyor', busy: true });
    if (calm()) return;
    const by = me === 3 ? -1 : me;   // kısa yoldan
    await Promise.allSettled(this.pods.map((pod, k) => pod.animate(Array.from({ length: 25 }, (_, n) => {
      const [x, y] = rim((k + by * (1 - n / 24) + 4) % 4);
      return { transform: `translate(${(x - SEAT[k][0]) * this.u}px,${(y - SEAT[k][1]) * this.u}px)` };
    }), { duration: me === 2 ? 900 : 640, easing: 'cubic-bezier(.5, 0, .2, 1)' }).finished));
  }

  /** Oyun başlıyor: herkesin altını ortada toplanır, sayı dört katına çıkar. */
  async collect() {
    const { stake } = this.s; if (!stake || calm()) return wait(250);
    const mid = { x: this.w / 2, y: this.h / 2 - 26 };
    const flights = SEAT.flatMap(([sx, sy], i) => [0, 1, 2].map((k) => {
      // koltuğun masaya bakan kenarından çıkar, yayla yığının üstüne iner, uçarken döner
      const a = this.at(i), x0 = a.x - Math.sign(sx) * 0.5 * this.u, y0 = a.y - Math.sign(sy) * 0.5 * this.u, c = document.createElement('img');
      c.src = `${ART}altin.png`; c.className = 'fcoin'; c.style.left = `${x0}px`; c.style.top = `${y0}px`; this.pot.before(c);
      const dx = mid.x - x0 + (k - 1) * 14, dy = mid.y - y0 + (k % 2) * 7;
      const pts = Array.from({ length: 13 }, (_, n) => { const t = n / 12, e = t * t * (3 - 2 * t);
        return { transform: `translate(calc(-50% + ${dx * e}px),calc(-50% + ${dy * e - 34 * Math.sin(Math.PI * t)}px)) scaleX(${Math.cos(t * Math.PI * 4) * 0.5 + 0.5 > 0.12 ? Math.abs(Math.cos(t * Math.PI * 2)) || 0.12 : 0.12})`, opacity: Math.min(1, t * 8) }; });
      return c.animate(pts, { duration: 620, delay: k * 90 + i * 45, fill: 'both' }).finished.finally(() => c.remove());
    }));
    setTimeout(() => {
      const b = this.pot.querySelector('b'), im = this.pot.querySelector('img'), t0 = performance.now(); if (!b) return;
      im.src = `${ART}altin-${Math.min(4, pile(stake) + 2)}.png`; this.pop(this.pot); Sound.tile();
      const tick = (t) => { const e = Math.min(1, (t - t0) / 420); b.textContent = gold(Math.round(stake + stake * 3 * e)); if (e < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }, 640);
    await Promise.allSettled(flights); await wait(420);
  }

  /** Masaya yaklaşıp oyuna geçiş. */
  zoom() { return this.el.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.9)', opacity: 0 }], { duration: calm() ? 1 : 520, easing: 'cubic-bezier(.5, 0, .75, .4)', fill: 'forwards' }).finished.catch(() => {}); }
}
