import { backdrop, INK } from '../js/core/kit.js';
import { card, deck, rank, seek } from '../js/core/cards.js';
import { plate, text } from '../js/core/hud.js';

// [幾層, 牌堆可以翻幾輪]
const LEVELS = [[4, 9], [5, 9], [5, 3], [6, 9], [6, 3], [7, 9], [6, 2], [7, 4], [7, 3], [7, 2]];
export const needs = () => ({});
const S = 96;
const sum = (a, b) => rank(a) + rank(b) + 2;

export default function pyramid(ctx) {
  const r = ctx.rand;
  const [rows, rounds] = LEVELS[ctx.level];
  const spots = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x <= y; x++) spots.push([x, y]);
  const idx = (x, y) => (y * (y + 1)) / 2 + x;
  const top = 26;
  const step = Math.min(74, 420 / rows);
  const at = (i) => [480 + (spots[i][0] - spots[i][1] / 2) * (S + 14) - S / 2, top + spots[i][1] * step];
  // s：p 金字塔（拿走是 -1）、k 牌堆、w 翻開的、turn 還能翻幾輪
  const open = (s, i) => { const [x, y] = spots[i]; return s.p[i] >= 0 && (y === rows - 1 || (s.p[idx(x, y + 1)] < 0 && s.p[idx(x + 1, y + 1)] < 0)); };
  const R = {
    moves(s) {
      const out = [];
      const free = spots.map((_, i) => i).filter((i) => open(s, i));
      const w = s.w.at(-1);
      free.forEach((i, a) => {
        if (rank(s.p[i]) === 12) out.push([i]);
        for (const j of free.slice(a + 1)) if (sum(s.p[i], s.p[j]) === 13) out.push([i, j]);
        if (w !== undefined && sum(s.p[i], w) === 13) out.push([i, 'w']);
      });
      if (w !== undefined && rank(w) === 12) out.push(['w']);
      if (s.k.length || (s.w.length && s.turn > 1)) out.push(['k']);
      return out;
    },
    play(s, m) {
      if (m[0] === 'k') return s.k.length ? { ...s, k: s.k.slice(0, -1), w: [...s.w, s.k.at(-1)] } : { ...s, k: [...s.w].reverse(), w: [], turn: s.turn - 1 };
      const n = { ...s, p: [...s.p] };
      for (const i of m) if (i === 'w') n.w = n.w.slice(0, -1); else n.p[i] = -1;
      return n;
    },
    id: (s) => `${s.p.join()}|${s.k.join()}|${s.w.join()}|${s.turn}`,
    score: (s) => -s.p.filter((c) => c >= 0).length * 10 + s.turn * 3 - s.w.length * 0.05,
    done: (s) => s.p.every((c) => c < 0),
  };
  const deal = () => { const d = r.shuffle(deck()); return { p: d.splice(0, spots.length), k: d, w: [], turn: rounds }; };
  let s = deal();
  let plan = seek(s, R, 12000);
  for (let k = 0; k < 60 && !plan; k++) { s = deal(); plan = seek(s, R, 12000); }
  const past = [];
  let sel = null;
  let tip = null;
  let over = false;
  ctx.say('把加起來是 13 的兩張拿走，J 是 11、Q 是 12，K 一張就能拿。金字塔拿光就過關。');
  const STOCK = [270, 560];
  const WASTE = [410, 560];
  const where = (i) => (i === 'w' ? WASTE : i === 'k' ? STOCK : at(i));
  const val = (i) => (i === 'w' ? s.w.at(-1) : s.p[i]);
  function make(m) {
    past.push(s);
    plan = plan && plan[0]?.join() === m.join() ? plan.slice(1) : null;
    if (m[0] !== 'k') { for (const i of m) { const [x, y] = where(i); ctx.fx.spray(x + S / 2, y + 60, 7, { color: ['#fff', '#FFCF33'], speed: 200 }); } ctx.audio.coin(m.length * 3); } else ctx.audio.chip();
    s = R.play(s, m);
    sel = tip = null;
    ctx.setProgress(s.p.filter((c) => c < 0).length / s.p.length);
    if (R.done(s)) { over = true; ctx.finish('金字塔拆光了。'); } else if (!R.moves(s).length) ctx.say('沒有牌可以配了，反悔幾步換個拿法。');
  }
  const lead = () => { if (!plan) plan = seek(s, R, 30000); return plan?.[0]; };
  return {
    css: 'pointer',
    down(p) {
      if (over) return;
      const inside = ([x, y]) => p.x > x && p.x < x + S && p.y > y && p.y < y + S * 1.4;
      if (inside(STOCK)) { if (s.k.length || (s.w.length && s.turn > 1)) make(['k']); else ctx.audio.thud(); return; }
      let hit = s.w.length && inside(WASTE) ? 'w' : null;
      spots.forEach((_, i) => { if (open(s, i) && inside(at(i))) hit = i; });
      if (hit === null) { sel = null; return; }
      if (rank(val(hit)) === 12) { make([hit]); return; }
      if (sel !== null && sel !== hit && sum(val(sel), val(hit)) === 13) { make(hit === 'w' ? [sel, hit] : sel === 'w' ? [hit, sel] : [sel, hit].sort((a, b) => a - b)); return; }
      sel = sel === hit ? null : hit;
      ctx.audio.pluck();
    },
    undo() { if (!past.length || over) return; s = past.pop(); plan = null; sel = tip = null; ctx.audio.chip(); ctx.event('undo'); },
    hint() { if (over) return; tip = lead(); ctx.say(tip ? (tip[0] === 'k' ? '翻一張牌。' : '拿亮起來的牌。') : '這樣拿會拿不完，反悔幾步看看。'); },
    bot() { const m = lead(); if (!m || over) return null; const i = m.length > 1 && sel === m[0] ? m[1] : m[0]; const [x, y] = where(i); return { tap: [x + S / 2, y + S * 1.4 - 10] }; },
    draw(g) {
      backdrop(g, '#C98B4E', 'rgba(255,255,255,.08)');
      spots.forEach((_, i) => { if (s.p[i] >= 0) { const [x, y] = at(i); card(g, s.p[i], x, y - (sel === i ? 8 : 0), S, { dim: !open(s, i), glow: sel === i || tip?.includes(i) ? '#FFCF33' : null }); } });
      for (const q of [STOCK, WASTE]) { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 3; g.beginPath(); g.roundRect(...q, S, S * 1.4, 9); g.stroke(); }
      if (s.k.length) card(g, 100, ...STOCK, S, { glow: tip?.[0] === 'k' ? '#FFCF33' : null }); else if (s.turn > 1) text(g, '再翻', STOCK[0] + S / 2, STOCK[1] + 66, { size: 30 });
      if (s.w.length) card(g, s.w.at(-1), WASTE[0], WASTE[1] - (sel === 'w' ? 8 : 0), S, { glow: sel === 'w' || tip?.includes('w') ? '#FFCF33' : null });
      plate(g, 540, 580, 180, 44, `牌堆剩 ${s.k.length}`, { size: 23 });
      plate(g, 540, 634, 180, 44, rounds > 8 ? '不限輪數' : `還能翻 ${s.turn} 輪`, { size: 23, color: INK });
    },
  };
}
