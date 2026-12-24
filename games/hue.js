import { backdrop, disc, Grid, INK } from '../js/core/kit.js';
import { clamp, lerp } from '../js/core/util.js';

// 欄、列、固定的格子怎麼排
const LEVELS = [[5, 4, 'corner'], [6, 4, 'corner'], [6, 5, 'edge'], [7, 5, 'corner'], [7, 6, 'corner'], [8, 6, 'edge'], [8, 6, 'corner'], [9, 7, 'edge'], [9, 7, 'corner'], [10, 8, 'corner']];
export const needs = () => ({});

export default function hue(ctx) {
  const r = ctx.rand;
  const [cw, ch, keep] = LEVELS[ctx.level];
  const n = cw * ch;
  const grid = new Grid(cw, ch, [40, 40, 880, 640], 150);
  // 四個角選差很多的顏色，中間慢慢混過去
  const hsl = (h, s, l) => { const f = (k) => { const q = (k + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(q - 3, 9 - q, 1))); }; return [f(0), f(8), f(4)]; };
  const h0 = r.range(0, 360);
  const turn = r.pick([1, -1]);
  const corner = [[0, 0.8, 0.74], [r.range(70, 100), 0.75, 0.55], [r.range(200, 240), 0.7, 0.55], [r.range(130, 165), 0.7, 0.34]].map(([d, s, l]) => hsl((h0 + d * turn + 720) % 360, s, l));
  const color = Array.from({ length: n }, (_, i) => { const [x, y] = [(i % cw) / (cw - 1), Math.floor(i / cw) / (ch - 1)]; return `rgb(${[0, 1, 2].map((k) => Math.round(lerp(lerp(corner[0][k], corner[1][k], x), lerp(corner[2][k], corner[3][k], x), y))).join()})`; });
  const fixed = color.map((_, i) => { const [x, y] = [i % cw, Math.floor(i / cw)]; return (x === 0 || x === cw - 1) && (y === 0 || y === ch - 1) || (keep === 'edge' && (y === 0 || y === ch - 1) && x % 2 === 0); });
  const loose = [...color.keys()].filter((i) => !fixed[i]);
  const at = [...color.keys()]; // at[格子] = 哪一塊
  { const mix = r.shuffle(loose); loose.forEach((q, i) => { at[q] = mix[i]; }); }
  const show = at.map((_, i) => grid.mid(i % cw, Math.floor(i / cw))); // 每一塊現在畫在哪
  at.forEach((t, i) => { show[t] = grid.mid(i % cw, Math.floor(i / cw)); });
  const past = [];
  let sel = null;
  let drag = null;
  let tip = null;
  let clock = 0;
  let over = false;
  const right = () => at.filter((t, i) => t === i && !fixed[i]).length;
  ctx.say('把色塊換到對的位置，讓顏色一格一格慢慢變過去。有圓點的不用動。');
  ctx.setProgress(0);
  function swap(a, b, quiet) {
    if (!quiet) past.push([a, b]);
    [at[a], at[b]] = [at[b], at[a]];
    sel = tip = null;
    ctx.audio.tone({ f: 380 + right() * 8, t: 0.12, type: 'triangle', gain: 0.22 });
    ctx.setProgress(right() / loose.length);
    if (right() === loose.length) { over = true; ctx.finish('顏色順過去了，好舒服。'); }
  }
  const cell = (p) => { const q = grid.at(p); if (!q) return null; const i = grid.i(...q); return fixed[i] ? null : i; };
  return {
    css: 'grab',
    down(p) { if (over) return; const i = cell(p); if (i === null) return; if (sel !== null && sel !== i) { swap(sel, i); return; } sel = sel === i ? null : i; drag = { i, x: p.x, y: p.y, far: false }; ctx.audio.pluck(); },
    move(p) { if (!drag || !p.down) return; if (Math.hypot(p.x - drag.x, p.y - drag.y) > 14) drag.far = true; if (drag.far) show[at[drag.i]] = [p.x, p.y]; },
    up(p) { if (!drag) return; const d = drag; drag = null; if (!d.far) return; const i = cell(p); sel = null; if (i !== null && i !== d.i) swap(d.i, i); },
    undo() { const q = past.pop(); if (!q || over) return; swap(...q, true); ctx.event('undo'); },
    hint() { const i = loose.find((q) => at[q] !== q); if (i !== undefined && !over) { tip = [at.indexOf(i), i]; ctx.say('亮框的這兩格交換。'); } },
    bot() { if (over) return null; const i = loose.find((q) => at[q] !== q); if (i === undefined) return null; return { tap: grid.mid(...((k) => [k % cw, Math.floor(k / cw)])(sel === null ? at.indexOf(i) : sel === at.indexOf(i) ? i : sel)) }; },
    update(dt) { clock += dt; at.forEach((t, i) => { if (drag?.far && at[drag.i] === t) return; const [x, y] = grid.mid(i % cw, Math.floor(i / cw)); show[t][0] += (x - show[t][0]) * clamp(dt * 16); show[t][1] += (y - show[t][1]) * clamp(dt * 16); }); },
    draw(g) {
      backdrop(g, '#23303F', 'rgba(255,255,255,.04)');
      const s = grid.s;
      const lift = drag ? at[drag.i] : sel !== null ? at[sel] : null;
      const one = (t, big) => { const [x, y] = show[t]; const z = s * (big ? 1.12 : 1); g.fillStyle = color[t]; g.fillRect(x - z / 2, y - z / 2, z + 0.7, z + 0.7); if (big) { g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(x - z / 2, y - z / 2, z, z); } };
      at.forEach((t) => { if (t !== lift) one(t); });
      fixed.forEach((q, i) => { if (q) disc(g, ...grid.mid(i % cw, Math.floor(i / cw)), 6, INK, { line: 0, shine: false }); });
      if (tip) for (const i of tip) { const [x, y] = grid.mid(i % cw, Math.floor(i / cw)); g.strokeStyle = Math.sin(clock * 9) > 0 ? '#fff' : INK; g.lineWidth = 7; g.strokeRect(x - s / 2 + 4, y - s / 2 + 4, s - 8, s - 8); }
      if (lift !== null) one(lift, true);
    },
  };
}
