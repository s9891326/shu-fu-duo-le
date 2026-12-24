import { backdrop, disc, Grid, INK, pic, tile } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';
import { puzzle, pulse, unique } from '../js/core/logic.js';
import { rampInt } from '../js/core/util.js';

export const needs = () => ({ assets: ['tents/tree.svg', 'tents/tent.svg'] });

export default function tents(ctx) {
  const r = ctx.rand;
  const n = rampInt(ctx.level, 6, 12);
  const want = Math.round(n * n * 0.2);
  const xy = (i) => [i % n, Math.floor(i / n)];
  const side = (i) => { const [x, y] = xy(i); return [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => x + a >= 0 && x + a < n && y + b >= 0 && y + b < n).map(([a, b]) => i + a + b * n); };
  const touch = (i, j) => { const [[a, b], [c, d]] = [xy(i), xy(j)]; return Math.abs(a - c) < 2 && Math.abs(b - d) < 2; };
  const { tree, sol, rows, cols } = unique(() => {
    const tree = new Set();
    const tent = [];
    for (const i of r.shuffle([...Array(n * n).keys()])) {
      if (tent.length >= want) break;
      if (tree.has(i) || tent.some((j) => touch(i, j))) continue;
      const spot = side(i).filter((j) => !tree.has(j) && !tent.includes(j));
      if (!spot.length) continue;
      tent.push(i); tree.add(r.pick(spot));
    }
    const rows = Array(n).fill(0); const cols = Array(n).fill(0);
    for (const i of tent) { cols[i % n]++; rows[Math.floor(i / n)]++; }
    // 替每棵樹找帳篷，數出不同的擺法
    const seen = new Set();
    let nodes = 0;
    const [R, C, put, left] = [[...rows], [...cols], [], [...tree]];
    (function dfs() {
      if (seen.size > 1 || ++nodes > 30000) return;
      if (!left.length) { seen.add([...put].sort((a, b) => a - b).join()); return; }
      let best = null;
      for (const t of left) { const c = side(t).filter((i) => !tree.has(i) && R[Math.floor(i / n)] && C[i % n] && !put.some((j) => touch(i, j))); if (!best || c.length < best[1].length) best = [t, c]; if (!c.length) return; }
      const [t, c] = best;
      const k = left.indexOf(t);
      left.splice(k, 1);
      for (const i of c) { put.push(i); R[Math.floor(i / n)]--; C[i % n]--; dfs(); put.pop(); R[Math.floor(i / n)]++; C[i % n]++; }
      left.splice(k, 0, t);
    })();
    return { tree, sol: Array.from({ length: n * n }, (_, i) => Number(tent.includes(i))), rows, cols, unique: seen.size === 1 && nodes <= 30000 };
  }, 300, 900);
  const grid = new Grid(n, n, [190, 70, 620, 620], 96);
  const sum = (v, k, down) => { let s = 0; for (let i = 0; i < n; i++) s += v[down ? i * n + k : k * n + i]; return s; };
  // 每棵樹都分得到一頂不同的帳篷
  const paired = (v) => { const by = new Map(); const go = (t, seen) => side(t).some((i) => { if (!v[i] || seen.has(i)) return false; seen.add(i); if (!by.has(i) || go(by.get(i), seen)) { by.set(i, t); return true; } return false; }); return [...tree].every((t) => go(t, new Set())); };
  return puzzle(ctx, {
    sol, fixed: sol.map((_, i) => tree.has(i)), order: [0, 1, 2], mark: 2,
    words: '每棵樹旁邊（上下左右）搭一頂自己的帳篷，帳篷之間不能相碰，斜的也不行。外圍數字是那一排有幾頂。',
    win: '營地搭好了，生火烤棉花糖。',
    at(p) { const q = grid.at(p); return q && grid.i(...q); },
    mid: (i) => grid.mid(i % n, Math.floor(i / n)),
    bad: (v) => { const on = v.map((q, i) => (q ? i : -1)).filter((i) => i >= 0); return on.filter((i) => !side(i).some((j) => tree.has(j)) || on.some((j) => j !== i && touch(i, j))); },
    rules: (v) => rows.every((c, k) => sum(v, k) === c) && cols.every((c, k) => sum(v, k, true) === c) && paired(v),
    advise: () => '這裡搭一頂帳篷。',
    draw(g, v, ui) {
      backdrop(g, '#5E9E4B', 'rgba(255,255,255,.1)');
      const s = grid.s;
      const on = v.map((q) => Number(q === 1));
      v.forEach((q, i) => {
        const [x, y] = grid.mid(...xy(i));
        tile(g, x - s / 2 + 1.5, y - s / 2 + 1.5, s - 3, s - 3, ui.bad.has(i) ? '#F29A8E' : q === 2 ? '#8CC26E' : ui.tip === i ? `rgba(255,207,51,${pulse(ui)})` : '#CBEBA6', { r: 7, line: 0, shine: false });
        if (tree.has(i)) pic(g, ctx.img('tents/tree.svg'), x, y, s * 0.88);
        else if (q === 1) pic(g, ctx.img('tents/tent.svg'), x, y, s * 0.86 * (ui.last === i ? 0.6 + 0.4 * ui.t : 1));
        else if (q === 2) disc(g, x, y, s * 0.07, '#5E9E4B', { line: 0, shine: false });
      });
      for (let k = 0; k < n; k++) for (const down of [false, true]) {
        const [a, b] = [sum(on, k, down), (down ? cols : rows)[k]];
        const [x, y] = down ? [grid.x + (k + 0.5) * s, grid.y - 30] : [grid.x - 32, grid.y + (k + 0.5) * s];
        text(g, `${b}`, x, y, { size: Math.min(36, s * 0.55), fill: a === b ? '#BFE8A0' : a > b ? '#FF8A78' : '#fff', line: INK });
      }
    },
  });
}
