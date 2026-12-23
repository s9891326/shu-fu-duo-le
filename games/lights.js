import { backdrop, disc, Grid, tile } from '../js/core/kit.js';
import { TAU } from '../js/core/util.js';

const LEVELS = [[4, 5], [4, 8], [5, 6], [5, 9], [5, 13], [6, 10], [6, 15], [6, 20], [7, 18], [7, 28]];
export const needs = () => ({});

export default function lights(ctx) {
  const r = ctx.rand;
  const [n, mix] = LEVELS[ctx.level];
  const grid = new Grid(n, n, [140, 30, 680, 660], 170);
  const on = Array(n * n).fill(false);
  const glow = Array(n * n).fill(0);
  const todo = new Set(); // 還要按哪些
  function press(x, y) {
    const i = grid.i(x, y);
    if (!todo.delete(i)) todo.add(i);
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (grid.has(x + a, y + b)) on[grid.i(x + a, y + b)] = !on[grid.i(x + a, y + b)];
  }
  do { for (const i of r.shuffle([...on.keys()]).slice(0, mix)) press(i % n, Math.floor(i / n)); } while (!on.some(Boolean));
  const most = on.filter(Boolean).length;
  let over = false;
  let tip = null;
  let t = 0;
  ctx.say('按一盞燈，它和上下左右都會切換。把燈全部關掉就可以睡了。');
  return {
    css: 'pointer',
    down(p) {
      const q = grid.at(p);
      if (!q || over) return;
      press(...q);
      tip = null;
      ctx.audio.click();
      const left = on.filter(Boolean).length;
      ctx.audio.tone({ f: 700 - left * 20, t: 0.08, gain: 0.15 });
      ctx.setProgress(Math.max(0, 1 - left / most));
      if (!left) { over = true; ctx.finish('全部關好了，晚安。'); }
    },
    hint() { const [i] = todo; if (!over && i !== undefined) { tip = i; ctx.say('按這一盞。'); } },
    bot() { const [i] = todo; return i === undefined ? null : { tap: grid.mid(i % n, Math.floor(i / n)) }; },
    update(dt) { t += dt; on.forEach((v, i) => { glow[i] += ((v ? 1 : 0) - glow[i]) * Math.min(1, dt * 14); }); },
    draw(g) {
      backdrop(g, '#26345C', 'rgba(255,255,255,.06)');
      grid.frame(g, '#1A2442', 12);
      on.forEach((_, i) => {
        const [x, y] = grid.mid(i % n, Math.floor(i / n));
        const s = grid.s - 8;
        tile(g, x - s / 2, y - s / 2, s, s, '#3A4A78', { shine: false });
        if (glow[i] > 0.02) { g.fillStyle = `rgba(255,220,110,${glow[i] * 0.35})`; g.beginPath(); g.arc(x, y, s * 0.47, 0, TAU); g.fill(); }
        disc(g, x, y, s * 0.3, `rgb(${70 + 185 * glow[i]},${84 + 123 * glow[i]},${130 - 79 * glow[i]})`);
        if (i === tip) { g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, s * (0.38 + Math.sin(t * 6) * 0.03), 0, TAU); g.stroke(); }
      });
    },
  };
}
