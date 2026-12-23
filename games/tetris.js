import { backdrop, Grid, tile } from '../js/core/kit.js';
import { KEYS } from '../js/core/arcade.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { ramp } from '../js/core/util.js';

// [要消幾排, 一開始墊幾排亂的]
const LEVELS = [[8, 0], [8, 3], [10, 0], [10, 4], [12, 4], [14, 0], [14, 6], [16, 4], [18, 6], [20, 7]];
const N = 10;
const M = 20;
const SHAPES = [['....', 'XXXX', '....', '....'], ['XX', 'XX'], ['.X.', 'XXX', '...'], ['X..', 'XXX', '...'], ['..X', 'XXX', '...'], ['.XX', 'XX.', '...'], ['XX.', '.XX', '...']]
  .map((s) => ({ n: s.length, cells: s.flatMap((row, y) => [...row].map((c, x) => (c === 'X' ? [x, y] : null)).filter(Boolean)) }));
const FILL = ['#5CC3E8', '#FFCF33', '#B497D6', '#4A7FD6', '#FF9F4A', '#6CBF4B', '#E8533F', '#9FB2B8'];
export const needs = () => ({});
const spin = ({ n, cells }) => ({ n, cells: cells.map(([x, y]) => [n - 1 - y, x]) });

export default function tetris(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  const [goal, junk] = free ? [Infinity, 0] : LEVELS[ctx.level];
  const pace = () => (free ? Math.max(0.05, 0.75 * 0.86 ** Math.floor(done / 10)) : ramp(ctx.level, 0.8, 0.22)); // 幾秒掉一格
  const grid = new Grid(N, M, [290, 14, 380, 692], 34);
  const b = Array.from({ length: M }, (_, y) => { const hole = r.int(0, N - 1); return Array.from({ length: N }, (__, x) => (y >= M - junk && x !== hole && r() < 0.88 ? 8 : 0)); });
  let bag = [];
  const take = () => { if (!bag.length) bag = r.shuffle([0, 1, 2, 3, 4, 5, 6]); return bag.pop(); };
  let next = [take(), take(), take()];
  let now = null;
  let fall = 0;
  let rest = 0;
  let done = 0;
  let flash = null;
  let over = false;
  let grab = null;
  let slide = 0;
  let plan = null;
  const floats = new Floats();
  const fits = (s, x, y) => s.cells.every(([a, c]) => x + a >= 0 && x + a < N && y + c < M && (y + c < 0 || !b[y + c][x + a]));
  function spawn() {
    const k = next.shift();
    next.push(take());
    const s = SHAPES[k];
    now = { k, s, x: Math.floor((N - s.n) / 2), y: s.n === 2 ? 0 : -1 };
    if (!fits(s, now.x, now.y)) { over = true; now = null; ctx.fail(free ? '疊到頂了。' : `疊到頂了，還差 ${goal - done} 排。`); }
    fall = rest = 0;
    plan = null;
  }
  const shift = (d) => { if (!now || !fits(now.s, now.x + d, now.y)) return false; now.x += d; rest = 0; ctx.audio.click(); return true; };
  function rotate() {
    if (!now) return;
    const s = spin(now.s);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, -1], [2, 0], [-2, 0]]) if (fits(s, now.x + dx, now.y + dy)) { Object.assign(now, { s, x: now.x + dx, y: now.y + dy }); rest = 0; ctx.audio.pluck(); return; }
  }
  const floor = (s, x, y) => { while (fits(s, x, y + 1)) y++; return y; };
  function lock() {
    for (const [a, c] of now.s.cells) if (now.y + c >= 0) b[now.y + c][now.x + a] = now.k + 1;
    ctx.audio.thud();
    now = null;
    const full = b.map((row, y) => (row.every(Boolean) ? y : -1)).filter((y) => y >= 0);
    if (!full.length) { spawn(); return; }
    flash = { rows: full, t: 0.22 };
    done += full.length;
    ctx.audio.coin(full.length * 4);
    for (const y of full) for (let x = 0; x < N; x++) ctx.fx.spray(...grid.mid(x, y), 2, { color: ['#fff', FILL[(b[y][x] || 1) - 1]], speed: 200 });
    floats.add(['一排', '兩排！', '三排！！', '四排！！！'][full.length - 1], 480, grid.y + full[0] * grid.s, '#FFCF33', 34 + full.length * 6);
    if (full.length === 4) ctx.event('quad');
    ctx.setProgress(done / goal);
    if (free) { ctx.score(done); if (Math.floor(done / 10) > Math.floor((done - full.length) / 10)) floats.add('變快了！', 480, 300, '#FF9A8A', 44); }
  }
  const slam = () => { if (now) { now.y = floor(now.s, now.x, now.y); lock(); } };
  spawn();
  ctx.say(`排滿一整排就會消掉，${free ? '每消十排會變快一次' : `消 ${goal} 排過關`}。左右移動、上鍵旋轉、空白鍵直接落下；手機左右拖、點一下旋轉、往下甩落下。`);
  // 找最平整、洞最少的放法
  function best() {
    let top = [-Infinity];
    let s = now.s;
    for (let q = 0; q < 4; q++, s = spin(s)) for (let x = -2; x < N; x++) {
      if (!fits(s, x, now.y) && !fits(s, x, now.y - 1)) continue;
      const y = floor(s, x, Math.min(now.y, fits(s, x, now.y) ? now.y : now.y - 1));
      const c = b.map((row) => [...row]);
      let out = false;
      for (const [a, e] of s.cells) if (y + e < 0) out = true; else c[y + e][x + a] = 1;
      if (out) continue;
      const kept = c.filter((row) => !row.every(Boolean));
      const lines = M - kept.length;
      const h = Array.from({ length: N }, (_, i) => { const t = kept.findIndex((row) => row[i]); return t < 0 ? 0 : kept.length - t; });
      const holes = kept.reduce((n, row, i) => n + row.filter((v, j) => !v && i > 0 && kept.slice(0, i).some((q2) => q2[j])).length, 0);
      const v = lines * 0.76 - h.reduce((m, q2) => m + q2, 0) * 0.51 - holes * 0.36 * 2 - h.reduce((m, q2, i) => m + (i ? Math.abs(q2 - h[i - 1]) : 0), 0) * 0.18;
      if (v > top[0]) top = [v, q, x];
    }
    return top;
  }
  return {
    timed: true,
    css: 'pointer',
    keys: [...KEYS, 'Space', 'KeyX'],
    key(code) { if (over || flash) return; slide = -0.16; if (code === 'ArrowLeft') shift(-1); else if (code === 'ArrowRight') shift(1); else if (code === 'ArrowUp' || code === 'KeyX') rotate(); else if (code === 'Space') slam(); },
    down(p) { grab = { x: p.x, y: p.y, x0: p.x, y0: p.y, t: 0, moved: false }; },
    move(p) {
      if (!grab || !p.down || !now) return;
      while (Math.abs(p.x - grab.x) > 34) { const d = Math.sign(p.x - grab.x); shift(d); grab.x += d * 34; grab.moved = true; }
      if (p.y - grab.y0 > 40) grab.moved = true;
    },
    up(p) {
      if (!grab || !now) { grab = null; return; }
      if (p.y - grab.y0 > 70 && grab.t < 0.35) slam(); else if (!grab.moved) rotate();
      grab = null;
    },
    bot() {
      if (over || !now) return null;
      if (!plan) { const [, q, x] = best(); plan = { q: q || 0, x: x ?? now.x }; }
      if (plan.q) { plan.q--; return { key: 'ArrowUp' }; }
      if (plan.x !== now.x && !plan.stuck) { const from = now.x; plan.stuck = plan.last === from; plan.last = from; return { key: plan.x < from ? 'ArrowLeft' : 'ArrowRight' }; }
      return { key: 'Space' };
    },
    update(dt) {
      floats.update(dt);
      if (grab) grab.t += dt;
      if (flash) {
        flash.t -= dt;
        if (flash.t > 0) return;
        const rows = new Set(flash.rows);
        const kept = b.filter((_, y) => !rows.has(y));
        while (kept.length < M) kept.unshift(Array(N).fill(0));
        kept.forEach((row, y) => { b[y] = row; });
        flash = null;
        if (done >= goal) { over = true; ctx.finish(`消了 ${done} 排。`); } else spawn();
        return;
      }
      if (over || !now) return;
      slide += dt;
      if (slide > 0.05) { slide = 0; if (ctx.keys.has('ArrowLeft')) shift(-1); else if (ctx.keys.has('ArrowRight')) shift(1); }
      const soft = ctx.keys.has('ArrowDown');
      fall += dt / (soft ? Math.min(0.04, pace()) : pace());
      while (fall >= 1 && now) { fall--; if (fits(now.s, now.x, now.y + 1)) { now.y++; rest = 0; } }
      if (now && !fits(now.s, now.x, now.y + 1)) { rest += dt; if (rest > 0.45) lock(); }
    },
    draw(g) {
      backdrop(g, '#33356B', 'rgba(255,255,255,.05)');
      grid.frame(g, '#1C1E45', 8);
      const s = grid.s;
      const cell = (x, y, k, a = 1) => { if (y < 0) return; g.globalAlpha = a; tile(g, grid.x + x * s + 1, grid.y + y * s + 1, s - 2, s - 2, FILL[k - 1], { r: 6, line: 3 }); g.globalAlpha = 1; };
      g.strokeStyle = 'rgba(255,255,255,.06)';
      g.lineWidth = 2;
      for (let x = 1; x < N; x++) { g.beginPath(); g.moveTo(grid.x + x * s, grid.y); g.lineTo(grid.x + x * s, grid.y + M * s); g.stroke(); }
      b.forEach((row, y) => row.forEach((k, x) => { if (k) cell(x, y, k, flash?.rows.includes(y) ? Math.max(0, flash.t / 0.22) : 1); }));
      if (now) {
        const y = floor(now.s, now.x, now.y);
        for (const [a, c] of now.s.cells) cell(now.x + a, y + c, now.k + 1, 0.25);
        for (const [a, c] of now.s.cells) cell(now.x + a, now.y + c, now.k + 1);
      }
      plate(g, 60, 80, 180, 60, free ? `${done} 排` : `${Math.min(done, goal)} / ${goal} 排`, { fill: '#FFCF33' });
      text(g, '接下來', 810, 60, { size: 26 });
      next.forEach((k, i) => { const q = SHAPES[k]; for (const [a, c] of q.cells) tile(g, 810 + (a - q.n / 2) * 28, 100 + i * 110 + c * 28, 26, 26, FILL[k], { r: 5, line: 3 }); });
      floats.draw(g);
    },
  };
}
