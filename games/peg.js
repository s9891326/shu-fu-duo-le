import { backdrop, COLORS, disc, Grid } from '../js/core/kit.js';
import { plate } from '../js/core/hud.js';
import { TAU } from '../js/core/util.js';

const LEVELS = [8, 10, 11, 12, 14, 16, 17, 18, 20, 23];
const N = 7;
const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N && ((x > 1 && x < 5) || (y > 1 && y < 5));
const JUMPS = [];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(x, y) && inside(x + 2 * dx, y + 2 * dy)) JUMPS.push([x + y * N, x + dx + (y + dy) * N, x + 2 * dx + (y + 2 * dy) * N]);
export const needs = () => ({});

const can = (b, [a, m, c]) => b[a] && b[m] && !b[c];
const jump = (b, [a, m, c]) => { b[a] = b[m] = false; b[c] = true; };
// 找出剩一顆的走法；limit 用完就放棄
export function solve(start, limit = 150000) {
  const bad = new Set();
  let n = limit;
  const go = (b, left) => {
    if (left === 1) return [];
    const id = b.reduce((s, v) => s + (v ? '1' : '0'), '');
    if (bad.has(id) || --n < 0) return null;
    for (const j of JUMPS) { if (!can(b, j)) continue; const c = [...b]; jump(c, j); const rest = go(c, left - 1); if (rest) return [j, ...rest]; }
    bad.add(id);
    return null;
  };
  return go(start, start.filter(Boolean).length);
}

export default function peg(ctx) {
  const r = ctx.rand;
  const goal = LEVELS[ctx.level];
  // 從最後一顆倒著跳回去，擺出來的一定解得開
  let b;
  let plan;
  for (;;) {
    b = Array(N * N).fill(false);
    b[24] = true;
    plan = [];
    while (plan.length < goal - 1) {
      const back = JUMPS.filter(([a, m, c]) => !b[a] && !b[m] && b[c]);
      if (!back.length) break;
      const j = r.pick(back);
      b[j[0]] = b[j[1]] = true;
      b[j[2]] = false;
      plan.unshift(j);
    }
    if (plan.length === goal - 1) break;
  }
  const grid = new Grid(N, N, [140, 20, 680, 680], 100);
  const past = [];
  let sel = -1;
  let over = false;
  let tip = null;
  let t = 0;
  const left = () => b.filter(Boolean).length;
  const at = (i) => grid.mid(i % N, Math.floor(i / N));
  ctx.say('跳過旁邊一顆到空洞裡，被跳過的就拿走。最後只留一顆。');
  function press(i) {
    if (over) return;
    if (b[i]) { sel = i; ctx.audio.pluck(); return; }
    const j = JUMPS.find((q) => q[0] === sel && q[2] === i && can(b, q));
    if (!j) { ctx.audio.thud(); return; }
    past.push([...b]);
    plan = plan && plan[0]?.join() === j.join() ? plan.slice(1) : null;
    jump(b, j);
    sel = i;
    tip = null;
    ctx.audio.pop();
    ctx.fx.spray(...at(j[1]), 8, { color: COLORS[j[1] % 6], speed: 200 });
    ctx.setProgress(1 - (left() - 1) / (goal - 1));
    if (left() === 1) { over = true; ctx.finish('只剩一顆，漂亮。'); } else if (!JUMPS.some((q) => can(b, q))) ctx.say(`沒得跳了，還剩 ${left()} 顆。按「反悔一步」退回去試試。`);
  }
  const lead = () => { if (!plan) plan = solve(b); return plan?.[0]; };
  return {
    css: 'pointer',
    down(p) { const q = grid.at(p); if (q && inside(...q)) press(grid.i(...q)); },
    up(p) { const q = grid.at(p); if (q && sel >= 0 && inside(...q) && !b[grid.i(...q)]) press(grid.i(...q)); },
    undo() { if (!past.length || over) return; b = past.pop(); plan = null; sel = -1; tip = null; ctx.audio.chip(); ctx.event('undo'); ctx.setProgress(1 - (left() - 1) / (goal - 1)); },
    hint() { if (over) return; tip = lead(); if (tip) sel = tip[0]; ctx.say(tip ? '這一顆跳到圈起來的洞。' : '這樣走剩不到一顆了，反悔幾步再試。'); },
    bot() { const j = lead(); return j && { tap: at(sel === j[0] ? j[2] : j[0]) }; },
    update(dt) { t += dt; },
    draw(g) {
      backdrop(g, '#7DB9A8');
      disc(g, 480, 360, 345, '#A9714B', { shine: false, line: 7 });
      for (let i = 0; i < N * N; i++) {
        if (!inside(i % N, Math.floor(i / N))) continue;
        const [x, y] = at(i);
        disc(g, x, y, 20, '#6E4526', { shine: false, line: 3 });
        if (b[i]) disc(g, x, y - (i === sel ? 6 : 0), i === sel ? 38 : 33, COLORS[i % 6]);
        const ok = sel >= 0 && JUMPS.some((q) => q[0] === sel && q[2] === i && can(b, q));
        if (ok || i === tip?.[2]) { g.strokeStyle = i === tip?.[2] ? '#FFCF33' : 'rgba(255,255,255,.7)'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 30 + Math.sin(t * 5) * 2, 0, TAU); g.stroke(); }
      }
      plate(g, 16, 20, 130, 48, `剩 ${left()} 顆`, { size: 24 });
    },
  };
}
