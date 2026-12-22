// Oyuncu ekranı (iOS HubView.swift): solda oyuncu kartı, sağda sekmeler — görevler, istatistik, başarılar, görünüm, arkadaşlar, sıralama.
import { ART, esc, icon, seatHue, Sound } from './base.js';
import { avatar, coin, gameButton, roundIcon, toast, panel } from './components.js';
import { socialButtons, errorText } from './login.js';
import { Auth, cleanNick } from '../net/auth.js';
import { Wallet } from '../net/wallet.js';
import { Social } from '../net/social.js';
import { AVATARS, avatarKey } from '../net/avatar.js';
import { ACHS, ACH_GOLD, achLevel, achValue, COLORS, colorOf, dayOf, FRAMES, frameOf, GIFTS, giftOf, hasFrame, rankOf, TASK_BONUS, tasksOf, TIERS, titleOf, titlesOf, GUEST_MAX, MEMBER_START } from '../net/progress.js';

const gold = (n) => Number(n ?? 0).toLocaleString('tr-TR');
const PROV = { 'google.com': 'Google', 'facebook.com': 'Facebook', 'apple.com': 'Apple' };
export const badge = (tier, w) => `<img class="rbadge" src="${ART}rutbe-${tier.key}.webp" style="width:${w}px;height:${w}px" alt="${tier.name}" draggable="false">`;
/** Belgeden çerçeveli avatar. */
export const face = (doc, size) => avatar({ name: doc.name ?? 'Oyuncu', hue: seatHue(doc.name ?? 'Oyuncu'), photo: doc.photo, size, frame: frameOf(doc) });
/** Rütbe satırı: nişan, ad, ilerleme. */
export function rankBar(rp) {
  const r = rankOf(rp);
  return `<div class="hrank">${badge(r.tier, 54)}<div><b>${r.name}</b><div class="hbar"><i style="width:${Math.round(r.part * 100)}%"></i></div><span>${r.to ? `${gold(rp)} / ${gold(r.to)} puan` : `${gold(rp)} puan`}</span></div></div>`;
}
const TABS = [['gorev', 'Görevler', 'checklist'], ['ist', 'İstatistik', 'chart.bar.fill'], ['basari', 'Başarılar', 'medal.fill'], ['gorunum', 'Görünüm', 'paintbrush.fill'], ['dost', 'Arkadaşlar', 'person.2.fill'], ['sira', 'Sıralama', 'trophy.fill']];
/** Sekmelerdeki kırmızı sayılar. */
export const badges = () => { const c = Wallet.claims; return { gorev: c.filter((x) => x.kind === 'task').length + (Wallet.gift.ready ? 1 : 0), basari: c.filter((x) => x.kind !== 'task').length, dost: Social.requests.length }; };

