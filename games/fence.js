import { backdrop, disc, Grid, INK } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';
import { puzzle, pulse, unique } from '../js/core/logic.js';
import { rampInt } from '../js/core/util.js';

export const needs = () => ({});

export default function fence(ctx) {
  const r = ctx.rand;
  const n = rampInt(ctx.level, 4, 8);
  const N = n + 1;
  const V = n * N; // 前半是橫的邊，後半是直的邊
  const hor = (x, y) => y * n + x;
  const ver = (x, y) => V + y * N + x;
  const around = (x, y) => [hor(x, y), hor(x, y + 1), ver(x, y), ver(x + 1, y)];
  const total = V * 2;
  const ends = (i) => (i < V ? [[i % n, Math.floor(i / n)], [(i % n) + 1, Math.floor(i / n)]] : [[(i - V) % N, Math.floor((i - V) / N)], [(i - V) % N, Math.floor((i - V) / N) + 1]]);
  const oneLoop = (v) => {
    const at = new Map();
    let count = 0;
    v.forEach((x, i) => { if (x) { count++; for (const q of ends(i)) { const k = q.join(); at.set(k, [...(at.get(k) || []), i]); } } });
    if (!count || [...at.values()].some((l) => l.length !== 2)) return false;
    let i = v.findIndex(Boolean);
    let k = ends(i)[0].join();
    let steps = 0;
    const first = i;
    do { k = ends(i).map((q) => q.join()).find((q) => q !== k); i = at.get(k).find((j) => j !== i); steps++; } while (i !== first);
    return steps === count;
  };
  // 一個頂點一個頂點決定往右、往下的邊，數有幾種圍法
  function solutions(clue, cap = 24000) {
    const v = Array(total).fill(0);
    let found = 0;
    let nodes = 0;
    (function dfs(k) {
      if (found > 1 || nodes > cap) return;
      nodes++;
      if (k === N * N) { if (oneLoop(v)) found++; return; }
      const [x, y] = [k % N, Math.floor(k / N)];
      const have = (x ? v[hor(x - 1, y)] : 0) + (y ? v[ver(x, y - 1)] : 0);
      for (const [a, b] of have === 2 ? [[0, 0]] : have ? [[1, 0], [0, 1]] : [[0, 0], [1, 1]]) {
        if ((a && x === n) || (b && y === n)) continue;
        if (x < n) v[hor(x, y)] = a;
        if (y < n) v[ver(x, y)] = b;
        // 右上那格的四條邊都知道了；左下的格子先看會不會超過
        if (x < n && y) { const c = clue[(y - 1) * n + x]; if (c >= 0 && v[hor(x, y - 1)] + a + v[ver(x, y - 1)] + v[ver(x + 1, y - 1)] !== c) continue; }
        if (x < n && y < n) { const c = clue[y * n + x]; if (c >= 0 && (a + b > c || a + b + 2 < c)) continue; }
        dfs(k + 1);
      }
      if (x < n) v[hor(x, y)] = 0;
      if (y < n) v[ver(x, y)] = 0;
    })(0);
    return nodes > cap ? 9 : found;
  }
  function make() {
    // 羊群住的範圍：從中間往外長，不留洞、不只碰到角
    const inside = new Set([Math.floor(n / 2) * n + Math.floor(n / 2)]);
    const is = (x, y) => x >= 0 && y >= 0 && x < n && y < n && inside.has(y * n + x);
    const goal = Math.round(n * n * r.range(0.5, 0.62));
    for (let t = 0; t < 4000 && inside.size < goal; t++) {
      const [x, y] = [r.int(0, n - 1), r.int(0, n - 1)];
      if (is(x, y)) continue;
      const ring = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([a, b]) => is(x + a, y + b));
      const sides = [0, 2, 4, 6].filter((i) => ring[i]).length;
      const turns = ring.filter((q, i) => q !== ring[(i + 1) % 8]).length;
      if (sides && turns === 2 && (sides < 3 || r() < 0.1)) inside.add(y * n + x);
    }
    const v = Array(total).fill(0);
    for (let y = 0; y <= n; y++) for (let x = 0; x < n; x++) v[hor(x, y)] = Number(is(x, y) !== is(x, y - 1));
    for (let y = 0; y < n; y++) for (let x = 0; x <= n; x++) v[ver(x, y)] = Number(is(x, y) !== is(x - 1, y));
    const clue = Array.from({ length: n * n }, (_, i) => around(i % n, Math.floor(i / n)).reduce((s, e) => s + v[e], 0));
    if (!oneLoop(v) || solutions(clue) !== 1) return { v, clue, unique: false };
    let drop = Math.round(n * n * (0.3 + ctx.level * 0.025));
    const end = Date.now() + 500;
    for (const i of r.shuffle([...clue.keys()])) {
      if (!drop || Date.now() > end) break;
      const old = clue[i];
      clue[i] = -1;
      if (solutions(clue, 6000) === 1) drop--; else clue[i] = old;
    }
    return { v, clue, unique: true };
  }
  const { v: sol, clue } = unique(make, 80, 900);
  const grid = new Grid(n, n, [150, 40, 660, 640], 120);
  const pt = ([x, y]) => [grid.x + x * grid.s, grid.y + y * grid.s];
  const mid = (i) => { const [a, b] = ends(i).map(pt); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const mids = sol.map((_, i) => mid(i));
  const count = (v, c) => around(c % n, Math.floor(c / n)).reduce((s, e) => s + v[e], 0);
  return puzzle(ctx, {
    sol, order: [0, 1, 2], mark: 2,
    words: '沿著格線圍出一整圈籬笆，不能分岔、不能斷。數字是那一格四邊有幾段籬笆。再點一下可以畫叉做記號。',
    win: '圍好了，羊一隻也跑不掉。',
    at(p) { let b = [grid.s * 0.45, null]; mids.forEach(([x, y], i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < b[0]) b = [d, i]; }); return b[1]; },
    mid,
    rules: (v) => clue.every((c, i) => c < 0 || count(v, i) === c) && oneLoop(v),
    advise: () => '亮起來的這一段要圍。',
    draw(g, v, ui) {
      backdrop(g, '#7CC95A', 'rgba(255,255,255,.14)', 64);
      const on = v.map((x) => (x === 1 ? 1 : 0));
      if (ui.over) { g.fillStyle = '#DDF3B8'; let k = 0; for (let y = 0; y < n; y++) { k = 0; for (let x = 0; x < n; x++) { k ^= on[ver(x, y)]; if (k) g.fillRect(grid.x + x * grid.s, grid.y + y * grid.s, grid.s + 1, grid.s + 1); } } }
      clue.forEach((c, i) => {
        if (c < 0) return;
        const [x, y] = grid.mid(i % n, Math.floor(i / n));
        const now = count(on, i);
        text(g, `${c}`, x, y + 2, { size: grid.s * 0.48, fill: now === c ? '#2F7A2A' : now > c ? '#E8533F' : '#fff', line: now === c ? null : INK });
      });
      v.forEach((x, i) => {
        const [a, b] = ends(i).map(pt);
        g.lineCap = 'round';
        const seg = (c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
        seg('rgba(18,52,59,.13)', 4);
        if (ui.tip === i) seg(`rgba(255,207,51,${pulse(ui)})`, 24);
        if (x === 1) { seg(INK, 16); seg('#E0A866', 9); }
        if (x === 2) { const [mx, my] = mids[i]; g.strokeStyle = '#B23A2A'; g.lineWidth = 4; for (const k of [1, -1]) { g.beginPath(); g.moveTo(mx - 8, my - 8 * k); g.lineTo(mx + 8, my + 8 * k); g.stroke(); } }
      });
      for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) disc(g, ...pt([x, y]), 8, '#FFF3D1', { line: 3, shine: false });
    },
  });
}
