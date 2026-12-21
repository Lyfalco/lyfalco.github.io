// Hamleler — OkeyMasa/Engine/Moves.swift ile birebir. JSON biçimi Swift Codable ile aynı (docs/PROTOKOL.md).
// Hamle: { t: 'draw'|'take'|'show'|'next'|'giveBack' } | { t:'discard'|'finish', id } | { t:'open'|'openPairs', melds }
//        | { t:'lay', ids } | { t:'add', id, meld }
import { Seats } from './core.js';
import { Move101Error } from './game101.js';

export function encodeMove(m) {
  switch (m.t) {
    case 'discard': case 'finish': return JSON.stringify({ [m.t]: { _0: m.id } });
    case 'open': case 'openPairs': return JSON.stringify({ [m.t]: { _0: m.melds } });
    case 'lay': return JSON.stringify({ lay: { _0: m.ids } });
    case 'add': return JSON.stringify({ add: { _0: m.id, meld: m.meld } });
    default: return JSON.stringify({ [m.t]: {} });
  }
}

export function decodeMove(s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s;
  const t = Object.keys(o)[0], v = o[t];
  switch (t) {
    case 'discard': case 'finish': return { t, id: v._0 };
    case 'open': case 'openPairs': return { t, melds: v._0 };
    case 'lay': return { t, ids: v._0 };
    case 'add': return { t, id: v._0, meld: v.meld };
    default: return { t };
  }
}

/** Kısa metin (testlerde Swift izleriyle karşılaştırmak için). */
export function moveText(m) {
  switch (m.t) {
    case 'discard': case 'finish': return `${m.t}:${m.id}`;
    case 'open': case 'openPairs': return `${m.t}:${m.melds.map((x) => x.join(',')).join('|')}`;
    case 'lay': return `lay:${m.ids.join(',')}`;
    case 'add': return `add:${m.id}>${m.meld}`;
    default: return m.t;
  }
}

const tileOf = (g, p, id) => g.hands[p].find((t) => t.id === id) ?? null;

/** Klasik: geçersizse hiçbir şey değişmez, false. */
export function applyClassic(g, m, p) {
  if (m.t === 'next') { if (g.phase !== 'handOver') return false; g.nextHand(); return true; }
  if (p !== g.current) return false;
  switch (m.t) {
    case 'draw': if (g.phase !== 'draw') return false; g.drawFromDeck(p); return true;
    case 'take':
      if (!(g.phase === 'draw' && g.topDiscard(Seats.prev(p)))) return false;
      return g.takeDiscard(p) !== null;
    case 'show': if (!g.canShowIndicator(p)) return false; g.showIndicator(p); return true;
    case 'discard': {
      const t = tileOf(g, p, m.id);
      if (!(g.phase === 'discard' && t)) return false;
      g.discard(p, t); return true;
    }
    case 'finish': {
      const t = tileOf(g, p, m.id);
      if (!(t && g.canFinish(p, t))) return false;
      g.finish(p, t); return true;
    }
    default: return false;
  }
}

function tiles101(g, p, ids) {
  const out = [];
  for (const id of ids) { const t = tileOf(g, p, id); if (!t) return null; out.push(t); }
  return out;
}

/** 101: geçersizse Move101Error atar. */
export function execute101(g, m, p) {
  if (m.t === 'next') { if (g.phase !== 'handOver') throw new Move101Error('wrongPhase'); g.nextHand(); return; }
  if (p !== g.current) throw new Move101Error('notYourTurn');
  const need = (x) => { if (x == null) throw new Move101Error('invalidMeld'); return x; };
  switch (m.t) {
    case 'draw': if (g.phase !== 'draw') throw new Move101Error('wrongPhase'); g.drawFromDeck(p); return;
    case 'take': need(g.takeDiscard(p)); return;
    case 'giveBack': if (!g.canReturnTaken) throw new Move101Error('wrongPhase'); g.returnTaken(p); return;
    case 'open': g.open(p, m.melds.map((ids) => need(tiles101(g, p, ids)))); return;
    case 'openPairs': g.openPairs(p, m.melds.map((ids) => need(tiles101(g, p, ids)))); return;
    case 'lay': g.lay(p, need(tiles101(g, p, m.ids))); return;
    case 'add': g.add(p, need(tiles101(g, p, [m.id])?.[0]), m.meld); return;
    case 'discard': g.discard(p, need(tiles101(g, p, [m.id])?.[0])); return;
    default: return;
  }
}

export function apply101(g, m, p) {
  try { execute101(g, m, p); return true; } catch (e) { if (e instanceof Move101Error) return false; throw e; }
}
