import { TAU, W, H } from '../js/core/util.js';

const C = 40;
const COLS = 14;
const ROWS = 11;
const X0 = 200;
const Y0 = 160;
const FLOOR = 600;
const LAYERS = 3;
const SETS = [
  ['#A8E6CF', '#FFF3D1', '#3FA98A'],
  ['#FFC2A8', '#FFF3D1', '#F2789F'],
  ['#CDB9EE', '#F4FAFA', '#8A6FCB'],
];

export const needs = () => ({ assets: ['soap/bg.svg'], tools: ['knife'] });

export default function soap(ctx) {
  const colors = SETS[ctx.level];
  const cells = Array.from({ length: COLS * ROWS }, () => ({ depth: 0, wait: 0 }));
  const total = cells.length * LAYERS;
  let left = total;
  const falling = [];
  let hint = 0;
  let sweep = false;
  ctx.say('刀子從上面劃過去，切好的小方塊會自己掉下來。');

  function drop(i, dir = 0) {
    const c = cells[i];
    if (c.depth >= LAYERS || c.wait > 0) return false;
    const x = X0 + (i % COLS) * C + C / 2;
    const y = Y0 + Math.floor(i / COLS) * C + C / 2;
    falling.push({
      x, y, color: colors[c.depth], rot: 0,
      vx: dir * 60 + (Math.random() - 0.5) * 130, vy: -60 - Math.random() * 120,
      vr: (Math.random() - 0.5) * 9, bounced: 0, life: 1.1,
    });
    if (falling.length > 260) falling.shift();
    c.depth++;
    c.wait = 0.22;
    left--;
    return true;
  }

  function slice(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10));
    const r = ctx.brush(27);
    let cuts = 0;
    for (let s = 0; s <= n; s++) {
      const x = x0 + ((x1 - x0) * s) / n;
      const y = y0 + ((y1 - y0) * s) / n;
      for (let i = 0; i < cells.length; i++) {
        const cx = X0 + (i % COLS) * C + C / 2;
        const cy = Y0 + Math.floor(i / COLS) * C + C / 2;
        if (Math.abs(cx - x) < r && Math.abs(cy - y) < r && drop(i, Math.sign(x1 - x0))) cuts++;
      }
    }
    for (let k = 0; k < Math.min(cuts, 4); k++) ctx.audio.crumble();
    if (cuts) {
      ctx.fx.spray(x1, y1, 3, { kind: 'chip', color: colors, speed: 130, g: 700, r: 4 });
      ctx.setProgress((1 - left / total) / 0.96);
      if (left / total < 0.04) sweep = true;
    }
  }

  return {
    cursor: 'knife',
    hint() { hint = 1.8; },
    update(dt, p) {
      hint = Math.max(0, hint - dt);
      for (const c of cells) c.wait = Math.max(0, c.wait - dt);
      if (sweep) {
        const i = cells.findIndex((c) => c.depth < LAYERS && c.wait <= 0);
        if (i >= 0) { drop(i); ctx.audio.crumble(); }
        if (!left) { sweep = false; ctx.setProgress(1); setTimeout(() => ctx.finish(), 500); }
      } else if (p.down && left) {
        for (const s of p.segs) slice(...s);
      }
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i];
        f.vy += 1500 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.rot += f.vr * dt;
        const floor = FLOOR + 14 + (i % 5) * 14;
        if (f.y > floor && f.vy > 0) {
          f.y = floor;
          if (!f.bounced && f.vy > 300 && Math.random() < 0.3) ctx.audio.thud();
          f.bounced++;
          f.vy *= -0.32;
          f.vx *= 0.7;
          f.vr *= 0.5;
        }
        if (f.bounced) f.life -= dt;
        if (f.life <= 0) falling.splice(i, 1);
      }
    },
    draw(g) {
      g.drawImage(ctx.img('soap/bg.svg'), 0, 0, W, H);
      g.fillStyle = 'rgba(18,52,59,.2)';
      g.beginPath();
      g.ellipse(X0 + (COLS * C) / 2, FLOOR + 6, (COLS * C) / 2 + 26, 15, 0, 0, TAU);
      g.fill();
      for (let i = 0; i < cells.length; i++) {
        const { depth } = cells[i];
        if (depth >= LAYERS) continue;
        // 愈裡面的層愈小愈暗，看得出深度
        const inset = depth * 3;
        const x = X0 + (i % COLS) * C + inset;
        const y = Y0 + Math.floor(i / COLS) * C + inset;
        cube(g, x, y, C - inset * 2, colors[depth], depth * 0.09);
        if (hint > 0) {
          g.globalAlpha = Math.abs(Math.sin(hint * 5)) * 0.7;
          g.strokeStyle = '#F2789F';
          g.lineWidth = 5;
          g.strokeRect(x + 4, y + 4, C - inset * 2 - 8, C - inset * 2 - 8);
          g.globalAlpha = 1;
        }
      }
      for (const f of falling) {
        g.save();
        g.globalAlpha = Math.min(1, f.life * 2.5);
        g.translate(f.x, f.y);
        g.rotate(f.rot);
        cube(g, -C / 2, -C / 2, C, f.color, 0);
        g.restore();
      }
    },
  };

  function cube(g, x, y, s, color, shade) {
    g.fillStyle = color;
    g.fillRect(x, y, s, s);
    g.fillStyle = 'rgba(255,255,255,.45)';
    g.fillRect(x, y, s, 5);
    g.fillRect(x, y, 5, s);
    g.fillStyle = 'rgba(18,52,59,.14)';
    g.fillRect(x, y + s - 6, s, 6);
    g.fillRect(x + s - 6, y, 6, s);
    if (shade) {
      g.fillStyle = `rgba(18,52,59,${shade})`;
      g.fillRect(x, y, s, s);
    }
    g.strokeStyle = 'rgba(18,52,59,.55)';
    g.lineWidth = 1.5;
    g.strokeRect(x, y, s, s);
  }
}
