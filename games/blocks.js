import { backdrop, COLORS, Grid, tile } from '../js/core/kit.js';
import { Floats, plate } from '../js/core/hud.js';
import { rampInt } from '../js/core/util.js';

const N = 8;
const BASE = ['1', '11', '111', '1111', '11111', '11/11', '111/111', '111/111/111', '10/11', '100/111', '110/011', '111/010', '100/100/111'];
const SHAPES = [...new Set(BASE.flatMap((q) => {
  let m = q.split('/').map((l) => [...l].map(Number));
  const out = [];
  for (let k = 0; k < 4; k++) { out.push(m, m.map((l) => [...l].reverse())); m = m[0].map((_, i) => m.map((l) => l[i]).reverse()); }
  return out.map((s) => s.map((l) => l.join('')).join('/'));
}))].map((q) => q.split('/').flatMap((l, y) => [...l].map((c, x) => (c === '1' ? [x, y] : null)).filter(Boolean)));
export const needs = () => ({});

export default function blocks(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  const goal = free ? Infinity : rampInt(ctx.level, 8, 36);
  const grid = new Grid(N, N, [40, 40, 640, 640], 80);
  let board = Array(N * N).fill(null);
  // 後面的關卡一開始就有瓦礫
  if (!free) for (const i of r.shuffle([...board.keys()]).slice(0, ctx.level * 2)) board[i] = '#A9B8BC';
  const floats = new Floats();
  const fits = (b, s, x, y) => s.every(([a, c]) => x + a < N && y + c < N && x + a >= 0 && y + c >= 0 && !b[(y + c) * N + x + a]);
  function put(b, s, x, y, col) {
    const out = [...b];
    for (const [a, c] of s) out[(y + c) * N + x + a] = col;
    const full = [];
    for (let k = 0; k < N; k++) for (const l of [Array.from({ length: N }, (_, i) => k * N + i), Array.from({ length: N }, (_, i) => i * N + k)]) if (l.every((i) => out[i])) full.push(l);
    const cells = new Set(full.flat());
    for (const i of cells) out[i] = null;
    return { b: out, n: full.length, cells };
  }
  // 盤面好不好放：空的地方愈完整愈好
  const rate = (b) => { let v = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const e = !b[y * N + x]; if (x && e !== !b[y * N + x - 1]) v -= 1; if (y && e !== !b[(y - 1) * N + x]) v -= 1; if (e) v += 0.7; if (e && x < N - 2 && y < N - 2 && fits(b, SHAPES9, x, y)) v += 0.6; } return v; };
  const SHAPES9 = SHAPES.find((s) => s.length === 9);
  const places = (b, s) => { const out = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (fits(b, s, x, y)) out.push([x, y]); return out; };
  const top = (b, s) => places(b, s).map(([x, y]) => { const q = put(b, s, x, y, '#fff'); return { x, y, b: q.b, v: rate(q.b) + q.n * 6 }; }).sort((a, c) => c.v - a.v)[0];
  let hand = [];
  let lines = 0;
  let combo = 0;
  let turns = 0;
  function deal() {
    turns++;
    // 發的三塊至少有一種順序放得完；無限模式玩久了就不保證
    for (let k = 0; k < 40; k++) {
      hand = Array.from({ length: 3 }, () => ({ s: r.pick(SHAPES), c: COLORS[r.int(0, 7)], used: false }));
      if (free && r() < turns / 60) return;
      let b = board;
      if (hand.every((h) => { const q = top(b, h.s); if (q) b = q.b; return q; })) return;
    }
  }
  deal();
  let drag = null;
  let tip = null;
  let flash = [];
  let over = false;
  const size = (s) => [Math.max(...s.map((q) => q[0])) + 1, Math.max(...s.map((q) => q[1])) + 1];
  const slot = (i) => [820, 130 + i * 225];
  ctx.say(`把積木拖進格子，排滿一整排或一整行就消掉。${free ? '放不下就結束。' : `消掉 ${goal} 條就過關。`}`);
  // 手上的積木對到哪一格
  const spot = (h, x, y) => { const [w, t] = size(h.s); return [Math.round((x - grid.x) / grid.s - w / 2), Math.round((y - grid.y) / grid.s - t / 2)]; };
  const centre = (h, x, y) => { const [w, t] = size(h.s); return [grid.x + (x + w / 2) * grid.s, grid.y + (y + t / 2) * grid.s]; };
  function plan() { let best = null; for (const h of hand) if (!h.used) { const q = top(board, h.s); if (!q) continue; const rest = hand.filter((o) => o !== h && !o.used).every((o) => places(q.b, o.s).length); const v = q.v + (rest ? 40 : 0); if (!best || v > best.v) best = { h, ...q, v }; } return best; }
  return {
    css: 'grab',
    get state() { return { lines, hand }; },
    down(p) { if (over || p.x < 700) return; const i = Math.max(0, Math.min(2, Math.floor((p.y - 18) / 225))); if (hand[i].used) return; drag = { h: hand[i], x: p.x, y: p.y, up: p.touch ? 90 : 0 }; ctx.audio.pluck(); },
    move(p) { if (drag) { drag.x = p.x; drag.y = p.y; } },
    up() {
      if (!drag) return;
      const { h } = drag;
      const [x, y] = spot(h, drag.x, drag.y - drag.up);
      drag = null;
      if (!fits(board, h.s, x, y)) { ctx.audio.thud(); return; }
      const q = put(board, h.s, x, y, h.c);
      flash = [...q.cells].map((i) => ({ i, t: 1, c: board[i] || h.c }));
      board = q.b; h.used = true; tip = null;
      ctx.audio.click();
      if (q.n) {
        combo++;
        lines += q.n;
        ctx.audio.coin(combo + q.n);
        floats.add(q.n > 1 ? `一次 ${q.n} 條！` : combo > 1 ? `連續 ${combo} 次` : '消掉了', 360, 330, '#FFCF33', 48);
        if (free) ctx.score(lines);
        ctx.setProgress(lines / goal);
        if (lines >= goal) { over = true; ctx.finish(`消掉 ${lines} 條，盤面好乾淨。`); return; }
      } else combo = 0;
      if (hand.every((o) => o.used)) deal();
      if (!hand.some((o) => !o.used && places(board, o.s).length)) { over = true; ctx.fail(free ? '沒有地方放了。' : `沒有地方放了，還差 ${goal - lines} 條。`); }
    },
    hint() { tip = plan(); if (tip) ctx.say('可以放在亮起來的地方。'); },
    bot() { if (over) return null; const q = plan(); if (!q) return null; return { drag: [slot(hand.indexOf(q.h)), centre(q.h, q.x, q.y)], n: 3 }; },
    update(dt) { floats.update(dt); for (const f of flash) f.t -= dt * 2.6; flash = flash.filter((f) => f.t > 0); },
    draw(g) {
      backdrop(g, '#3D6FA8', 'rgba(255,255,255,.08)');
      grid.frame(g, '#234A78', 12);
      const s = grid.s;
      const cell = (x, y, z, c) => tile(g, x + 1.5, y + 1.5, z - 3, z - 3, c, { r: z * 0.14, line: z * 0.05 });
      board.forEach((c, i) => { const [x, y] = [grid.x + (i % N) * s, grid.y + Math.floor(i / N) * s]; if (c) cell(x, y, s, c); else { g.fillStyle = '#2D5788'; g.beginPath(); g.roundRect(x + 3, y + 3, s - 6, s - 6, 8); g.fill(); } });
      const ghost = (h, x, y, a) => { g.globalAlpha = a; for (const [q, w] of h.s) cell(grid.x + (x + q) * s, grid.y + (y + w) * s, s, h.c); g.globalAlpha = 1; };
      if (tip && !tip.h.used) ghost(tip.h, tip.x, tip.y, 0.55);
      for (const f of flash) { g.globalAlpha = f.t; const z = s * (1 + (1 - f.t) * 0.4); const [x, y] = grid.mid(f.i % N, Math.floor(f.i / N)); cell(x - z / 2, y - z / 2, z, '#fff'); g.globalAlpha = 1; }
      hand.forEach((h, i) => {
        const [cx, cy] = slot(i);
        tile(g, cx - 104, cy - 100, 208, 200, '#5A8AC0', { r: 18, line: 4, shine: false });
        if (h.used || drag?.h === h) return;
        const [w, t] = size(h.s);
        const z = Math.min(40, 180 / Math.max(w, t));
        for (const [q, y] of h.s) cell(cx + (q - w / 2) * z, cy + (y - t / 2) * z, z, h.c);
      });
      if (drag) {
        const { h } = drag;
        const [x, y] = [drag.x, drag.y - drag.up];
        const q = spot(h, x, y);
        if (fits(board, h.s, ...q)) ghost(h, ...q, 0.4);
        const [w, t] = size(h.s);
        for (const [a, b] of h.s) cell(x + (a - w / 2) * s, y + (b - t / 2) * s, s, h.c);
      }
      plate(g, 720, 4, 200, 24, free ? `消掉 ${lines} 條` : `${lines} / ${goal} 條`, { size: 18 });
      floats.draw(g);
    },
  };
}
