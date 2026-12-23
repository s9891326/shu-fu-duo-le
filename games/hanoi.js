import { backdrop, COLORS, tile } from '../js/core/kit.js';
import { plate } from '../js/core/hud.js';

// [幾個圓盤, 起點打亂]
const LEVELS = [[3, 0], [4, 1], [4, 0], [5, 1], [5, 0], [6, 1], [6, 0], [7, 1], [7, 0], [8, 1]];
const X = [190, 480, 770];
const FLOOR = 610;
export const needs = () => ({});

// 從任何排法出發，下一步該搬哪個
export function next(where, goal = 2) {
  let to = goal;
  let move = null;
  for (let d = where.length - 1; d >= 0; d--) if (where[d] !== to) { move = [d, where[d], to]; to = 3 - where[d] - to; }
  return move;
}

export default function hanoi(ctx) {
  const [n, mixed] = LEVELS[ctx.level];
  const where = Array.from({ length: n }, () => (mixed ? ctx.rand.int(0, 2) : 0)); // 0 是最小的
  if (mixed) where[n - 1] = 0;
  const count = () => { let k = 0; const w = [...where]; for (let m = next(w); m; m = next(w)) { w[m[0]] = m[2]; k++; } return k; };
  const least = count();
  const h = Math.min(52, 400 / n);
  const at = where.map(() => [0, 0]);
  const spot = (d) => { let below = 0; for (let k = d + 1; k < n; k++) if (where[k] === where[d]) below++; return [X[where[d]], FLOOR - h * (below + 0.5)]; };
  where.forEach((_, d) => { at[d] = spot(d); });
  let held = null;
  let steps = 0;
  let over = false;
  let tip = null;
  let from = -1;
  ctx.say('把圓盤全部搬到右邊的柱子。一次搬一個，大的不能壓在小的上面。');
  const top = (p) => where.indexOf(p);
  const peg = (p) => (p.x < 335 ? 0 : p.x < 625 ? 1 : 2);
  function drop(p) {
    const d = held;
    held = null;
    if (p === where[d]) { ctx.audio.thud(); return; }
    if (top(p) >= 0 && top(p) < d) { ctx.audio.hurt(); ctx.say('大的不能壓在小的上面。'); return; }
    where[d] = p;
    steps++;
    tip = null;
    ctx.audio.hit({ f: 700 + (n - d) * 90, q: 3, t: 0.08, gain: 0.4 });
    ctx.setProgress(1 - count() / Math.max(least, count()));
    if (where.every((w) => w === 2)) { over = true; if (steps <= least) ctx.event('least'); ctx.finish(steps <= least ? `只用 ${steps} 步，一步都沒多。` : `搬完了，用了 ${steps} 步，最少是 ${least} 步。`); }
  }
  return {
    css: 'pointer',
    down(p) {
      if (over) return;
      from = -1;
      const k = peg(p);
      if (held !== null) { drop(k); return; }
      if (top(k) >= 0) { held = top(k); from = k; ctx.audio.pluck(); }
    },
    up(p) { if (held !== null && from >= 0 && peg(p) !== from) drop(peg(p)); }, // 直接拖過去也可以
    hint() { const m = next(where); if (m && !over) { tip = m; ctx.say(`把第 ${m[1] + 1} 根最上面的搬到第 ${m[2] + 1} 根。`); } },
    bot() { const m = next(where); return m && { tap: [X[held === null ? m[1] : m[2]], 400] }; },
    update(dt, p) {
      for (let d = 0; d < n; d++) {
        const [x, y] = held === d ? [p.down ? p.x : X[where[d]], 130] : spot(d);
        at[d][0] += (x - at[d][0]) * Math.min(1, dt * 18);
        at[d][1] += (y - at[d][1]) * Math.min(1, dt * 18);
      }
    },
    draw(g) {
      backdrop(g, '#C9A3D9');
      tile(g, 40, FLOOR, 880, 50, '#A9714B');
      X.forEach((x, i) => {
        tile(g, x - 11, 180, 22, FLOOR - 180, i === 2 ? '#FFCF33' : '#C98B4E');
        if (tip && (i === tip[1] || i === tip[2])) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x - 135, 160, 270, FLOOR - 160); }
      });
      at.forEach(([x, y], d) => { const w = 70 + ((d + 1) / n) * 190; tile(g, x - w / 2, y - h / 2 + 2, w, h - 4, COLORS[d % 9], { r: h / 2 }); });
      plate(g, 370, 24, 220, 50, `${steps} 步／最少 ${least}`, { size: 24 });
    },
  };
}
