import { backdrop, Grid, INK, pic } from '../js/core/kit.js';
import { puzzle, pulse, unique } from '../js/core/logic.js';

const SIZES = [6, 7, 7, 8, 8, 9, 9, 10, 10, 11];
const TINT = ['#F6A6A0', '#FFDF7E', '#9BDCF3', '#A9DE8E', '#F7B7D0', '#CDB8EC', '#FFC48A', '#8FCFC4', '#D8B48F', '#E9EFF0', '#B8C4D8'];
export const needs = () => ({ assets: ['queens/cat.svg'] });

export default function queens(ctx) {
  const r = ctx.rand;
  const n = SIZES[ctx.level];
  const side = (i) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [(i % n) + a, Math.floor(i / n) + b]).filter(([x, y]) => x >= 0 && y >= 0 && x < n && y < n).map(([x, y]) => y * n + x);
  function other(zone, sol) { // 找一個和答案不同的解
    const put = [];
    let out = null;
    (function dfs(y, cols, zones) {
      if (out) return;
      if (y === n) { if (put.some((x, k) => x !== sol[k])) out = [...put]; return; }
      for (let x = 0; x < n; x++) {
        const z = zone[y * n + x];
        if (cols & (1 << x) || zones & (1 << z) || (y && Math.abs(put[y - 1] - x) < 2)) continue;
        put[y] = x; dfs(y + 1, cols | (1 << x), zones | (1 << z)); put.length = y;
      }
    })(0, 0, 0);
    return out;
  }
  const whole = (zone, z) => { const cells = zone.map((q, i) => (q === z ? i : -1)).filter((i) => i >= 0); const seen = new Set([cells[0]]); for (const i of seen) for (const j of side(i)) if (zone[j] === z) seen.add(j); return seen.size === cells.length; };
  const { zone, put } = unique(() => {
    let put;
    do put = r.shuffle([...Array(n).keys()]); while (put.some((x, y) => y && Math.abs(put[y - 1] - x) < 2));
    const zone = Array(n * n).fill(-1);
    put.forEach((x, y) => { zone[y * n + x] = y; });
    while (zone.includes(-1)) { const i = r.int(0, n * n - 1); if (zone[i] < 0) { const near = side(i).filter((j) => zone[j] >= 0); if (near.length) zone[i] = zone[r.pick(near)]; } }
    // 還有別的解，就把那個解踩到的格子換給隔壁區，直到只剩一個答案
    for (let k = 0; k < 400; k++) {
      const alt = other(zone, put);
      if (!alt) return { zone, put, unique: true };
      const swaps = r.shuffle(alt.map((x, y) => y * n + x).filter((i) => put[Math.floor(i / n)] !== i % n));
      let done = false;
      for (const i of swaps) {
        const old = zone[i];
        for (const j of r.shuffle(side(i))) { if (zone[j] === old) continue; zone[i] = zone[j]; if (whole(zone, old)) { done = true; break; } zone[i] = old; }
        if (done) break;
      }
      if (!done) break;
    }
    return { zone, put, unique: false };
  }, 60, 1500);
  const sol = zone.map((_, i) => Number(put[Math.floor(i / n)] === i % n));
  const grid = new Grid(n, n, [140, 25, 680, 670], 110);
  const bad = (v) => {
    const on = v.map((q, i) => (q ? i : -1)).filter((i) => i >= 0);
    return on.filter((i) => on.some((j) => { if (i === j) return false; const [a, b, c, d] = [i % n, Math.floor(i / n), j % n, Math.floor(j / n)]; return a === c || b === d || zone[i] === zone[j] || (Math.abs(a - c) < 2 && Math.abs(b - d) < 2); }));
  };
  return puzzle(ctx, {
    sol, order: [0, 2, 1], mark: 2, bad,
    words: '每一排、每一行、每種顏色都剛好坐一隻貓，而且貓不能緊鄰（斜的也不行）。點一下畫叉，再點一下放貓。',
    win: '每隻貓都有自己的地盤。',
    rules: (v) => v.filter(Boolean).length === n,
    at(p) { const q = grid.at(p); return q && grid.i(...q); },
    mid: (i) => grid.mid(i % n, Math.floor(i / n)),
    advise: () => '這一格坐一隻貓。',
    draw(g, v, ui) {
      backdrop(g, '#FFE3C2', 'rgba(232,83,63,.09)');
      const s = grid.s;
      v.forEach((q, i) => {
        const [c, y0] = [i % n, Math.floor(i / n)];
        const [x, y] = [grid.x + c * s, grid.y + y0 * s];
        g.fillStyle = TINT[zone[i]]; g.fillRect(x, y, s + 0.5, s + 0.5);
        if (ui.tip === i) { g.fillStyle = `rgba(255,255,255,${pulse(ui)})`; g.fillRect(x, y, s, s); }
        g.strokeStyle = 'rgba(18,52,59,.22)'; g.lineWidth = 1.5; g.strokeRect(x, y, s, s);
        if (q === 2) { g.strokeStyle = 'rgba(18,52,59,.5)'; g.lineWidth = 4; g.lineCap = 'round'; for (const k of [1, -1]) { g.beginPath(); g.moveTo(x + s * 0.38, y + s * (0.5 - 0.12 * k)); g.lineTo(x + s * 0.62, y + s * (0.5 + 0.12 * k)); g.stroke(); } }
        if (q === 1) { if (ui.bad.has(i)) { g.fillStyle = 'rgba(232,83,63,.75)'; g.fillRect(x, y, s, s); } pic(g, ctx.img('queens/cat.svg'), x + s / 2, y + s / 2, s * 0.86 * (ui.last === i ? 0.6 + 0.4 * ui.t : 1)); }
      });
      g.strokeStyle = INK; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath();
      zone.forEach((z, i) => { const [x, y] = [grid.x + (i % n) * s, grid.y + Math.floor(i / n) * s]; if (i % n === n - 1 || zone[i + 1] !== z) { g.moveTo(x + s, y); g.lineTo(x + s, y + s); } if (i >= n * (n - 1) || zone[i + n] !== z) { g.moveTo(x, y + s); g.lineTo(x + s, y + s); } });
      g.rect(grid.x, grid.y, s * n, s * n);
      g.stroke();
    },
  });
}
