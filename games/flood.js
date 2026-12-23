import { backdrop, COLORS, disc, Grid } from '../js/core/kit.js';
import { plate } from '../js/core/hud.js';
import { TAU } from '../js/core/util.js';

// [邊長, 幾種顏色, 比自動玩家多幾步]
const LEVELS = [[10, 5, 4], [12, 5, 4], [12, 6, 4], [14, 5, 3], [14, 6, 3], [16, 5, 3], [16, 6, 3], [16, 6, 2], [18, 6, 2], [20, 6, 2]];
export const needs = () => ({});

function area(b, n) {
  const seen = new Set([0]);
  for (const i of seen) for (const [d, ok] of [[1, i % n < n - 1], [-1, i % n > 0], [n, i < n * (n - 1)], [-n, i >= n]]) if (ok && b[i + d] === b[0]) seen.add(i + d);
  return seen;
}
const dye = (b, n, c) => { const out = [...b]; for (const i of area(b, n)) out[i] = c; return out; };
// 往後看兩步，挑擴張最多的
export function pick(b, n, k) {
  let best = [-1, 0];
  for (let c = 0; c < k; c++) {
    if (c === b[0]) continue;
    const one = dye(b, n, c);
    const s = area(one, n).size;
    if (s === n * n) return c;
    let far = 0;
    for (let d = 0; d < k; d++) if (d !== c) far = Math.max(far, area(dye(one, n, d), n).size);
    if (far * 2 + s > best[0]) best = [far * 2 + s, c];
  }
  return best[1];
}

export default function flood(ctx) {
  const r = ctx.rand;
  const [n, k, more] = LEVELS[ctx.level];
  let b = Array.from({ length: n * n }, () => r.int(0, k - 1));
  let steps = more;
  for (let q = b; area(q, n).size < n * n; steps++) q = dye(q, n, pick(q, n, k));
  const grid = new Grid(n, n, [40, 30, 660, 660], 90);
  const spot = (c) => [k > 5 ? 770 + (c % 2) * 110 : 825, (k > 5 ? 230 : 170) + (k > 5 ? Math.floor(c / 2) * 120 : c * 100)];
  const wave = Array(n * n).fill(0);
  let over = false;
  let tip = -1;
  let t = 0;
  ctx.say('從左上角開始染色，選一個顏色，相連的同色格子就會併進來。在步數內染成同一色。');
  function go(c) {
    if (over || c === b[0]) return;
    b = dye(b, n, c);
    steps--;
    tip = -1;
    const all = area(b, n);
    for (const i of all) wave[i] = 1 + (i % n + Math.floor(i / n)) * 0.05;
    ctx.audio.tone({ f: 260 + all.size, t: 0.16, gain: 0.22, type: 'triangle' });
    ctx.audio.whoosh();
    ctx.setProgress(all.size / (n * n));
    if (all.size === n * n) { over = true; ctx.finish(`整片同一個顏色，還剩 ${steps} 步。`); } else if (!steps) { over = true; ctx.fail(`步數用完了，染了 ${Math.round((all.size / (n * n)) * 100)}%。`); }
  }
  return {
    css: 'pointer',
    keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'],
    key(c) { if (Number(c[5]) <= k) go(Number(c[5]) - 1); },
    down(p) {
      for (let c = 0; c < k; c++) { const [x, y] = spot(c); if (Math.hypot(p.x - x, p.y - y) < 52) { go(c); return; } }
      const q = grid.at(p);
      if (q) go(b[grid.i(...q)]);
    },
    hint() { if (!over) { tip = pick(b, n, k); ctx.say('下一個染這個顏色。'); } },
    bot() { return over ? null : { tap: spot(pick(b, n, k)) }; },
    update(dt) { t += dt; wave.forEach((v, i) => { if (v) wave[i] = Math.max(0, v - dt * 3); }); },
    draw(g) {
      backdrop(g, '#4A5A78');
      grid.frame(g, '#12343B', 6);
      const s = grid.s;
      b.forEach((c, i) => {
        const [x, y] = [grid.x + (i % n) * s, grid.y + Math.floor(i / n) * s];
        g.fillStyle = COLORS[c];
        g.fillRect(x, y, s + 0.5, s + 0.5);
        if (wave[i] > 0 && wave[i] < 1) { g.fillStyle = `rgba(255,255,255,${Math.sin(wave[i] * Math.PI) * 0.5})`; g.fillRect(x, y, s, s); }
      });
      for (let c = 0; c < k; c++) { const [x, y] = spot(c); disc(g, x, y, c === b[0] ? 32 : 44, COLORS[c]); if (c === tip) { g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(x, y, 54 + Math.sin(t * 6) * 3, 0, TAU); g.stroke(); } }
      plate(g, 735, 50, 180, 60, `剩 ${steps} 步`, { fill: steps < 4 ? '#F2789F' : '#FFCF33', size: 28 });
    },
  };
}
