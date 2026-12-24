import { backdrop, INK } from '../js/core/kit.js';
import { makeCanvas } from '../js/core/util.js';

const LEVELS = [['jigsaw/pic-3.svg', 4, 3], ['jigsaw/pic-4.svg', 5, 3], ['tiles/mosaic-2.svg', 5, 4], ['jigsaw/pic-1.svg', 6, 4], ['tiles/mosaic-5.svg', 6, 4], ['jigsaw/pic-2.svg', 6, 5], ['tiles/mosaic-4.svg', 7, 5], ['tiles/mosaic-1.svg', 7, 5], ['tiles/mosaic-6.svg', 8, 5], ['tiles/mosaic-3.svg', 8, 6]];
export const needs = (lv) => ({ assets: [LEVELS[lv][0]] });
const [X0, Y0, BW, BH] = [180, 24, 600, 450];

export default function jigsaw(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const [file, cols, rows] = LEVELS[lv];
  const img = ctx.img(file);
  const [w, h] = [BW / cols, BH / rows];
  const pad = Math.min(w, h) * 0.3;
  const side = Array.from({ length: rows * cols }, () => [r.pick([1, -1]), r.pick([1, -1])]); // 右邊、下面的凸凹
  // 一條邊：從 a 到 b，k 是凸(1)、凹(-1)、平(0)
  function edge(g, ax, ay, bx, by, k) {
    if (!k) { g.lineTo(bx, by); return; }
    const [dx, dy] = [bx - ax, by - ay];
    const [nx, ny] = [dy / Math.hypot(dx, dy), -dx / Math.hypot(dx, dy)];
    const z = Math.min(w, h) * 0.24 * k;
    const at = (t, o) => [ax + dx * t + nx * z * o, ay + dy * t + ny * z * o];
    g.lineTo(...at(0.38, 0));
    g.bezierCurveTo(...at(0.44, 0.3), ...at(0.26, 1), ...at(0.5, 1.05));
    g.bezierCurveTo(...at(0.74, 1), ...at(0.56, 0.3), ...at(0.62, 0));
    g.lineTo(bx, by);
  }
  const outline = (g, c, q) => {
    const s = (a, b, k) => side[b * cols + a][k];
    g.beginPath(); g.moveTo(0, 0);
    edge(g, 0, 0, w, 0, q ? -s(c, q - 1, 1) : 0);
    edge(g, w, 0, w, h, c < cols - 1 ? s(c, q, 0) : 0);
    edge(g, w, h, 0, h, q < rows - 1 ? s(c, q, 1) : 0);
    edge(g, 0, h, 0, 0, c ? -s(c - 1, q, 0) : 0);
    g.closePath();
  };
  const Z = Math.max(1, Math.min(2, ctx.scale));
  const pieces = r.shuffle([...Array(rows * cols).keys()]).map((i) => {
    const [c, q] = [i % cols, Math.floor(i / cols)];
    const pic = makeCanvas((w + pad * 2) * Z, (h + pad * 2) * Z);
    const g = pic.getContext('2d');
    g.scale(Z, Z); g.translate(pad, pad);
    outline(g, c, q);
    g.save(); g.clip(); g.drawImage(img, -c * w, -q * h, BW, BH); g.restore();
    g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    // 散在圖框外面：下方和左右兩側
    const k = r();
    const [x, y] = k < 0.6 ? [r.range(70, 890), r.range(545, 665)] : [k < 0.8 ? r.range(50, 125) : r.range(835, 910), r.range(70, 560)];
    return { i, pic, hx: X0 + (c + 0.5) * w, hy: Y0 + (q + 0.5) * h, x, y, ok: false, t: 0 };
  });
  let done = 0;
  let drag = null;
  let tip = null;
  let clock = 0;
  let over = false;
  ctx.say('把拼圖拖到框框裡，位置對了會自己卡住。');
  const top = () => pieces.findLast((q) => !q.ok);
  return {
    css: 'grab',
    down(p) {
      if (over) return;
      const near = pieces.filter((q) => !q.ok && Math.abs(q.x - p.x) < w * 0.55 && Math.abs(q.y - p.y) < h * 0.55);
      const q = near.at(-1);
      if (!q) return;
      pieces.splice(pieces.indexOf(q), 1); pieces.push(q);
      drag = { q, dx: q.x - p.x, dy: q.y - p.y };
      if (tip !== q) tip = null;
      ctx.audio.pluck();
    },
    move(p) { if (drag && p.down) { drag.q.x = Math.min(940, Math.max(20, p.x + drag.dx)); drag.q.y = Math.min(700, Math.max(20, p.y + drag.dy)); } },
    up() {
      if (!drag) return;
      const { q } = drag;
      drag = null;
      if (Math.hypot(q.x - q.hx, q.y - q.hy) > Math.min(w, h) * (ctx.narrow ? 0.42 : 0.32)) { ctx.audio.chip(); return; }
      Object.assign(q, { x: q.hx, y: q.hy, ok: true, t: 1 });
      pieces.splice(pieces.indexOf(q), 1); pieces.unshift(q);
      done++; tip = null;
      ctx.audio.click(); ctx.audio.tone({ f: 400 + done * 12, t: 0.12, type: 'triangle', gain: 0.2 });
      ctx.setProgress(done / pieces.length);
      if (done === pieces.length) { over = true; ctx.finish('一片都沒少，完成了。'); }
    },
    hint() { tip = top(); if (tip) ctx.say('亮起來的這片，放到虛線框那裡。'); },
    bot() { const q = top(); return over || !q ? null : { drag: [[q.x, q.y], [q.hx, q.hy]] }; },
    update(dt) { clock += dt; for (const q of pieces) q.t = Math.max(0, q.t - dt * 2.5); },
    draw(g) {
      backdrop(g, '#7FB7A8', 'rgba(255,255,255,.1)');
      g.fillStyle = '#A9714B'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.roundRect(X0 - 14, Y0 - 14, BW + 28, BH + 28, 10); g.fill(); g.stroke();
      g.fillStyle = '#F4EAD6'; g.fillRect(X0, Y0, BW, BH);
      // 前面幾關底下有淡淡的圖可以對
      g.globalAlpha = lv < 3 ? 0.22 : lv < 6 ? 0.1 : 0; if (g.globalAlpha) g.drawImage(img, X0, Y0, BW, BH); g.globalAlpha = 1;
      for (const q of pieces) {
        const lit = q === tip;
        if (!q.ok && drag?.q === q) { g.save(); g.shadowColor = 'rgba(18,52,59,.5)'; g.shadowBlur = 16; g.shadowOffsetY = 9; }
        g.drawImage(q.pic, q.x - w / 2 - pad, q.y - h / 2 - pad, w + pad * 2, h + pad * 2);
        if (!q.ok && drag?.q === q) g.restore();
        if (lit || q.t) { g.save(); g.translate(q.x - w / 2, q.y - h / 2); outline(g, q.i % cols, Math.floor(q.i / cols)); g.fillStyle = `rgba(255,255,255,${q.t * 0.6})`; g.fill(); if (lit) { g.strokeStyle = '#FFCF33'; g.lineWidth = 6; g.stroke(); } g.restore(); }
      }
      if (tip) { g.save(); g.translate(tip.hx - w / 2, tip.hy - h / 2); outline(g, tip.i % cols, Math.floor(tip.i / cols)); g.setLineDash([9, 7]); g.lineDashOffset = -clock * 30; g.strokeStyle = '#E8533F'; g.lineWidth = 5; g.stroke(); g.restore(); }
    },
  };
}
