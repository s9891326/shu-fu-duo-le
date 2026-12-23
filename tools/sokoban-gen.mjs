// 產生推箱子的關卡：隨機房間，用 games/sokoban.js 的解法確認解得開，挑出推的次數合適的。
//   node tools/sokoban-gen.mjs 9   （印出第 10 關）
import { rng } from '../js/core/util.js';
import { read, solve } from '../games/sokoban.js';

// [寬, 高, 箱子, 最少推幾次, 最多]
const PLAN = [[6, 6, 1, 4, 7], [7, 6, 2, 6, 10], [7, 7, 2, 10, 15], [8, 7, 2, 15, 22], [7, 7, 3, 16, 24], [7, 7, 3, 20, 28], [8, 7, 3, 24, 34], [8, 7, 3, 30, 40], [8, 8, 3, 34, 48], [8, 8, 3, 40, 70]];
const from = Number(process.argv[2] || 0);
PLAN.forEach(([w, h, n, lo, hi], lv) => {
  if (lv !== from) return;
  const r = rng(lv * 977 + 13);
  let best = null;
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    const m = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (__, x) => (x && y && x < w - 1 && y < h - 1 && r() > 0.22 ? ' ' : '#')));
    const free = r.shuffle(m.flatMap((row, y) => row.map((c, x) => (c === ' ' ? [x, y] : null)).filter(Boolean)));
    if (free.length < n * 2 + 6) continue;
    for (let i = 0; i < n; i++) { const [a, b] = free[i]; m[b][a] = '.'; const [c, d] = free[n + i]; m[d][c] = '$'; }
    m[free[2 * n][1]][free[2 * n][0]] = '@';
    const rows = m.map((row) => row.join(''));
    const q = read(rows);
    const s = solve(q, 40000);
    if (!s || s.length > hi) continue;
    // 走不到的角落補成牆，看起來乾淨
    const seen = new Set([q.man]);
    for (const i of seen) for (const d of [1, -1, w, -w]) if (!q.wall[i + d]) seen.add(i + d);
    const clean = rows.map((row, y) => [...row].map((c, x) => (seen.has(y * w + x) ? c : '#')).join(''));
    if (!best || s.length > best.k) best = { k: s.length, clean };
    if (s.length >= lo && s.length >= (lo + hi) / 2) break;
  }
  console.log(lv, best.k, JSON.stringify(best.clean));
});
