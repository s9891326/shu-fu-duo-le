import { backdrop, COLORS, disc, INK } from '../js/core/kit.js';
import { plate } from '../js/core/hud.js';
import { clamp, rampInt, TAU } from '../js/core/util.js';

export const needs = () => ({});

export default function untangle(ctx) {
  const r = ctx.rand;
  const n = rampInt(ctx.level, 8, 24);
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const hits = (a, b, c, d) => side(a, b, c) * side(a, b, d) < -1e-6 && side(c, d, a) * side(c, d, b) < -1e-6;
  // 先排好不打結的樣子，再把圖釘打散
  const home = [];
  const gap = 560 / Math.sqrt(n);
  for (let k = 0; home.length < n; k++) { const q = [r.range(80, 880), r.range(80, 640)]; if (home.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > gap * Math.max(0.4, 1 - k / 3000))) home.push(q); }
  const pairs = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) pairs.push([a, b, Math.hypot(home[a][0] - home[b][0], home[a][1] - home[b][1])]);
  pairs.sort((a, b) => a[2] - b[2]);
  const far = (a, b) => home.every((q, k) => k === a || k === b || Math.abs(side(home[a], home[b], q)) / Math.hypot(home[a][0] - home[b][0], home[a][1] - home[b][1]) > 16 || (q[0] - home[a][0]) * (q[0] - home[b][0]) + (q[1] - home[a][1]) * (q[1] - home[b][1]) > 0);
  const ropes = [];
  const most = Math.round(n * (1.35 + ctx.level * 0.05));
  for (const pass of [0, 1]) for (const [a, b] of pairs) {
    if (ropes.length >= most || ropes.some(([c, d]) => (a === c && b === d) || hits(home[a], home[b], home[c], home[d])) || !far(a, b)) continue;
    const deg = (k) => ropes.filter((q) => q.includes(k)).length;
    if (pass || deg(a) < 2 || deg(b) < 2) ropes.push([a, b]);
  }
  const tangles = (at) => { const bad = new Set(); let c = 0; ropes.forEach(([a, b], i) => { for (let j = i + 1; j < ropes.length; j++) { const [e, f] = ropes[j]; if (hits(at[a], at[b], at[e], at[f])) { bad.add(i).add(j); c++; } } }); return [c, bad]; };
  let at;
  do { const order = r.shuffle([...Array(n).keys()]); at = home.map((_, i) => { const a = (order[i] / n) * TAU; return [480 + Math.cos(a) * 400, 360 + Math.sin(a) * 290]; }); } while (tangles(at)[0] < n / 2);
  let [knots, bad] = tangles(at);
  const first = knots;
  const past = [];
  let held = null;
  let tip = null;
  let turn = 0;
  let clock = 0;
  let over = false;
  ctx.say('拖動圖釘，把毛線解開，直到沒有任何兩條線交叉。');
  return {
    css: 'grab',
    down(p) { if (over) return; const list = at.map((q, i) => [Math.hypot(q[0] - p.x, q[1] - p.y), i]).sort((a, b) => a[0] - b[0]); if (list[0][0] > (ctx.narrow ? 60 : 44)) return; held = list[0][1]; past.push([held, at[held]]); tip = null; ctx.audio.pluck(); },
    move(p) { if (held === null || !p.down) return; at[held] = [clamp(p.x, 28, 932), clamp(p.y, 28, 692)]; [knots, bad] = tangles(at); ctx.setProgress(1 - knots / first); },
    up() { if (held === null) return; held = null; ctx.audio.click(); if (!knots) { over = true; ctx.finish('毛線都解開了，好順。'); } },
    undo() { const q = past.pop(); if (!q || over) return; at[q[0]] = q[1]; [knots, bad] = tangles(at); ctx.event('undo'); },
    hint() { const i = [...bad].flatMap((k) => ropes[k]).find((k) => Math.hypot(at[k][0] - home[k][0], at[k][1] - home[k][1]) > 30); if (i !== undefined) { tip = i; ctx.say('把這顆圖釘拉到虛線圈圈那裡。'); } },
    bot() { if (over || turn >= n) return null; const i = turn++; return { drag: [at[i], home[i]], n: 6 }; },
    update(dt) { clock += dt; },
    draw(g) {
      backdrop(g, '#FFE9C9', 'rgba(201,139,78,.16)');
      g.lineCap = 'round';
      ropes.forEach(([a, b], i) => { for (const [c, w] of [[INK, bad.has(i) ? 11 : 10], [bad.has(i) ? '#E8533F' : '#6CBF4B', 5]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...at[a]); g.lineTo(...at[b]); g.stroke(); } });
      if (tip !== null) { g.strokeStyle = INK; g.lineWidth = 4; g.setLineDash([8, 8]); g.beginPath(); g.moveTo(...at[tip]); g.lineTo(...home[tip]); g.stroke(); g.beginPath(); g.arc(...home[tip], 26, 0, TAU); g.stroke(); g.setLineDash([]); }
      at.forEach(([x, y], i) => disc(g, x, y, (held === i ? 23 : 18) + (tip === i ? Math.sin(clock * 7) * 4 : 0), COLORS[i % 9]));
      plate(g, 14, 12, 150, 42, `還有 ${knots} 處`, { size: 22 });
    },
  };
}
