import { ARROWS, backdrop, codeOf, Grid, swiper, tile } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { clamp, lerp } from '../js/core/util.js';

const LEVELS = [[4, 256], [3, 64], [4, 512], [3, 128], [5, 1024], [4, 1024], [5, 2048], [3, 256], [4, 2048], [5, 4096]];
const FILL = ['#FFF3D1', '#FFE79A', '#FFCF33', '#FF9F4A', '#F27B4B', '#E8533F', '#F2789F', '#B497D6', '#7E6BC9', '#5CC3E8', '#2E8FD0', '#1F7A55'];
export const needs = () => ({});

// 往一個方向推，回傳新盤面、每塊怎麼移動、合出多少分
export function push(b, n, [dx, dy]) {
  const out = Array(n * n).fill(0);
  const moves = [];
  let gain = 0;
  let moved = false;
  for (let a = 0; a < n; a++) {
    let to = 0;
    let last = -1;
    for (let k = 0; k < n; k++) {
      const spot = (t) => (dx ? a * n + (dx > 0 ? n - 1 - t : t) : (dy > 0 ? n - 1 - t : t) * n + a);
      const i = spot(k);
      if (!b[i]) continue;
      if (last >= 0 && out[spot(last)] === b[i]) { out[spot(last)] *= 2; gain += out[spot(last)]; moves.push([i, spot(last), b[i], true]); last = -1; moved = true; } else {
        out[spot(to)] = b[i];
        moves.push([i, spot(to), b[i], false]);
        if (spot(to) !== i) moved = true;
        last = to++;
      }
    }
  }
  return moved ? { b: out, moves, gain } : null;
}
const DIRS = Object.values(ARROWS);
const rate = (b, n) => {
  let v = 0;
  let empty = 0;
  for (let i = 0; i < n * n; i++) {
    if (!b[i]) { empty++; continue; }
    const [x, y] = [i % n, Math.floor(i / n)];
    const l = Math.log2(b[i]);
    v += b[i] * l * 4 ** -(y + (y % 2 ? n - 1 - x : x) / n) * 0.6; // 大的往上排成蛇形
    if (x + 1 < n && b[i + 1]) v -= Math.abs(l - Math.log2(b[i + 1])) * 14;
    if (y + 1 < n && b[i + n]) v -= Math.abs(l - Math.log2(b[i + n])) * 14;
  }
  return v + empty * 60;
};
function think(b, n, depth) {
  let best = [-1e9, null];
  for (const d of DIRS) {
    const q = push(b, n, d);
    if (!q) continue;
    let v = rate(q.b, n);
    if (depth) {
      const free = q.b.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);
      const some = free.filter((_, i) => i % Math.ceil(free.length / 6) === 0);
      v = some.reduce((s, i) => { const c = [...q.b]; c[i] = 2; return s + think(c, n, depth - 1)[0]; }, 0) / some.length;
    }
    if (v > best[0]) best = [v, d];
  }
  return best;
}

export default function twenty48(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  const [n, goal] = free ? [4, Infinity] : LEVELS[ctx.level];
  const grid = new Grid(n, n, [150, 80, 660, 620], 170);
  let b = Array(n * n).fill(0);
  let moves = [];
  let t = 1;
  let born = -1;
  let score = 0;
  let over = false;
  let tip = null;
  const add = () => { const free = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0); born = r.pick(free); b[born] = r() < 0.9 ? 2 : 4; };
  add();
  add();
  ctx.say(free ? '滑動或按方向鍵。沒有目標，一直合到塞滿為止。' : `滑動或按方向鍵，數字一樣的會合起來。合出 ${goal} 就過關。`);
  function go(d) {
    if (over || t < 0.6) return;
    const q = push(b, n, d);
    if (!q) { ctx.audio.thud(); return; }
    tip = null;
    b = q.b;
    moves = q.moves;
    score += q.gain;
    if (free) ctx.score(score);
    t = 0;
    add();
    const top = Math.max(...b);
    if (q.gain) ctx.audio.tone({ f: 260 + Math.log2(q.gain) * 60, t: 0.1, gain: 0.25, type: 'triangle' }); else ctx.audio.chip();
    ctx.setProgress((Math.log2(top) - 1) / (Math.log2(goal) - 1));
    if (top >= goal) {
      over = true;
      const [x, y] = grid.mid(b.indexOf(top) % n, Math.floor(b.indexOf(top) / n));
      ctx.fx.sparkle(x, y, 12, 90);
      ctx.finish(`合出 ${top} 了，一共 ${score} 分。`);
    } else if (!DIRS.some((k) => push(b, n, k))) { over = true; ctx.fail(free ? `塞滿了，最大合到 ${top}。` : `塞滿了，最大合到 ${top}，目標是 ${goal}。`); }
  }
  const box = (g, v, x, y, k = 1) => {
    const s = (grid.s - 12) * k;
    const l = Math.log2(v);
    tile(g, x - s / 2, y - s / 2, s, s, FILL[clamp(l - 1, 0, 11)], { r: 14 });
    text(g, String(v), x, y + 4, { size: s * (v > 99999 ? 0.24 : v > 9999 ? 0.28 : v > 999 ? 0.34 : v > 99 ? 0.42 : 0.52), fill: l < 4 ? '#12343B' : '#fff', line: l < 4 ? null : '#12343B' });
  };
  return {
    css: 'grab',
    keys: Object.keys(ARROWS),
    key(c) { go(ARROWS[c]); },
    ...swiper(go),
    hint() { if (!over) { tip = think(b, n, 1)[1]; ctx.say(`往${{ ArrowUp: '上', ArrowDown: '下', ArrowLeft: '左', ArrowRight: '右' }[codeOf(tip)]}推。大的數字集中在同一個角落比較好合。`); } },
    bot() { return t < 0.6 ? null : { key: codeOf(think(b, n, 1)[1] || [1, 0]) }; },
    update(dt) { t = Math.min(1, t + dt * 9); },
    draw(g) {
      backdrop(g, '#2F8F83');
      plate(g, 150, 16, 200, 50, free ? `最大 ${Math.max(...b)}` : `目標 ${goal}`, { fill: '#FFCF33' });
      plate(g, 610, 16, 200, 50, `${score} 分`);
      grid.frame(g, '#1D5F5B', 12);
      for (let i = 0; i < n * n; i++) { const [x, y] = grid.mid(i % n, Math.floor(i / n)); tile(g, x - grid.s / 2 + 6, y - grid.s / 2 + 6, grid.s - 12, grid.s - 12, '#3E857E', { r: 14, line: 0, shine: false }); }
      if (t < 1) for (const [a, to, v] of moves) { const [p, q] = [grid.mid(a % n, Math.floor(a / n)), grid.mid(to % n, Math.floor(to / n))]; box(g, v, lerp(p[0], q[0], t), lerp(p[1], q[1], t)); }
      else b.forEach((v, i) => { if (v) box(g, v, ...grid.mid(i % n, Math.floor(i / n))); });
    },
  };
}
