import { backdrop, COLORS, INK, tile } from '../js/core/kit.js';
import { clamp } from '../js/core/util.js';

// 寬、高、可不可以轉
const LEVELS = [[5, 5, 0], [6, 5, 0], [6, 6, 0], [7, 6, 0], [5, 5, 1], [6, 5, 1], [6, 6, 1], [7, 6, 1], [7, 7, 1], [8, 7, 1]];
export const needs = () => ({});

export default function packing(ctx) {
  const r = ctx.rand;
  const [cw, ch, spin] = LEVELS[ctx.level];
  const key = (s) => s.map((q) => q.join()).sort().join(' ');
  const norm = (s) => { const [a, b] = [Math.min(...s.map((q) => q[0])), Math.min(...s.map((q) => q[1]))]; return s.map(([x, y]) => [x - a, y - b]); };
  const turn = (s) => norm(s.map(([x, y]) => [-y, x]));
  function split() {
    const own = Array(cw * ch).fill(-1);
    const parts = [];
    for (;;) {
      const i = own.indexOf(-1);
      if (i < 0) break;
      const cells = [i];
      own[i] = parts.length;
      const want = r.int(4, 5);
      while (cells.length < want) {
        const next = cells.flatMap((c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [(c % cw) + a, Math.floor(c / cw) + b])).filter(([x, y]) => x >= 0 && y >= 0 && x < cw && y < ch && own[y * cw + x] < 0);
        if (!next.length) break;
        const [x, y] = r.pick(next);
        own[y * cw + x] = parts.length; cells.push(y * cw + x);
      }
      if (cells.length < 3) return null;
      parts.push(cells.map((c) => [c % cw, Math.floor(c / cw)]));
    }
    // 不要太多一樣的、不要全是長方形
    const shapes = parts.map((q) => key(norm(q)));
    return new Set(shapes).size >= parts.length - 1 ? parts : null;
  }
  let parts = null;
  while (!parts) parts = split();
  const S = Math.min(500 / cw, 600 / ch, 92);
  const X0 = 300 - (cw * S) / 2;
  const Y0 = 360 - (ch * S) / 2;
  const slots = parts.length;
  const cols = slots > 10 ? 3 : 2;
  const gapY = Math.min(190, 680 / Math.ceil(slots / cols));
  const list = r.shuffle(parts).map((q, i) => {
    const home = [Math.min(...q.map((c) => c[0])), Math.min(...q.map((c) => c[1]))];
    let s = norm(q);
    const want = key(s);
    if (spin) for (let k = r.int(0, 3); k > 0; k--) s = turn(s);
    return { s, home, want, c: COLORS[i % 9], at: null, slot: [600 + (360 / cols) * ((i % cols) + 0.5), 20 + gapY * (Math.floor(i / cols) + 0.5)], t: 0 };
  });
  const size = (s) => [Math.max(...s.map((q) => q[0])) + 1, Math.max(...s.map((q) => q[1])) + 1];
  const small = Math.min(S * 0.62, (Math.min(gapY, 360 / cols) - 14) / 5 * 1.25);
  const cells = (q, at = q.at) => q.s.map(([x, y]) => [x + at[0], y + at[1]]);
  const fits = (q, at) => cells(q, at).every(([x, y]) => x >= 0 && y >= 0 && x < cw && y < ch && !list.some((o) => o !== q && o.at && cells(o).some((c) => c[0] === x && c[1] === y)));
  let drag = null;
  let tip = null;
  let clock = 0;
  let over = false;
  ctx.say(`把積木拖進木盒，剛剛好塞滿。${spin ? '點一下積木可以轉方向。' : ''}`);
  const pick = (p) => {
    const inBox = [Math.floor((p.x - X0) / S), Math.floor((p.y - Y0) / S)];
    const a = list.find((q) => q.at && cells(q).some((c) => c[0] === inBox[0] && c[1] === inBox[1]));
    if (a) return a;
    const near = list.filter((q) => !q.at).map((q) => [Math.max(Math.abs(q.slot[0] - p.x) / (180 / cols), Math.abs(q.slot[1] - p.y) / (gapY / 2)), q]).sort((x, y) => x[0] - y[0])[0];
    return near && near[0] <= 1 ? near[1] : null;
  };
  const full = () => list.every((q) => q.at);
  const right = (q) => q.at && q.at.join() === q.home.join() && key(q.s) === q.want;
  const mid = (q, at) => { const [w, h] = size(q.s); return [X0 + (at[0] + w / 2) * S, Y0 + (at[1] + h / 2) * S]; };
  return {
    css: 'grab',
    down(p) { if (over) return; const q = pick(p); if (!q) return; drag = { q, x: p.x, y: p.y, from: [p.x, p.y], moved: false, old: q.at, up: p.touch ? 70 : 0 }; tip = null; ctx.audio.pluck(); },
    move(p) { if (!drag) return; drag.x = p.x; drag.y = p.y; if (!drag.moved && Math.hypot(p.x - drag.from[0], p.y - drag.from[1]) > 12) { drag.moved = true; drag.q.at = null; } },
    up() {
      if (!drag) return;
      const { q, x, moved, up } = drag;
      const y = drag.y - up;
      drag = null;
      if (!moved) { if (spin) { const s = turn(q.s); if (!q.at || q.s.length) { q.s = s; if (q.at && !fits(q, q.at)) q.at = null; } ctx.audio.click(); } else q.at = null; } else {
        const [w, h] = size(q.s);
        const at = [Math.round((x - X0) / S - w / 2), Math.round((y - Y0) / S - h / 2)];
        if (fits(q, at)) { q.at = at; ctx.audio.thud(); ctx.audio.click(); } else ctx.audio.whoosh();
      }
      ctx.setProgress(list.filter((o) => o.at).length / list.length);
      if (full()) { over = true; ctx.finish('剛剛好塞滿，一格都不剩。'); }
    },
    hint() { const q = list.find((o) => !right(o)); if (!q || over) return; tip = q; ctx.say(spin && key(q.s) !== q.want ? '這塊要先轉方向，再放到亮的地方。' : '這塊放到亮的地方，擋住的先拿開。'); },
    bot() {
      if (over) return null;
      const q = list.find((o) => !right(o));
      if (!q) return null;
      if (key(q.s) !== q.want) return { tap: q.slot };
      return { drag: [q.slot, mid(q, q.home)], n: 5 };
    },
    update(dt) { clock += dt; for (const q of list) q.t = clamp(q.t + dt * 5); },
    draw(g) {
      backdrop(g, '#F2D3A6', 'rgba(201,139,78,.2)');
      tile(g, X0 - 26, Y0 - 26, cw * S + 52, ch * S + 52, '#A9714B', { r: 18, line: 6 });
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { g.fillStyle = (x + y) % 2 ? '#6B432A' : '#744A30'; g.fillRect(X0 + x * S, Y0 + y * S, S, S); }
      if (tip) { g.fillStyle = `rgba(255,255,255,${0.45 + Math.sin(clock * 7) * 0.25})`; const w = parts.find((q) => key(norm(q)) === tip.want && Math.min(...q.map((c) => c[0])) === tip.home[0] && Math.min(...q.map((c) => c[1])) === tip.home[1]); for (const [x, y] of w) g.fillRect(X0 + x * S, Y0 + y * S, S, S); }
      const paint = (q, x, y, z) => {
        const has = (a, b) => q.s.some((c) => c[0] === a && c[1] === b);
        g.fillStyle = q.c; for (const [a, b] of q.s) g.fillRect(x + a * z, y + b * z, z + 0.5, z + 0.5);
        g.fillStyle = 'rgba(255,255,255,.3)'; for (const [a, b] of q.s) if (!has(a, b - 1)) g.fillRect(x + a * z, y + b * z + 5, z, z * 0.13);
        g.strokeStyle = 'rgba(18,52,59,.2)'; g.lineWidth = 2; for (const [a, b] of q.s) g.strokeRect(x + a * z, y + b * z, z, z);
        g.strokeStyle = q === tip ? '#fff' : INK; g.lineWidth = q === tip ? 7 : 4.5; g.lineCap = 'round'; g.beginPath();
        for (const [a, b] of q.s) for (const [u, v, x1, y1, x2, y2] of [[0, -1, 0, 0, 1, 0], [0, 1, 0, 1, 1, 1], [-1, 0, 0, 0, 0, 1], [1, 0, 1, 0, 1, 1]]) if (!has(a + u, b + v)) { g.moveTo(x + (a + x1) * z, y + (b + y1) * z); g.lineTo(x + (a + x2) * z, y + (b + y2) * z); }
        g.stroke();
      };
      for (const q of list) if (q.at) paint(q, X0 + q.at[0] * S, Y0 + q.at[1] * S, S);
      for (const q of list) if (!q.at && !(drag?.q === q && drag.moved)) { const [w, h] = size(q.s); paint(q, q.slot[0] - (w * small) / 2, q.slot[1] - (h * small) / 2, small); }
      if (drag?.moved) { const [w, h] = size(drag.q.s); paint(drag.q, drag.x - (w * S) / 2, drag.y - drag.up - (h * S) / 2, S); }
    },
  };
}
