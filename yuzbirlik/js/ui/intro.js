// Açılış filmi (iOS IntroView karşılığı): günün ilk girişinde tamamı, sonra yalnız son bölümü. Dokununca geçilir.
// Davet linkinde, masaya doğrudan girişte ve yerel denemede gösterilmez; yavaş bağlantıda beklenmez.
import { Sound } from './base.js';
const OUT = 2.08, BRIEF = 1.35;

export function intro(stage) {
  const q = new URLSearchParams(location.search), force = q.get('intro');   // ?intro=1 tam, 2 kısa, 0 yok
  if (force === '0' || (!force && ['kod', 'masa-id', 'masa', 'emu'].some((k) => q.has(k)))) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, today = new Date().toDateString();
  const full = force ? force === '1' : localStorage.getItem('acilisGunu') !== today && !calm;
  const el = document.createElement('div'); el.className = 'intro'; el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Yüzbirlik');
  const v = document.createElement('video');
  v.playsInline = true; v.preload = 'auto'; v.src = 'assets/film/acilis.mp4'; v.muted = !full || !Sound.effectsOn;
  el.append(v); stage.append(el);

  let gone = false;
  const leave = (ms) => {
    if (gone) return; gone = true; clearTimeout(slow);
    el.style.setProperty('--t', `${ms}ms`); el.classList.add('out');
    const v0 = v.volume, t0 = performance.now();
    const quiet = setInterval(() => { v.volume = Math.max(0, v0 * (1 - (performance.now() - t0) / ms)); }, 40);
    setTimeout(() => { clearInterval(quiet); v.pause(); v.removeAttribute('src'); el.remove(); }, ms);
  };
  let slow = setTimeout(() => leave(250), 2500);          // film gelmediyse oyuna geç
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); leave(200); });
  v.addEventListener('error', () => leave(150));
  const watch = () => { if (gone) return; if (v.currentTime >= OUT || v.ended) leave(400); else requestAnimationFrame(watch); };
  v.addEventListener('playing', () => {
    clearTimeout(slow); slow = setTimeout(() => leave(300), 4500); el.classList.add('on'); localStorage.setItem('acilisGunu', today); watch();
  }, { once: true });
  v.addEventListener('loadedmetadata', async () => {
    if (calm) { v.currentTime = 2.2; el.classList.add('on'); clearTimeout(slow); slow = setTimeout(() => leave(300), 1100); return; }
    if (!full) v.currentTime = BRIEF;
    // tarayıcı sesli başlatmaya izin vermezse sessiz oynar
    try { await v.play(); } catch { v.muted = true; try { await v.play(); } catch { leave(150); } }
  }, { once: true });
}