export class Hub {
  /** cb: { onBack(), onSignOut(), onJoin(davet: {table, mode}) } */
  constructor(host, tab, cb) {
    this.tab = tab; this.cb = cb; this.seg = 'genel'; this.board = 'dunya'; this.code = ''; this.nick = Auth.needsName ? '' : Auth.name;
    this.root = document.createElement('div');
    this.root.className = 'lobby hub';
    this.root.innerHTML = `<div class="tbg"></div><div class="rmfade hubfade"></div><div class="rmhead">${roundIcon('chevron.left', 'back')}<div class="rmtitle"></div></div>
      <div class="hcard"></div><div class="hmain solid"><nav class="htabs"></nav><div class="hbody"></div></div><div class="hpop"></div><div class="rmtoast htoast"></div>`;
    host.appendChild(this.root);
    this.$ = (s) => this.root.querySelector(s);
    this.root.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]'), p = e.target.closest('[data-prov]');
      if (p) { this.link(p.dataset.prov); return; }
      if (a && !a.disabled) { Sound.unlock(); this.act(a.dataset.act, a.dataset, a); }
    });
    this.root.addEventListener('input', (e) => {
      if (e.target.name === 'fcode') { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); this.code = e.target.value; this.$('[data-act="addCode"]').disabled = this.code.length !== 6; }
      if (e.target.name === 'nick') this.nick = e.target.value;
    });
    this.root.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.dataset.f === 'nick') this.act('nick', {}); else if (this.code.length === 6) this.act('addCode', {}); });
    const up = () => this.render();
    this.offs = [Social.on(up)]; Wallet.listeners.add(up); Auth.listeners.add(up);
    this.offs.push(() => Wallet.listeners.delete(up), () => Auth.listeners.delete(up));
    this.render();
    if (tab === 'sira') this.loadTop();
  }

  say(t, warn = false) { this.$('.rmtoast').innerHTML = toast(t, warn); clearTimeout(this.tm); this.tm = setTimeout(() => { this.$('.rmtoast').innerHTML = ''; }, 2600); }
  get doc() { return { ...Wallet.doc, name: Auth.name, photo: Auth.photo }; }

  async link(kind) {
    try { await Auth.signInWith(kind); this.nick = Auth.name; await Auth.publish(); this.say(`Hesabın bağlandı · ${gold(MEMBER_START)} altına tamamlandı`); } catch (x) { console.warn(x); this.say(errorText(x?.code, kind) || 'Vazgeçildi', true); }
    this.render();
  }

  async act(name, d, el) {
    switch (name) {
      case 'back': this.cb.onBack(); break;
      case 'tab': this.tab = d.k; this.render(); this.$('.hbody').scrollTop = 0; if (d.k === 'sira') this.loadTop(); break;
      case 'seg': this.seg = d.k; this.render(); break;
      case 'board': this.board = d.k; this.render(); break;
      case 'gift': { const n = Wallet.claimGift(); this.burst(el, n); break; }
      case 'claim': { const c = Wallet.claims.find((x) => x.id === d.id); if (c) this.burst(el, Wallet.claim(c)); break; }
      case 'avatar': await Auth.chooseAvatar(d.k || null); this.render(); break;
      case 'frame': {
        const f = FRAMES.find((x) => x.id === d.k);
        if (hasFrame(f, Wallet.doc)) Auth.look({ frame: f.id });
        else if (f.tier !== null) this.say(`${f.name} çerçevesi ${TIERS[f.tier].name} rütbesinde açılır`);
        else if (Wallet.guest) this.say('Çerçeve almak için hesabını bağla');
        else if (Wallet.chips < f.gold) this.say(`${gold(f.gold)} altın gerekiyor`, true);
        else { this.buying = f; this.render(); }
        break;
      }
      case 'buyYes': { const f = this.buying; this.buying = null; if (Wallet.buy(f)) { Auth.look({ frame: f.id }); this.say(`${f.name} çerçevesi senin`); } this.render(); break; }
      case 'panelClose': this.buying = null; this.person = null; this.sure = false; this.render(); break;
      case 'title': Auth.look({ title: d.k }); break;
      case 'bg': Auth.look({ bg: d.k }); break;
      case 'nick': { const n = cleanNick(this.nick); if (n.length >= 2 && n !== Auth.name) { await Auth.rename(Auth.uid, n); localStorage.setItem('sonNick', n); Auth.emit(); this.say('Adın değişti'); } break; }
      case 'copy': try { await navigator.clipboard.writeText(Auth.profile?.code ?? ''); this.say('Arkadaş kodun kopyalandı'); } catch { this.say(`Kodun: ${Auth.profile?.code}`); } break;
      case 'addCode': { const t = await Social.addByCode(this.code); this.say(t, !/gönderildi|arkadaşsınız$/.test(t)); if (/gönderildi/.test(t)) this.code = ''; this.render(); break; }
      case 'accept': await Social.accept(d.uid); this.say('Artık arkadaşsınız'); break;
      case 'reject': case 'remove': await Social.remove(d.uid); this.person = null; this.render(); break;
      case 'block': await Social.block(d.uid); this.person = null; this.say('Oyuncu engellendi'); this.render(); break;
      case 'request': this.say(await Social.request(d.uid)); this.render(); break;
      case 'person': this.person = await Social.user(d.uid, true) ?? this.person; this.render(); break;
      case 'joinFriend': { const f = Social.friends.find((x) => x.uid === d.uid); if (f?.table) this.cb.onJoin(f.table); break; }
      case 'outAsk': this.sure = true; this.render(); break;
      case 'out': await Auth.signOut(); this.cb.onSignOut(); break;
    }
  }

  /** Alınan altın: düğmeden yukarı uçan sayı. */
  burst(el, n) {
    Sound.tile();
    if (!n && Wallet.guest) { this.say(`Misafir hesabında en çok ${GUEST_MAX} altın olur; hesabını bağla`); return; }
    const r = this.$('.hcard .hgold'); r?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
    this.say(`+${gold(n)} altın`);
  }

  async loadTop() { try { this.top = await Social.top(); } catch (e) { console.warn(e); this.top = this.top ?? []; } if (!this.gone) this.render(); }

  // ---- görünüm
  card() {
    const d = this.doc, c = colorOf(d);
    return `<div class="hcin" style="background:linear-gradient(170deg,${c[1]},${c[2]})">${face(d, 86)}<b class="hname">${esc(d.name)}</b><em class="htitle">${esc(titleOf(d))}</em>
      ${rankBar(d.rp)}<div class="hgold">${coin(20)}<b>${gold(d.chips)}</b>${Wallet.guest ? `<span>/ ${GUEST_MAX}</span>` : ''}</div>
      ${Auth.profile?.code ? `<button class="hcode" data-act="copy"><span>Arkadaş kodu</span><b>${esc(Auth.profile.code)}</b>${icon('doc.on.doc', 14)}</button>` : ''}</div>`;
  }

  gorev() {
    const day = dayOf(), g = Wallet.gift, d = Wallet.doc, cl = new Map(Wallet.claims.map((c) => [c.id, c])), cnt = d.day?.d === day ? d.day : { c: {}, done: [] };
    const now = g.ready ? g.n : g.n + 0.5;
    const days = GIFTS.map((v, i) => `<button class="gday ${i + 1 < now ? 'got' : ''} ${g.ready && i + 1 === g.n ? 'on' : ''}" ${g.ready && i + 1 === g.n ? 'data-act="gift"' : 'disabled'}><span>${i + 1}. gün</span><img src="${ART}altin-${[1, 1, 2, 2, 3, 3, 4][i]}.png" alt="" draggable="false"><b>${gold(v)}</b>${i + 1 < now ? `<i>${icon('checkmark', 12)}</i>` : ''}</button>`).join('');
    const ts = tasksOf(day), row = (t) => {
      const v = Math.min(t.need, cnt.c?.[t.key] ?? 0), done = (cnt.done ?? []).includes(t.id);
      return `<div class="task ${done ? 'done' : ''}"><div><b>${t.text}</b><div class="hbar"><i style="width:${v / t.need * 100}%"></i></div></div><span class="tn">${v}/${t.need}</span>${this.reward(cl.get(t.id), t.gold, done)}</div>`;
    };
    const n = ts.filter((t) => (cnt.done ?? []).includes(t.id)).length, all = (cnt.done ?? []).includes('hepsi');
    return `<h4>Günlük hediye<span>${g.ready ? 'Bugünkünü al, zinciri bozma' : 'Yarın yine gel'}</span></h4><div class="gdays">${days}</div>
      <h4>Bugünün görevleri<span>Gece yarısı yenilenir</span></h4>${ts.map(row).join('')}
      <div class="task bonus ${all ? 'done' : ''}"><div><b>Üçünü de tamamla</b><div class="hbar"><i style="width:${n / 3 * 100}%"></i></div></div><span class="tn">${n}/3</span>${this.reward(cl.get('hepsi'), TASK_BONUS, all)}</div>
      ${Wallet.guest ? this.guestNote() : ''}`;
  }
  reward(c, n, done) { return done ? `<span class="rwd ok">${icon('checkmark', 14)}</span>` : (c ? `<button class="rwd go" data-act="claim" data-id="${c.id}">${coin(15)}${gold(n)} al</button>` : `<span class="rwd">${coin(15)}${gold(n)}</span>`); }
  guestNote() { return `<div class="gnote"><p><b>Misafir hesabındasın.</b> Altının en çok ${GUEST_MAX} olur ve sıralamaya girmezsin. Hesabını bağla, ${gold(MEMBER_START)} altınla devam et.</p>${socialButtons()}</div>`; }

  ist() {
    const d = Wallet.doc, s = d.st ?? {}, n = (k) => s[k] ?? 0, m = this.seg;
    const sum = (k) => (m === 'genel' ? n(`ok_${k}`) + n(`yb_${k}`) : n(`${m}_${k}`));
    const g = sum('g'), w = sum('w'), pl = [w, sum('p2'), sum('p3'), sum('p4')], pct = g ? Math.round(w / g * 100) : 0, mx = Math.max(1, ...pl);
    const tile = (t, v, sub = '') => `<div class="stile"><span>${t}</span><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
    const C = 2 * Math.PI * 44;
    const ring = `<div class="wring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="v" cx="50" cy="50" r="44" stroke-dasharray="${C * pct / 100} ${C}"/></svg><b>%${pct}</b><span>kazanma</span></div>`;
    const bars = `<div class="places">${pl.map((v, i) => `<div><span>${i + 1}.</span><u><i style="width:${v / mx * 100}%"></i></u><b>${gold(v)}</b></div>`).join('')}</div>`;
    const h = sum('h'), hw = sum('hw');
    let tiles;
    if (m === 'genel') tiles = tile('Okey maçı', gold(n('ok_g')), `${gold(n('ok_w'))} galibiyet`) + tile('101 maçı', gold(n('yb_g')), `${gold(n('yb_w'))} galibiyet`) + tile('Gerçek oyuncularla', gold(sum('on')), 'maç')
      + tile('En uzun seri', gold(n('bs')), `şimdi ${n('cs')}`) + tile('Kazanılan altın', gold(n('gw')), 'masalardan') + tile('Kaybedilen altın', gold(n('gl')), 'masalarda') + tile('En yüksek rütbe', rankOf(d.peak).name, `${gold(d.peak)} puan`) + tile('Bitirilen el', gold(hw), h ? `%${Math.round(hw / h * 100)}` : '') + tile('Seviye', gold(Wallet.level));
    else if (m === 'ok') tiles = tile('Oynanan el', gold(h)) + tile('Bitirilen el', gold(hw), h ? `%${Math.round(hw / h * 100)}` : '') + tile('Gerçek oyuncularla', gold(sum('on')), 'maç') + tile('Okey atarak bitiş', gold(n('ok_okb'))) + tile('Çiftle bitiş', gold(n('ok_cb')));
    else tiles = tile('Oynanan el', gold(h)) + tile('Bitirilen el', gold(hw), h ? `%${Math.round(hw / h * 100)}` : '') + tile('Gerçek oyuncularla', gold(sum('on')), 'maç') + tile('Açılan el', gold(n('yb_ac')), h ? `%${Math.round(n('yb_ac') / h * 100)}` : '') + tile('En yüksek açış', gold(n('yb_mx'))) + tile('Elden bitiş', gold(n('yb_el'))) + tile('Okey atarak bitiş', gold(n('yb_okb'))) + tile('Çiftle bitiş', gold(n('yb_cb')));
    return `${this.segs('seg', [['genel', 'Genel'], ['ok', 'Okey'], ['yb', '101']], m)}
      <div class="stop">${ring}<div class="wl"><div><b>${gold(g)}</b><span>maç</span></div><div class="win"><b>${gold(w)}</b><span>kazandı</span></div><div class="loss"><b>${gold(g - w)}</b><span>kaybetti</span></div></div>${bars}</div>
      ${g ? '' : '<p class="hempty">Henüz maç yok. İlk maçından sonra burası dolar.</p>'}<div class="stiles">${tiles}</div>`;
  }
  segs(act, vals, cur) { return `<div class="seg hseg">${vals.map(([k, t]) => `<button data-act="${act}" data-k="${k}" class="${k === cur ? 'on' : ''}">${t}</button>`).join('')}</div>`; }

  basari() {
    const d = Wallet.doc, cl = Wallet.claims;
    const ranks = cl.filter((c) => c.kind === 'rank').map((c) => `<div class="task bonus">${badge(c.tier, 40)}<div><b>${c.tier.name} rütbesine ulaştın</b></div>${this.reward(c, c.gold, false)}</div>`).join('');
    return `${ranks}<div class="achs">${ACHS.map((a) => {
      const l = achLevel(a, d), v = achValue(a.id, d), k = Math.min(l, 2), need = a.need[k], c = cl.find((x) => x.kind === 'ach' && x.ach === a);
      return `<div class="ach ${l ? 'has' : ''}"><div class="amed l${l}">${icon('medal.fill', 22)}</div><div><b>${a.name}</b><span>${a.id === 'ac' ? `101’de ${need} ${a.text}` : `${need} ${a.text}`}</span><div class="hbar"><i style="width:${Math.min(100, v / need * 100)}%"></i></div></div>
        ${c ? this.reward(c, c.gold, false) : `<em>${l === 3 ? 'Tamam' : `${gold(v)}/${need}`}</em>`}</div>`;
    }).join('')}</div><p class="hempty">Her başarının ikinci basamağı bir unvan açar.</p>`;
  }

  gorunum() {
    const d = this.doc, k = avatarKey(d.photo), hue = seatHue(d.name);
    const av = (key, photo) => `<button class="pk ${(k ?? '') === key ? 'on' : ''}" data-act="avatar" data-k="${key}" aria-label="${key || 'Hesap fotoğrafı ya da baş harf'}">${avatar({ name: d.name, hue, photo, size: 36 })}</button>`;
    const fr = FRAMES.map((f) => { const has = hasFrame(f, d); return `<button class="fr ${frameOf(d) === f.id ? 'on' : ''} ${has ? '' : 'lock'}" data-act="frame" data-k="${f.id}">${avatar({ name: d.name, hue, photo: d.photo, size: 44, frame: f.id })}<span>${has ? f.name : (f.tier !== null ? `${icon('lock.fill', 10)}${f.name}` : `${coin(12)}${gold(f.gold)}`)}</span></button>`; }).join('');
    const all = [...titlesOf(d), ...ACHS.filter((a) => !titlesOf(d).includes(a.name)).map((a) => a.name)];
    return `<h4>Avatar<span>Masada herkes görür</span></h4><div class="pks">${av('', Auth.accountPhoto)}${AVATARS.map(([key]) => av(key, `avatar:${key}`)).join('')}</div>
      <h4>Çerçeve<span>Rütbeyle açılır ya da altınla alınır</span></h4><div class="frs">${fr}</div>
      <h4>Unvan<span>Başarılarla açılır</span></h4><div class="tts">${all.map((t) => { const has = titlesOf(d).includes(t); return `<button data-act="title" data-k="${t}" class="${titleOf(d) === t ? 'on' : ''}" ${has ? '' : 'disabled'}>${has ? '' : icon('lock.fill', 10)}${t}</button>`; }).join('')}</div>
      <h4>Kart rengi</h4><div class="bgs">${COLORS.map((c) => `<button data-act="bg" data-k="${c[0]}" class="${colorOf(d)[0] === c[0] ? 'on' : ''}" style="background:linear-gradient(170deg,${c[1]},${c[2]})" aria-label="${c[0]}"></button>`).join('')}</div>
      <h4>Hesap<span>${Auth.isGuest ? 'Misafir' : `${PROV[Auth.profile?.provider] ?? 'Oyun'} hesabı`}</span></h4>
      <form class="nickrow" data-f="nick"><label class="nick"><input name="nick" maxlength="16" placeholder="Takma ad" value="${esc(this.nick)}" spellcheck="false" autocomplete="off"></label>${gameButton({ title: 'Adı kaydet', ic: 'checkmark', act: 'nick', extra: 'type="button"' })}</form>
      ${Auth.isGuest ? this.guestNote() : `<button class="outb" data-act="outAsk">Çıkış yap</button>`}`;
  }

  frow(f, right) { return `<div class="frow"><button class="fwho" data-act="person" data-uid="${esc(f.uid)}"><span class="fav">${face(f.doc, 36)}<i class="${f.online ? 'on' : ''}"></i></span><span class="rr1"><b>${esc(f.doc.name)}</b><em>${this.seen(f)}</em></span>${badge(rankOf(f.doc.rp).tier, 30)}</button>${right}</div>`; }
  seen(f) {
    if (f.s === 'wait') return f.mine ? 'Yanıt bekleniyor' : 'Seni eklemek istiyor';
    if (f.online) return f.table ? (f.table.play ? 'Oyunda' : `${f.table.mode === 'classic' ? 'Okey' : '101'} masasında bekliyor`) : 'Çevrimiçi';
    if (!f.seen) return 'Çevrimdışı';
    const m = Math.round((Date.now() - f.seen) / 60000); return m < 60 ? `${Math.max(1, m)} dk önce` : (m < 1440 ? `${Math.round(m / 60)} sa önce` : `${Math.round(m / 1440)} gün önce`);
  }
  dost() {
    const req = Social.requests, fr = Social.friends, sent = Social.sent;
    return `<form class="addf"><label class="nick"><input name="fcode" placeholder="Arkadaş kodu" maxlength="6" value="${esc(this.code)}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>${gameButton({ title: 'Ekle', ic: 'plus', primary: true, enabled: this.code.length === 6, act: 'addCode', extra: 'type="button"' })}</form>
      ${req.length ? `<h4>İstekler</h4>${req.map((f) => this.frow(f, `<button class="mini go" data-act="accept" data-uid="${f.uid}">Kabul et</button><button class="mini" data-act="reject" data-uid="${f.uid}">Sil</button>`)).join('')}` : ''}
      <h4>Arkadaşlarım<span>${fr.length ? `${fr.filter((f) => f.online).length} çevrimiçi / ${fr.length}` : ''}</span></h4>
      ${fr.map((f) => this.frow(f, f.table && !f.table.play ? `<button class="mini go" data-act="joinFriend" data-uid="${f.uid}">Masasına otur</button>` : '')).join('') || `<p class="hempty">Henüz arkadaşın yok. Kodunu paylaş, arkadaşının kodunu yaz ya da masada oyuncunun avatarına dokunup ekle.</p>`}
      ${sent.length ? `<h4>Gönderilen istekler</h4>${sent.map((f) => this.frow(f, `<button class="mini" data-act="reject" data-uid="${f.uid}">Geri al</button>`)).join('')}` : ''}`;
  }

  sira() {
    const me = Auth.uid, list = this.board === 'dunya' ? this.top : [...Social.friends.map((f) => ({ ...f.doc, uid: f.uid })), { ...this.doc, uid: me }].sort((a, b) => (b.rp ?? 0) - (a.rp ?? 0));
    const row = (d, i) => { const r = rankOf(d.rp); return `<button class="lrow ${d.uid === me ? 'me' : ''}" ${d.uid === me ? '' : `data-act="person" data-uid="${esc(d.uid)}"`}><span class="lno n${i + 1}">${i + 1}</span>${face(d, 34)}<span class="rr1"><b>${esc(d.name)}</b><em>${esc(titleOf(d))}</em></span>${badge(r.tier, 32)}<span class="lrp"><b>${gold(d.rp)}</b><em>${r.name}</em></span></button>`; };
    return `${this.segs('board', [['dunya', 'Tüm oyuncular'], ['dost', 'Arkadaşlarım']], this.board)}${!list ? '<div class="spin"></div>' : (list.map(row).join('') || '<p class="hempty">Sıralama ilk maçlarla dolacak.</p>')}
      ${Auth.isGuest && this.board === 'dunya' ? '<p class="hempty">Misafirler sıralamaya girmez; hesabını bağla.</p>' : ''}`;
  }

  pop() {
    if (this.sure) return panel('Çıkış yapılsın mı?', `<div class="mrow">${gameButton({ title: 'Vazgeç', ic: 'xmark', act: 'panelClose' })}${gameButton({ title: 'Çıkış yap', ic: 'arrow.right', primary: true, act: 'out' })}</div>`);
    if (this.buying) { const f = this.buying; return panel(`${f.name} çerçevesi`, `<div class="buyp">${avatar({ name: Auth.name, hue: seatHue(Auth.name), photo: Auth.photo, size: 84, frame: f.id })}<p>${gold(f.gold)} altına alınır, hep senin olur.</p></div><div class="mrow">${gameButton({ title: 'Vazgeç', ic: 'xmark', act: 'panelClose' })}${gameButton({ title: `${gold(f.gold)} altın`, ic: 'checkmark', primary: true, act: 'buyYes' })}</div>`); }
    return this.person ? personPanel(this.person) : '';
  }

  render() {
    if (this.gone) return;
    const put = (sel, h) => { const e = this.$(sel); if (e.h === h) return; const a = this.root.contains(document.activeElement) && document.activeElement.name; const pos = a ? document.activeElement.selectionStart : 0; e.innerHTML = h; e.h = h; if (a) { const i = e.querySelector(`[name="${a}"]`); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } };
    const b = badges();
    put('.rmtitle', TABS.find((t) => t[0] === this.tab)[1]);
    put('.hcard', this.card());
    put('.htabs', TABS.map(([k, t, ic]) => `<button data-act="tab" data-k="${k}" class="${k === this.tab ? 'on' : ''}">${icon(ic, 17)}<span>${t}</span>${b[k] ? `<u>${b[k]}</u>` : ''}</button>`).join(''));
    put('.hbody', this[this.tab]());
    put('.hpop', this.pop());
  }

  destroy() { this.gone = true; for (const f of this.offs) f(); clearTimeout(this.tm); this.root.remove(); }
}

