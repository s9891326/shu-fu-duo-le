import { backdrop, Grid, INK, pic, tile } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';
import { puzzle, pulse, unique } from '../js/core/logic.js';
import { rampInt } from '../js/core/util.js';

export const needs = () => ({ assets: ['akari/bulb.svg'] });

export default function akari(ctx) {
  const r = ctx.rand;
  const n = rampInt(ctx.level, 6, 11);
  const step = (i, d) => { const [x, y] = [i % n, Math.floor(i / n)]; const [a, b] = [x + d[0], y + d[1]]; return a < 0 || b < 0 || a >= n || b >= n ? -1 : b * n + a; };
  const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const { wall, sol, num, see } = unique(() => {
    const wall = Array(n * n).fill(false);
    const share = r.range(0.2, 0.27);
    for (let i = 0; i < n * n / 2; i++) if (r() < share) wall[i] = wall[n * n - 1 - i] = true;
    const see = wall.map((w, i) => { if (w) return []; const out = [i]; for (const d of DIR) for (let j = step(i, d); j >= 0 && !wall[j]; j = step(j, d)) out.push(j); return out; });
    const lit = new Set();
    const sol = Array(n * n).fill(0);
    for (const i of r.shuffle([...wall.keys()])) if (!wall[i] && !lit.has(i)) { sol[i] = 1; for (const j of see[i]) lit.add(j); }
    const num = wall.map((w, i) => (w ? DIR.reduce((s, d) => { const j = step(i, d); return s + (j >= 0 ? sol[j] : 0); }, 0) : -1));
    const nearWall = wall.map((w, i) => DIR.map((d) => step(i, d)).filter((j) => j >= 0 && wall[j]));
    function count(cap = 4000) {
      let found = 0; let nodes = 0;
      const on = Array(n * n).fill(0); const light = Array(n * n).fill(0); const no = Array(n * n).fill(0);
      const ok = (i) => !wall[i] && !light[i] && !no[i] && nearWall[i].every((w) => num[w] < 0 || DIR.reduce((s, d) => { const j = step(w, d); return s + (j >= 0 ? on[j] : 0); }, 0) < num[w]);
      (function dfs() {
        if (found > 1 || ++nodes > cap) return;
        // 還沒滿的數字和還沒亮的格子，挑選擇最少的先試
        let best = null;
        for (let i = 0; i < n * n; i++) {
          let c = null;
          if (wall[i] && num[i] >= 0) { const near = DIR.map((d) => step(i, d)).filter((j) => j >= 0); const more = num[i] - near.reduce((s, j) => s + on[j], 0); if (!more) continue; c = near.filter(ok); if (c.length < more) return; } else if (!wall[i] && !light[i]) { c = see[i].filter(ok); if (!c.length) return; }
          if (c && (!best || c.length < best.length)) best = c;
        }
        if (!best) { found++; return; }
        const shut = [];
        for (const i of best) { on[i] = 1; for (const j of see[i]) light[j]++; dfs(); on[i] = 0; for (const j of see[i]) light[j]--; no[i]++; shut.push(i); }
        for (const i of shut) no[i]--;
      })();
      return nodes > cap ? 9 : found;
    }
    if (count() !== 1) return { wall, sol, num, see, unique: false };
    let drop = Math.round(num.filter((q) => q >= 0).length * (0.2 + ctx.level * 0.05));
    const end = Date.now() + 400;
    for (const i of r.shuffle([...num.keys()].filter((q) => num[q] >= 0))) { if (!drop || Date.now() > end) break; const old = num[i]; num[i] = -1; if (count(1500) === 1) drop--; else num[i] = old; }
    return { wall, sol, num, see, unique: true };
  }, 400, 1200);
  const grid = new Grid(n, n, [140, 25, 680, 670], 110);
  const glow = (v) => { const out = Array(n * n).fill(0); v.forEach((q, i) => { if (q === 1) for (const j of see[i]) out[j]++; }); return out; };
  const near = (v, i) => DIR.reduce((s, d) => { const j = step(i, d); return s + (j >= 0 && v[j] === 1 ? 1 : 0); }, 0);
  return puzzle(ctx, {
    sol, fixed: wall, order: [0, 1, 2], mark: 2,
    words: '燈泡會照亮上下左右，直到撞牆。把每一格都照亮，但燈泡不能互相照到。牆上的數字是旁邊有幾顆燈泡。',
    win: '整間屋子都亮了。',
    at(p) { const q = grid.at(p); return q && grid.i(...q); },
    mid: (i) => grid.mid(i % n, Math.floor(i / n)),
    bad: (v) => [...v.keys()].filter((i) => v[i] && !wall[i] && see[i].some((j) => j !== i && v[j])),
    rules: (v) => { const l = glow(v); return l.every((q, i) => q || wall[i]) && num.every((q, i) => q < 0 || near(v, i) === q); },
    advise: () => '這裡放一顆燈泡。',
    draw(g, v, ui) {
      backdrop(g, '#3A4468', 'rgba(255,255,255,.06)');
      const s = grid.s;
      const l = glow(v);
      v.forEach((q, i) => {
        const [x, y] = grid.mid(i % n, Math.floor(i / n));
        tile(g, x - s / 2 + 1.5, y - s / 2 + 1.5, s - 3, s - 3, wall[i] ? '#1B2238' : ui.bad.has(i) ? '#F29A8E' : l[i] ? '#FFE98F' : '#A7B1D0', { r: 6, line: 0, shine: false });
        if (ui.tip === i) { g.fillStyle = `rgba(255,255,255,${pulse(ui)})`; g.beginPath(); g.arc(x, y, s * 0.36, 0, 7); g.fill(); }
        if (num[i] >= 0) { const c = near(v, i); text(g, `${num[i]}`, x, y + 2, { size: s * 0.55, fill: c === num[i] ? '#8FE06B' : c > num[i] ? '#FF8A78' : '#fff', line: null }); }
        if (q === 1) pic(g, ctx.img('akari/bulb.svg'), x, y, s * 0.8 * (ui.last === i ? 0.6 + 0.4 * ui.t : 1));
        if (q === 2) { g.fillStyle = INK; g.globalAlpha = 0.5; g.beginPath(); g.arc(x, y, s * 0.08, 0, 7); g.fill(); g.globalAlpha = 1; }
      });
    },
  });
}
