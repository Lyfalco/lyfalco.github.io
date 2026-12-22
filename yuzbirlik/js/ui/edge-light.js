// Kenar ışığı (EdgeLight.swift'in karşılığı): kutunun kenarında sabit hızla dolaşan ışık. Kütüphanesiz, tek SVG.
// Kullanım: const isik = edgeLight(genislik, yukseklik); kutu.prepend(isik.el); isik.set(true)
// Kutu `position: relative` olmalı; ışık kutunun arkasında durur, kenardan taşan kısmı görünür.
export function edgeLight(w, h, { outset = 4, corner = 9 } = {}) {
  const W = w + outset * 2, H = h + outset * 2, el = document.createElement('div');
  el.className = 'edge-light'; el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { left: `${-outset}px`, top: `${-outset}px`, width: `${W}px`, height: `${H}px` });
  const r = (cls, l = 0) => `<rect class="${cls}" x="2" y="2" width="${W - 4}" height="${H - 4}" rx="${corner}" pathLength="100" style="--l:${l}"/>`;
  el.innerHTML = `<svg width="${W}" height="${H}">${r('ring')}${r('b glow', 20)}${r('b tail', 20)}${r('b mid', 11)}${r('b head', 4)}</svg>`;
  return { el, set: (on) => el.classList.toggle('on', !!on) };
}
