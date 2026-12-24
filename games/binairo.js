import { backdrop, Grid, pic, tile } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';
import { puzzle, pulse, unique } from '../js/core/logic.js';

const SIZES = [6, 6, 8, 8, 8, 10, 10, 10, 12, 12];
export const needs = () => ({ assets: ['binairo/sun.svg', 'binairo/moon.svg'] });

export default function binairo(ctx) {
  const r = ctx.rand;
  const n = SIZES[ctx.level];
  // 合法的一整排：一半一半、沒有三個連在一起
  const lines = [];
  (function go(l) {
    if (l.length === n) { if (l.filter((q) => q === 1).length === n / 2) lines.push(l); return; }
    for (const q of [1, 2]) if (l.filter((x) => x === q).length < n / 2 && !(l.at(-1) === q && l.at(-2) === q)) go([...l, q]);
  })([]);
  const row = (k) => Array.from({ length: n }, (_, i) => k * n + i);
  const col = (k) => Array.from({ length: n }, (_, i) => i * n + k);
  const all = Array.from({ length: n }, (_, k) => [row(k), col(k)]).flat();
  // 每一排列出所有可能，共同的格子就能確定；推不下去就停
  function reason(v) {
    for (let go = true; go;) {
      go = false;
      for (const l of all) {
        const fit = lines.filter((q) => l.every((i, k) => !v[i] || v[i] === q[k]));
        if (!fit.length) return null;
        l.forEach((i, k) => { if (!v[i] && fit.every((q) => q[k] === fit[0][k])) { v[i] = fit[0][k]; go = true; } });
      }
    }
    return v;
  }
  function fill() {
    const v = reason(Array(n * n).fill(0));
    let guard = 0;
    const go = (s) => {
      if (!s || ++guard > 400) return null;
      const i = r.shuffle([...s.keys()]).find((k) => !s[k]);
      if (i === undefined) return s;
      for (const q of r.shuffle([1, 2])) { const t = [...s]; t[i] = q; const out = go(reason(t)); if (out) return out; }
      return null;
    };
    return go(v);
  }
  const { sol, given } = unique(() => {
    const sol = fill();
    if (!sol) return null;
    const given = sol.map(() => true);
    const end = Date.now() + 700;
    const keep = Math.round(n * n * (0.36 - ctx.level * 0.008));
    for (const i of r.shuffle([...sol.keys()])) {
      if (given.filter(Boolean).length <= keep || Date.now() > end) break;
      given[i] = false;
      if (reason(sol.map((q, k) => (given[k] ? q : 0))).some((q) => !q)) given[i] = true;
    }
    return { sol, given, unique: true };
  });
  const grid = new Grid(n, n, [140, 25, 680, 670], 110);
  const bad = (v) => {
    const out = [];
    for (const l of all) {
      for (let k = 0; k + 2 < n; k++) if (v[l[k]] && v[l[k]] === v[l[k + 1]] && v[l[k]] === v[l[k + 2]]) out.push(l[k], l[k + 1], l[k + 2]);
      for (const q of [1, 2]) { const same = l.filter((i) => v[i] === q); if (same.length > n / 2) out.push(...same); }
    }
    return out;
  };
  return puzzle(ctx, {
    sol, fixed: given, order: [0, 1, 2], paint: true, bad,
    words: `每一排、每一行都要有 ${n / 2} 個太陽和 ${n / 2} 個月亮，同一種不能三個連在一起。點一下換一個。`,
    win: '白天晚上剛剛好一半。',
    rules: (v) => v.every(Boolean),
    at(p) { const q = grid.at(p); return q && grid.i(...q); },
    mid: (i) => grid.mid(i % n, Math.floor(i / n)),
    advise: (_, x) => `這一格是${x === 1 ? '太陽' : '月亮'}。`,
    draw(g, v, ui) {
      backdrop(g, '#8FA7E0', 'rgba(255,255,255,.12)');
      grid.frame(g, '#3C4E86', 10);
      const s = grid.s;
      v.forEach((q, i) => {
        const [x, y] = grid.mid(i % n, Math.floor(i / n));
        tile(g, x - s / 2 + 2, y - s / 2 + 2, s - 4, s - 4, ui.bad.has(i) ? '#F7A79B' : ui.tip === i ? '#FFCF33' : q === 1 ? '#FFF0BE' : q === 2 ? '#C9D3F5' : '#F4FAFA', { r: 8, line: given[i] ? 4 : 0, shine: false });
        const k = ui.last === i ? 0.6 + ui.t * 0.4 : 1;
        if (q) pic(g, ctx.img(q === 1 ? 'binairo/sun.svg' : 'binairo/moon.svg'), x, y, s * 0.78 * k);
        else if (ui.tip === i) text(g, '?', x, y, { size: s * 0.5 * pulse(ui) + 10 });
      });
    },
  });
}
