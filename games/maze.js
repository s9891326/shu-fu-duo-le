import { ARROWS, backdrop, codeOf, Grid, near, pic, route, SIDES } from '../js/core/kit.js';
import { plate } from '../js/core/hud.js';
import { TAU } from '../js/core/util.js';

// [欄, 列, 幾塊起司, 是不是暗的]
const LEVELS = [[14, 10, 3], [17, 12, 3], [12, 9, 3, 1], [19, 14, 4], [21, 15, 4], [16, 11, 4, 1], [24, 17, 5], [19, 14, 5, 1], [27, 19, 6], [23, 16, 5, 1]];
export const needs = () => ({ assets: ['maze/mouse.svg', 'maze/cheese.svg'] });

export default function maze(ctx) {
  const r = ctx.rand;
  const [cols, rows, cheeses, dark] = LEVELS[ctx.level];
  const grid = new Grid(cols, rows, [24, 66, 912, 636], 100);
  const open = new Set();
  const door = (a, b) => [a.join(), b.join()].sort().join('|');
  const seen = new Set(['0,0']);
  const stack = [[0, 0]];
  while (stack.length) {
    const [x, y] = stack.at(-1);
    const n = r.shuffle(SIDES).map(([a, b]) => [x + a, y + b]).find((q) => grid.has(...q) && !seen.has(q.join()));
    if (!n) { stack.pop(); continue; }
    open.add(door([x, y], n));
    seen.add(n.join());
    stack.push(n);
  }
  // 多打通幾面牆，走錯不用整條退回來
  for (let k = 0; k < (cols * rows) / 14; k++) { const [x, y] = [r.int(0, cols - 2), r.int(0, rows - 2)]; open.add(door([x, y], r() < 0.5 ? [x + 1, y] : [x, y + 1])); }
  const goes = (a, b) => open.has(door(a, b));
  const steps = (q) => SIDES.map(([a, b]) => [q[0] + a, q[1] + b]).filter((n) => goes(q, n));
  const spots = [[cols - 1, rows - 1], ...r.shuffle(Array.from({ length: cols * rows }, (_, i) => [i % cols, Math.floor(i / cols)]).filter(([x, y]) => x + y > 4 && x + y < cols + rows - 2)).slice(0, cheeses - 1)];
  const food = spots.map(([x, y]) => ({ x, y, got: false }));
  const me = { x: 0, y: 0, vx: 0, vy: 0, face: 1 };
  const trail = [];
  let over = false;
  let tip = null;
  let t = 0;
  ctx.say(`帶老鼠去吃 ${cheeses} 塊起司。按住要去的方向，或用方向鍵。`);
  const still = () => Math.abs(me.vx - me.x) + Math.abs(me.vy - me.y) < 0.02;
  const way = () => food.filter((f) => !f.got).map((f) => route([me.x, me.y], ([x, y]) => x === f.x && y === f.y, steps)).sort((a, b) => a.length - b.length)[0];
  function go([dx, dy]) {
    if (over || !goes([me.x, me.y], [me.x + dx, me.y + dy])) return false;
    me.x += dx;
    me.y += dy;
    if (dx) me.face = dx;
    trail.push([me.x, me.y]);
    if (trail.length > 400) trail.shift();
    return true;
  }
  return {
    css: 'pointer',
    keys: Object.keys(ARROWS),
    hint() { if (!over) { tip = way().slice(0, 9); ctx.say('往亮起來的路走。'); } },
    bot() { if (over) return null; const w = way(); return { hold: w && w[1] ? [codeOf([w[1][0] - me.x, w[1][1] - me.y])] : [] }; },
    update(dt, p) {
      t += dt;
      const v = dt * 9;
      me.vx = near(me.vx, me.x, v);
      me.vy = near(me.vy, me.y, v);
      if (over || !still()) return;
      const f = food.find((q) => !q.got && q.x === me.x && q.y === me.y);
      if (f) {
        f.got = true;
        tip = null;
        const n = food.filter((q) => q.got).length;
        ctx.audio.coin(n * 2);
        ctx.fx.sparkle(...grid.mid(f.x, f.y), 5, 30);
        ctx.setProgress(n / cheeses);
        if (n === cheeses) { over = true; ctx.finish('起司全部吃光，走出迷宮了。'); return; }
      }
      for (const [c, d] of Object.entries(ARROWS)) if (ctx.keys.has(c) && go(d)) return;
      if (!p.down) return;
      const [x, y] = grid.mid(me.x, me.y);
      const [dx, dy] = [p.x - x, p.y - y];
      if (Math.hypot(dx, dy) < grid.s * 0.55) return;
      const a = [Math.sign(dx), 0];
      const b = [0, Math.sign(dy)];
      const [one, two] = Math.abs(dx) > Math.abs(dy) ? [a, b] : [b, a];
      if (!go(one) && Math.min(Math.abs(dx), Math.abs(dy)) > grid.s * 0.55) go(two);
    },
    draw(g) {
      backdrop(g, '#6FA36B');
      const s = grid.s;
      grid.frame(g, '#F6E7C4', 6);
      g.fillStyle = 'rgba(232,83,63,.16)';
      for (const [x, y] of trail) { g.beginPath(); g.arc(...grid.mid(x, y), s * 0.12, 0, TAU); g.fill(); }
      if (tip) { g.fillStyle = 'rgba(255,207,51,.75)'; for (const q of tip) { g.beginPath(); g.arc(...grid.mid(...q), s * 0.2, 0, TAU); g.fill(); } }
      g.strokeStyle = '#1F5A45';
      g.lineWidth = Math.max(5, s * 0.14);
      g.lineCap = 'round';
      g.beginPath();
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const [a, b] = [grid.x + x * s, grid.y + y * s];
        if (x < cols - 1 && !goes([x, y], [x + 1, y])) { g.moveTo(a + s, b); g.lineTo(a + s, b + s); }
        if (y < rows - 1 && !goes([x, y], [x, y + 1])) { g.moveTo(a, b + s); g.lineTo(a + s, b + s); }
      }
      g.stroke();
      for (const f of food) if (!f.got) { const [x, y] = grid.mid(f.x, f.y); pic(g, ctx.img('maze/cheese.svg'), x, y + Math.sin(t * 4 + f.x) * 2, s * 0.72); }
      const [mx, my] = grid.mid(me.vx, me.vy);
      pic(g, ctx.img('maze/mouse.svg'), mx, my, s * 0.8, { flip: me.face });
      if (dark && !over) {
        const k = g.createRadialGradient(mx, my, s * 1.6, mx, my, s * 3.6);
        k.addColorStop(0, 'rgba(18,30,50,0)');
        k.addColorStop(1, 'rgba(18,30,50,.94)');
        g.fillStyle = k;
        g.fillRect(grid.x - 6, grid.y - 6, cols * s + 12, rows * s + 12);
        for (const f of food) if (!f.got) { g.globalAlpha = 0.35; pic(g, ctx.img('maze/cheese.svg'), ...grid.mid(f.x, f.y), s * 0.6); g.globalAlpha = 1; }
      }
      plate(g, 400, 10, 160, 44, `${food.filter((f) => f.got).length} / ${cheeses} 塊`, { size: 24 });
    },
  };
}