/** Oyuncu kartı (arkadaş, sıralama, masadaki oyuncu). d: users belgesi + uid */
export function personPanel(d) {
  const s = d.st ?? {}, n = (k) => s[k] ?? 0, g = n('ok_g') + n('yb_g'), w = n('ok_w') + n('yb_w'), rel = Social.relation(d.uid), c = colorOf(d), me = d.uid === Auth.uid;
  const t = (a, b) => `<div><b>${b}</b><span>${a}</span></div>`;
  const act = me ? '' : { ok: gameButton({ title: 'Arkadaşlıktan çıkar', ic: 'xmark', act: 'remove', extra: `data-uid="${esc(d.uid)}"` }), wait: gameButton({ title: 'İstek gönderildi', ic: 'hourglass', enabled: false, act: '' }), ask: gameButton({ title: 'İsteği kabul et', ic: 'checkmark', primary: true, act: 'accept', extra: `data-uid="${esc(d.uid)}"` }), block: '' }[rel] ?? gameButton({ title: 'Arkadaş ekle', ic: 'plus', primary: true, act: 'request', extra: `data-uid="${esc(d.uid)}"` });
  return panel('Oyuncu', `<div class="pcrd" style="background:linear-gradient(170deg,${c[1]},${c[2]})">${face(d, 76)}<div><b class="hname">${esc(d.name ?? 'Oyuncu')}</b><em class="htitle">${esc(titleOf(d))}</em>${rankBar(d.rp ?? 0)}</div></div>
    <div class="pstat">${t('maç', gold(g))}${t('kazandı', gold(w))}${t('kazanma', g ? `%${Math.round(w / g * 100)}` : '—')}${t('Okey', gold(n('ok_g')))}${t('101', gold(n('yb_g')))}${t('en uzun seri', gold(n('bs')))}</div>
    ${me ? '' : `<div class="mrow">${act}${rel === 'block' ? '<span class="hempty">Engellendi</span>' : gameButton({ title: 'Engelle', ic: 'hand.raised', act: 'block', extra: `data-uid="${esc(d.uid)}"` })}</div>`}`, 'pers');
}
