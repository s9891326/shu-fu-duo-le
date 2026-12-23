import { clamp, TAU, W, H } from '../js/core/util.js';

const LAND = [1, 2, 3, 4];
const PORT = [5, 6, 7, 8];
const WALLS = ['#E9B44C', '#4E9FA8', '#D9798B'];

// 每列由左到右擺，l = 橫式、p = 直式
const LAYOUTS = [
  { k: 0.92, rows: ['lpl', 'lpl'] },
  { k: 0.86, rows: ['plpl', 'lplp'] },
  { k: 0.68, rows: ['lplpl', 'plplp'] },
];

const pic = (i) => `frames/pic-${i}.svg`;
export const needs = () => ({ assets: [...LAND, ...PORT].map(pic) });

export default function frames(ctx) {
  const r = ctx.rand;
  const layout = LAYOUTS[ctx.level];
  const pools = { l: r.shuffle(LAND), p: r.shuffle(PORT) };
  const used = { l: 0, p: 0 };
  const list = [];
  layout.rows.forEach((row, ri) => {
    const sizes = [...row].map((t) => (t === 'l' ? [240, 180] : [180, 240]).map((v) => v * layout.k));
    const free = W - sizes.reduce((s, [w]) => s + w, 0);
    const gap = free / (row.length + 1);
    let x = gap;
    [...row].forEach((t, i) => {
      const [w, h] = sizes[i];
      const pool = pools[t];
      const tilt = r.range(0.09, 0.34) * (r() < 0.5 ? -1 : 1);
      list.push({
        img: ctx.img(pic(pool[used[t]++ % pool.length])),
        x: x + w / 2, y: 175 + ri * 285, w, h, a: tilt, ok: false, glow: 0,
      });
      x += w + gap;
    });
  });

  let held = null;
  let hint = 0;
  ctx.say('按住歪掉的畫，往左右轉到水平。對了會喀一聲。');

  const hit = (p) => [...list].reverse().find((f) => {
    const dx = p.x - f.x;
    const dy = p.y - f.y;
    const c = Math.cos(-f.a);
    const s = Math.sin(-f.a);
    return Math.abs(dx * c - dy * s) < f.w / 2 + 12 && Math.abs(dx * s + dy * c) < f.h / 2 + 12;
  });

  return {
    state: list,
    css: 'grab',
    hint() { hint = 1.8; },
    down(p) {
      const f = hit(p);
      if (f && !f.ok) held = f;
    },
    move(p) {
      if (!held) return;
      // 拖曳量換算成繞中心的轉動；太靠近中心時限制力臂，避免亂甩
      const rx = p.x - held.x;
      const ry = p.y - held.y;
      const d2 = Math.max(rx * rx + ry * ry, 90 * 90);
      const turn = (rx * p.dy - ry * p.dx) / d2;
      const before = held.a;
      held.a = clamp(held.a + turn, -0.6, 0.6);
      if (Math.abs(held.a) < 0.02 || before * held.a < 0) {
        const f = held;
        held = null;
        f.a = 0;
        f.ok = true;
        f.glow = 1;
        ctx.audio.click();
        ctx.fx.sparkle(f.x, f.y, 6, f.w / 2);
        const n = list.filter((q) => q.ok).length;
        ctx.setProgress(n / list.length);
        if (n === list.length) ctx.finish();
      }
    },
    up() { held = null; },
    update(dt) {
      hint = Math.max(0, hint - dt);
      for (const f of list) f.glow = Math.max(0, f.glow - dt * 1.4);
    },
    draw(g) {
      g.fillStyle = WALLS[ctx.level];
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.13)';
      for (let x = 0; x < W; x += 80) g.fillRect(x, 0, 40, 620);
      g.fillStyle = '#FFF3D1';
      g.fillRect(0, 620, W, 100);
      g.fillStyle = '#12343B';
      g.fillRect(0, 617, W, 5);
      g.fillStyle = 'rgba(18,52,59,.12)';
      g.fillRect(0, 640, W, 8);
      for (const f of list) {
        g.save();
        g.translate(f.x, f.y);
        // 釘子和吊線固定在牆上，畫框繞中心轉
        const s = Math.sin(f.a);
        g.strokeStyle = '#12343B';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(-f.w * 0.3 + s * f.h * 0.5, -f.h / 2 - s * f.w * 0.3);
        g.lineTo(0, -f.h / 2 - 26);
        g.lineTo(f.w * 0.3 + s * f.h * 0.5, -f.h / 2 + s * f.w * 0.3);
        g.stroke();
        g.fillStyle = '#C9DADB';
        g.beginPath();
        g.arc(0, -f.h / 2 - 27, 6, 0, TAU);
        g.fill();
        g.stroke();
        g.rotate(f.a);
        g.fillStyle = 'rgba(18,52,59,.25)';
        g.fillRect(-f.w / 2 + 7, -f.h / 2 + 10, f.w, f.h);
        g.drawImage(f.img, -f.w / 2, -f.h / 2, f.w, f.h);
        if (f.glow > 0 || (hint > 0 && !f.ok)) {
          g.globalAlpha = f.ok ? f.glow : Math.abs(Math.sin(hint * 5));
          g.strokeStyle = f.ok ? '#fff' : '#F2789F';
          g.lineWidth = 9;
          g.strokeRect(-f.w / 2 - 5, -f.h / 2 - 5, f.w + 10, f.h + 10);
        }
        g.restore();
        if (f === held) level(g, f);
      }
    },
  };

  // 拿著的時候，下面出現一支水平儀
  function level(g, f) {
    const y = Math.min(f.y + f.h / 2 + 44, H - 30);
    g.save();
    g.translate(f.x, y);
    g.fillStyle = '#FFCF33';
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(-85, -18, 170, 36, 8);
    g.fill();
    g.stroke();
    g.fillStyle = '#B9E769';
    g.beginPath();
    g.roundRect(-62, -10, 124, 20, 10);
    g.fill();
    g.stroke();
    g.fillStyle = '#F4FAFA';
    g.beginPath();
    g.arc(clamp(-f.a * 160, -50, 50), 0, 8, 0, TAU);
    g.fill();
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-12, -10); g.lineTo(-12, 10);
    g.moveTo(12, -10); g.lineTo(12, 10);
    g.stroke();
    g.restore();
  }
}
