import { ARROWS, backdrop, codeOf, COLORS, Grid, SIDES, swiper, tile } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';
import { near } from '../js/core/kit.js';

const LEVELS = [[3, 80], [4, 30], [4, 60], [4, 110], [4, 170], [4, 260], [5, 80], [5, 160], [5, 300], [5, 500]];
export const needs = () => ({});

export default function slide15(ctx) {
  const r = ctx.rand;
  const [n, mix] = LEVELS[ctx.level];
  const grid = new Grid(n, n, [150, 40, 660, 640], 180);
  const b = Array.from({ length: n * n }, (_, i) => (i + 1) % (n * n));
  let hole = n * n - 1;
  // 記住怎麼打亂的，倒著走就是答案
  const trail = [];
  const pos = b.map((_, v) => [(v - 1 + n * n) % (n * n) % n, Math.floor(((v - 1 + n * n) % (n * n)) / n)]);
  function shift([dx, dy]) { // 空格往 (dx, dy) 走
    const [x, y] = [hole % n + dx, Math.floor(hole / n) + dy];
    if (!grid.has(x, y)) return false;
    const j = grid.i(x, y);
    [b[hole], b[j]] = [b[j], b[hole]];
    hole = j;
    const last = trail.at(-1);
    if (last && last[0] === -dx && last[1] === -dy) trail.pop(); else trail.push([dx, dy]);
    return true;
  }
  while (trail.length < mix) { const d = r.pick(SIDES); const last = trail.at(-1); if (!last || last[0] !== -d[0] || last[1] !== -d[1]) shift(d); }
  b.forEach((v, i) => { if (v) pos[v] = [i % n, Math.floor(i / n)]; });
  let over = false;
  let tip = 0;
  ctx.say(`把數字從 1 排到 ${n * n - 1}。點空格旁邊的方塊，它就會滑過去，同一排也可以一次推好幾塊。`);
  const right = () => b.filter((v, i) => v && v === i + 1).length;
  function done() {
    ctx.setProgress(right() / (n * n - 1));
    if (right() === n * n - 1) { over = true; ctx.finish('照順序排好了。'); }
  }
  function go([dx, dy]) { if (over) return; if (shift([-dx, -dy])) { tip = 0; ctx.audio.chip(); done(); } else ctx.audio.thud(); }
  function press(q) {
    if (over || !q) return;
    const [hx, hy] = [hole % n, Math.floor(hole / n)];
    if (q[0] !== hx && q[1] !== hy) { ctx.audio.thud(); return; }
    const d = [Math.sign(q[0] - hx), Math.sign(q[1] - hy)];
    if (!d[0] && !d[1]) return;
    while (hole !== grid.i(...q)) shift(d);
    tip = 0;
    ctx.audio.chip();
    done();
  }
  const answer = () => { const [dx, dy] = trail.at(-1); return [hole % n - dx, Math.floor(hole / n) - dy]; };
  const sw = swiper(go);
  let moved = false;
  return {
    css: 'pointer',
    keys: Object.keys(ARROWS),
    key(c) { go(ARROWS[c]); },
    down(p) { moved = false; sw.down(p); },
    move(p) { if (p.down) { const h = hole; sw.move(p); if (h !== hole) moved = true; } },
    up(p) { sw.up(); if (!moved) press(grid.at(p)); },
    hint() { if (!over && trail.length) { tip = b[grid.i(...answer())]; ctx.say(`移動 ${tip} 號。`); } },
    bot() { return trail.length ? { tap: grid.mid(...answer()) } : null; },
    update(dt) { for (let i = 0; i < n * n; i++) if (b[i]) { const q = pos[b[i]]; q[0] = near(q[0], i % n, dt * 14); q[1] = near(q[1], Math.floor(i / n), dt * 14); } },
    draw(g) {
      backdrop(g, '#D98B5F');
      grid.frame(g, '#7A4A2E', 14);
      for (let v = 1; v < n * n; v++) {
        const [x, y] = grid.mid(...pos[v]);
        const s = grid.s - 6;
        const good = b[v - 1] === v;
        tile(g, x - s / 2, y - s / 2, s, s, v === tip ? '#fff' : COLORS[Math.floor((v - 1) / n)], { r: 14 });
        text(g, String(v), x, y + 4, { size: s * 0.48, fill: v === tip ? '#E8533F' : '#fff' });
        if (good) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x + s * 0.36, y + s * 0.36, s * 0.05, 0, 7); g.fill(); }
      }
    },
  };
}
