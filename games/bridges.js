import { backdrop, disc, INK } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';
import { puzzle, pulse, unique } from '../js/core/logic.js';
import { rampInt } from '../js/core/util.js';

export const needs = () => ({});

export default function bridges(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const n = rampInt(lv, 6, 10);
  const want = rampInt(lv, 9, 27);
  // 從一座島往外長：每次選一座島，往空的方向架橋到新的島
  function make() {
    const used = new Map(); // 格子 → 島編號，或 -1 是橋
    const isles = [];
    const links = [];
    const add = (x, y) => { used.set(`${x},${y}`, isles.length); isles.push([x, y]); return isles.length - 1; };
    add(r.int(1, n - 2), r.int(1, n - 2));
    const close = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => used.get(`${x + a},${y + b}`) >= 0);
    for (let k = 0; k < 900 && isles.length < want; k++) {
      const a = r.int(0, isles.length - 1);
      const [dx, dy] = r.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      const len = r.int(2, 4);
      const [x, y] = [isles[a][0] + dx * len, isles[a][1] + dy * len];
      if (x < 0 || y < 0 || x >= n || y >= n || close(x, y)) continue;
      const path = Array.from({ length: len - 1 }, (_, i) => `${isles[a][0] + dx * (i + 1)},${isles[a][1] + dy * (i + 1)}`);
      if (path.some((q) => used.has(q)) || used.has(`${x},${y}`)) continue;
      for (const q of path) used.set(q, -1);
      links.push([a, add(x, y), r() < 0.4 ? 2 : 1]);
    }
    if (isles.length < want * 0.8) return null;
    // 所有看得到彼此的島都是可能的橋
    const edges = [];
    const at = new Map(isles.map((q, i) => [q.join(), i]));
    isles.forEach(([x, y], a) => { for (const [dx, dy] of [[1, 0], [0, 1]]) for (let k = 1; k < n; k++) { const b = at.get(`${x + dx * k},${y + dy * k}`); if (b !== undefined) { edges.push([a, b]); break; } } });
    const sol = edges.map(([a, b]) => links.find((l) => (l[0] === a && l[1] === b) || (l[0] === b && l[1] === a))?.[2] || 0);
    const cross = edges.map(([a, b], i) => edges.map(([c, d], j) => {
      const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = [isles[a], isles[b], isles[c], isles[d]];
      if (i === j || (ax === bx) === (cx === dx)) return -1;
      const hit = ay === by ? cx > ax && cx < bx && ay > cy && ay < dy : ax > cx && ax < dx && cy > ay && cy < by;
      return hit ? j : -1;
    }).filter((j) => j >= 0));
    // 補幾條環狀的橋，答案才不會只是一棵樹
    sol.forEach((v, i) => { if (!v && r() < 0.35 && !cross[i].some((j) => sol[j])) sol[i] = r() < 0.3 ? 2 : 1; });
    const num = isles.map((_, a) => edges.reduce((s, e, i) => s + (e.includes(a) ? sol[i] : 0), 0));
    const joined = (v) => {
      const seen = new Set([0]);
      const todo = [0];
      for (const a of todo) edges.forEach((e, i) => { if (v[i] && e.includes(a)) { const b = e[0] === a ? e[1] : e[0]; if (!seen.has(b)) { seen.add(b); todo.push(b); } } });
      return seen.size === isles.length;
    };
    let found = 0;
    let nodes = 0;
    const v = Array(edges.length).fill(0);
    const left = [...num];
    const room = isles.map((_, a) => edges.filter((e) => e.includes(a)).length * 2);
    (function dfs(i) {
      if (found > 1 || ++nodes > 60000) return;
      if (i === edges.length) { if (left.every((x) => !x) && joined(v)) found++; return; }
      const [a, b] = edges[i];
      room[a] -= 2; room[b] -= 2;
      for (let x = 0; x <= 2; x++) {
        if (x && cross[i].some((j) => j < i && v[j])) break;
        if (left[a] < x || left[b] < x) break;
        if (left[a] - x > room[a] || left[b] - x > room[b]) continue;
        v[i] = x; left[a] -= x; left[b] -= x;
        dfs(i + 1);
        left[a] += x; left[b] += x; v[i] = 0;
      }
      room[a] += 2; room[b] += 2;
    })(0);
    return { isles, edges, sol, cross, num, joined, unique: found === 1 && nodes <= 60000 };
  }
  const { isles, edges, sol, cross, num, joined } = unique(make, 200, 700);
  const S = Math.min(660 / n, 90);
  const X0 = 480 - ((n - 1) * S) / 2;
  const Y0 = 360 - ((n - 1) * S) / 2;
  const at = (i) => [X0 + isles[i][0] * S, Y0 + isles[i][1] * S];
  const mid = (i) => { const [a, b] = edges[i].map(at); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const sum = (v, a) => edges.reduce((s, e, i) => s + (e.includes(a) ? v[i] : 0), 0);
  return puzzle(ctx, {
    sol, order: [0, 1, 2],
    words: '點兩座島中間就架一座橋，再點變兩座，再點拆掉。島上的數字是它要接幾座橋，全部的島要連在一起，橋不能交叉。',
    win: '每座島都通了，走到哪裡都可以。',
    at(p) {
      let best = [S * 0.42, null];
      edges.forEach((e, i) => { const [a, b] = e.map(at); const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const t = ((p.x - a[0]) * (b[0] - a[0]) + (p.y - a[1]) * (b[1] - a[1])) / L / L; if (t < 0.12 || t > 0.88) return; const d = Math.hypot(a[0] + (b[0] - a[0]) * t - p.x, a[1] + (b[1] - a[1]) * t - p.y) + Math.abs(t - 0.5) * 4; if (d < best[0]) best = [d, i]; });
      return best[1];
    },
    mid,
    allow(i, _, v) { const ok = !cross[i].some((j) => v[j]); if (!ok) ctx.say('橋不能交叉，先拆掉擋路的那座。'); return ok; },
    rules: (v) => num.every((x, a) => sum(v, a) === x) && joined(v),
    advise: (_, x) => (x === 2 ? '這兩座島中間要兩座橋。' : '這裡要架一座橋。'),
    draw(g, v, ui) {
      backdrop(g, '#5CC3E8', 'rgba(255,255,255,.16)', 70);
      edges.forEach((e, i) => {
        const [a, b] = e.map(at);
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.setLineDash([4, 10]);
        g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.setLineDash([]);
        if (ui.tip === i) { g.strokeStyle = `rgba(255,207,51,${pulse(ui)})`; g.lineWidth = 26; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
        const flat = a[1] === b[1];
        for (const k of v[i] === 2 ? [-9, 9] : v[i] ? [0] : []) {
          const [ox, oy] = flat ? [0, k] : [k, 0];
          for (const [c, w] of [[INK, 14], ['#C98B4E', 8]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a[0] + ox, a[1] + oy); g.lineTo(b[0] + ox, b[1] + oy); g.stroke(); }
        }
      });
      isles.forEach((_, a) => {
        const [x, y] = at(a);
        const now = sum(v, a);
        disc(g, x, y + 3, S * 0.37, '#FFF3D1', { shine: false });
        disc(g, x, y, S * 0.31, now === num[a] ? '#6CBF4B' : now > num[a] ? '#E8533F' : '#FFE08A', { line: 0, shine: false });
        text(g, `${num[a]}`, x, y + 2, { size: S * 0.4, fill: now === num[a] || now > num[a] ? '#fff' : INK, line: null });
      });
    },
  });
}
