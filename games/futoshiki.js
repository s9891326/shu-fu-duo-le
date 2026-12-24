import { backdrop, Button, Grid, INK, tile } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';
import { puzzle, pulse } from '../js/core/logic.js';

const SIZES = [4, 5, 5, 5, 6, 6, 6, 7, 7, 7];
export const needs = () => ({});

export default function futoshiki(ctx) {
  const r = ctx.rand;
  const n = SIZES[ctx.level];
  const rows = r.shuffle([...Array(n).keys()]);
  const cols = r.shuffle([...Array(n).keys()]);
  const name = r.shuffle([...Array(n).keys()]);
  const sol = Array.from({ length: n * n }, (_, i) => name[(rows[Math.floor(i / n)] + cols[i % n]) % n] + 1);
  const pairs = [];
  for (let i = 0; i < n * n; i++) { if (i % n < n - 1) pairs.push([i, i + 1]); if (i < n * (n - 1)) pairs.push([i, i + n]); }
  // 大於小於：[小的, 大的]
  const signs = r.shuffle(pairs).slice(0, Math.round(pairs.length * (0.5 - ctx.level * 0.012))).map(([a, b]) => (sol[a] < sol[b] ? [a, b] : [b, a]));
  const sees = sol.map((_, i) => sol.map((_, j) => j).filter((j) => j !== i && (j % n === i % n || Math.floor(j / n) === Math.floor(i / n))));
  function count(given) {
    let found = 0;
    let nodes = 0;
    const v = sol.map((q, i) => (given[i] ? q : 0));
    const can = (i) => { let m = 0; for (let q = 1; q <= n; q++) if (sees[i].every((j) => v[j] !== q) && signs.every(([a, b]) => (a === i ? q < (v[b] || n + 1) : b === i ? q > v[a] : true))) m |= 1 << q; return m; };
    (function dfs() {
      if (found > 1 || ++nodes > 1500) return;
      let best = null;
      for (let i = 0; i < n * n; i++) if (!v[i]) { const m = can(i); const c = m.toString(2).replaceAll('0', '').length; if (!c) return; if (!best || c < best[1]) best = [i, c, m]; }
      if (!best) { found++; return; }
      for (let q = 1; q <= n; q++) if (best[2] & (1 << q)) { v[best[0]] = q; dfs(); v[best[0]] = 0; }
    })();
    return nodes > 1500 ? 9 : found;
  }
  const given = sol.map(() => true);
  const end = Date.now() + 900;
  for (const i of r.shuffle([...sol.keys()])) { if (Date.now() > end) break; given[i] = false; if (count(given) !== 1) given[i] = true; }
  // 前面幾關多給一點
  r.shuffle(given.map((q, i) => (q ? -1 : i)).filter((i) => i >= 0)).slice(0, Math.max(0, 3 - ctx.level)).forEach((i) => { given[i] = true; });
  const grid = new Grid(n, n, [170, 20, 620, 590], 130);
  const w = 74;
  const pad = [...Array(n + 1).keys()].map((q) => new Button(480 - ((n + 1) * (w + 10)) / 2 + ((q + n) % (n + 1)) * (w + 10), 632, w, 72, q ? `${q}` : '擦掉', q));
  return puzzle(ctx, {
    sol, fixed: given, pad,
    words: `每一排、每一行都要有 1 到 ${n}，不能重複。大於小於的嘴巴永遠朝向比較大的數字。先點格子，再點下面的數字。`,
    win: '大的小的都站對位置了。',
    rules: (v) => v.every(Boolean),
    bad: (v) => [...v.keys()].filter((i) => v[i] && (sees[i].some((j) => v[j] === v[i]) || signs.some(([a, b]) => (a === i || b === i) && v[a] && v[b] && v[a] >= v[b]))),
    at(p) { const q = grid.at(p); return q && grid.i(...q); },
    mid: (i) => grid.mid(i % n, Math.floor(i / n)),
    advise: (_, x) => `這一格是 ${x}。`,
    draw(g, v, ui) {
      backdrop(g, '#2F8F83', 'rgba(255,255,255,.1)');
      const s = grid.s;
      const k = s * 0.68;
      v.forEach((q, i) => {
        const [x, y] = grid.mid(i % n, Math.floor(i / n));
        tile(g, x - k / 2, y - k / 2, k, k, ui.sel === i ? '#FFCF33' : ui.tip === i ? `rgba(255,207,51,${pulse(ui)})` : given[i] ? '#CFE6E2' : '#fff', { r: 10, shine: false });
        if (q) text(g, `${q}`, x, y + 3, { size: k * 0.62, fill: ui.bad.has(i) ? '#E8533F' : given[i] ? INK : '#2B6FB0', line: null });
      });
      g.strokeStyle = '#FFE08A'; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round';
      for (const [a, b] of signs) {
        const [[ax, ay], [bx, by]] = [a, b].map((i) => grid.mid(i % n, Math.floor(i / n)));
        g.save(); g.translate((ax + bx) / 2, (ay + by) / 2); g.rotate(Math.atan2(by - ay, bx - ax));
        const z = s * 0.1;
        g.beginPath(); g.moveTo(z * 0.8, -z * 1.3); g.lineTo(-z * 0.8, 0); g.lineTo(z * 0.8, z * 1.3); g.stroke(); g.restore();
      }
    },
  });
}
