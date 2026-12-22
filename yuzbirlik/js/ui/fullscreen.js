// Tam ekran: oyuna girerken (tıklama anında) açılır, masadaki düğmeyle ya da Esc ile kapanır.
// iPhone Safari sayfaya tam ekran izni vermez: orada düğme çizilmez.
import { Sound } from './base.js';

const root = document.documentElement;
const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
const current = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;

export const Fullscreen = {
  get supported() { return !!request && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? false); },
  get on() { return current() !== null; },
  async enter() {
    if (!this.supported || this.on) return;
    try {
      await request.call(root, { navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');   // Android: yatay; masaüstünde reddedilir, sorun değil
    } catch { /* izin yok: pencerede oynanır */ }
  },
  exit() { if (this.on) (document.exitFullscreen ?? document.webkitExitFullscreen).call(document)?.catch?.(() => {}); },
  toggle() { if (this.on) this.exit(); else this.enter(); },
};
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => Sound.emit());   // masa düğmesi yenilensin
