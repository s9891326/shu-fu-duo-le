import { clamp, ramp, TAU, W, H } from '../js/core/util.js';

// 第 4 關起不會自動卡進去，要在水平停一下；第 7 關起歪很大；第 9 關起會上下顛倒。
const LAND = [1, 2, 3, 4, 9, 10];
const PORT = [5, 6, 7, 8, 11, 12];
const WALLS = ['#E9B44C', '#4E9FA8', '#D9798B', '#7FAE6A', '#8C86C9'];
const FROM_HOLD = 3;
const MAX_TILT = [0.3, 0.35, 0.4, 0.45, 0.5, 0.6, 1.1, 1.6, Math.PI, Math.PI];
const HOLD = 0.28;

const pic = (i) => `frames/pic-${i}.svg`;
export const needs = () => ({ assets: [...LAND, ...PORT].map(pic) });

const norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function place(count, r) {
  const rows = count <= 4 ? [2, 2] : count <= 10 ? [Math.ceil(count / 2), Math.floor(count / 2)] : [Math.ceil(count / 3), Math.ceil((count - 1) / 3), Math.floor(count / 3)];
  const rowH = 610 / rows.length;
  const pools = { l: r.shuffle(LAND), p: r.shuffle(PORT) };
  const used = { l: 0, p: 0 };
  const out = [];
  rows.forEach((n, ri) => {
    const kinds = Array.from({ length: n }, (_, i) => ((i + ri) % 2 ? 'p' : 'l'));
    const sum = kinds.reduce((s, t) => s + (t === 'l' ? 240 : 180), 0);
    const k = Math.min(0.95, (rowH - 68) / 240, (W - 34 * (n + 1)) / sum);
    const gap = (W - sum * k) / (n + 1);
    let x = gap;
    for (const t of kinds) {
      const w = (t === 'l' ? 240 : 180) * k;
      const h = (t === 'l' ? 180 : 240) * k;
      out.push({ pic: pools[t][used[t]++ % pools[t].length], x: x + w / 2, y: rowH * (ri + 0.5) + 18, w, h });
      x += w + gap;
    }
  });
  return out;
}

export default function frames(ctx) {
  const lv = ctx.level;
  const r = ctx.rand;
  const hold = lv >= FROM_HOLD;
  const tolerance = hold ? ramp(lv, 0.034, 0.014) : 0.02;
  const list = place([6, 7, 8, 8, 9, 10, 11, 11, 12, 13][lv], r).map((f, i) => {
    // 後面的關卡混進幾幅「只歪一點點」的，要仔細看
    const subtle = hold && i % 3 === 2;
    const tilt = subtle ? r.range(0.05, 0.08) : r.range(MAX_TILT[lv] * 0.35, MAX_TILT[lv]);
    const a = tilt * (r() < 0.5 ? -1 : 1);
    return { ...f, img: ctx.img(pic(f.pic)), a, flipped: tilt > 2.4, ok: false, glow: 0, still: 0 };
  });

  let held = null;
  let hint = 0;
  ctx.say(hold ? '轉到水平，停一下，喀一聲才算對。看水平儀的泡泡最準。' : '按住歪掉的畫，往左右轉到水平。對了會喀一聲。');

  const hit = (p) => [...list].reverse().find((f) => {
    if (f.ok) return false;
    const dx = p.x - f.x;
    const dy = p.y - f.y;
    const c = Math.cos(-f.a);
    const s = Math.sin(-f.a);
    return Math.abs(dx * c - dy * s) < f.w / 2 + 12 && Math.abs(dx * s + dy * c) < f.h / 2 + 12;
  });

  function lock(f) {
    held = null;
    Object.assign(f, { a: 0, ok: true, glow: 1 });
    if (f.flipped) ctx.event('upside');
    ctx.audio.click();
    ctx.fx.sparkle(f.x, f.y, 6, f.w / 2);
    const n = list.filter((q) => q.ok).length;
    ctx.setProgress(n / list.length);
    if (n === list.length) ctx.finish();
  }

  return {
    state: list,
    css: 'grab',
    hint() { hint = 1.8; },
    down(p) { held = hit(p) || null; if (held) held.still = 0; },
    move(p) {
      if (!held) return;
      // 拖曳量換算成繞中心的轉動；太靠近中心時限制力臂，避免亂甩
      const rx = p.x - held.x;
      const ry = p.y - held.y;
      const d2 = Math.max(rx * rx + ry * ry, 90 * 90);
      let turn = (rx * p.dy - ry * p.dx) / d2;
      // 需要停準的關卡，接近水平時自動變慢，手指粗也能微調
      if (hold && Math.abs(held.a) < 0.14) turn *= 0.35;
      const before = held.a;
      held.a = norm(held.a + turn);
      const crossed = before * held.a < 0 && Math.abs(before) < 1;
      if (!hold && (Math.abs(held.a) < tolerance || crossed)) lock(held);
    },
    up() {
      if (held && Math.abs(held.a) < tolerance) lock(held);
      held = null;
    },
    update(dt) {
      hint = Math.max(0, hint - dt);
      for (const f of list) f.glow = Math.max(0, f.glow - dt * 1.4);
      if (held && hold) {
        held.still = Math.abs(held.a) < tolerance ? held.still + dt : 0;
        if (held.still > HOLD) lock(held);
      }
    },
    draw(g) {
      g.fillStyle = WALLS[lv % WALLS.length];
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.13)';
      for (let x = 0; x < W; x += 80) g.fillRect(x, 0, 40, 640);
      g.fillStyle = '#FFF3D1';
      g.fillRect(0, 640, W, 80);
      g.fillStyle = '#12343B';
      g.fillRect(0, 637, W, 5);
      g.fillStyle = 'rgba(18,52,59,.12)';
      g.fillRect(0, 658, W, 8);
      for (const f of list) if (f !== held) drawFrame(g, f);
      if (held) {
        drawFrame(g, held);
        level(g, held);
      }
    },
  };

  function drawFrame(g, f) {
    g.save();
    g.translate(f.x, f.y);
    // 釘子固定在牆上，畫框繞中心轉，吊線跟著框角
    const c = Math.cos(f.a);
    const s = Math.sin(f.a);
    const corner = (x, y) => [x * c - y * s, x * s + y * c];
    g.strokeStyle = '#12343B';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(...corner(-f.w * 0.3, -f.h / 2));
    g.lineTo(0, -f.h / 2 - 22);
    g.lineTo(...corner(f.w * 0.3, -f.h / 2));
    g.stroke();
    g.fillStyle = '#C9DADB';
    g.beginPath();
    g.arc(0, -f.h / 2 - 23, 5, 0, TAU);
    g.fill();
    g.stroke();
    g.rotate(f.a);
    g.fillStyle = 'rgba(18,52,59,.25)';
    g.fillRect(-f.w / 2 + 6, -f.h / 2 + 8, f.w, f.h);
    g.drawImage(f.img, -f.w / 2, -f.h / 2, f.w, f.h);
    if (f.glow > 0 || (hint > 0 && !f.ok)) {
      g.globalAlpha = f.ok ? f.glow : Math.abs(Math.sin(hint * 5));
      g.strokeStyle = f.ok ? '#fff' : '#F2789F';
      g.lineWidth = 8;
      g.strokeRect(-f.w / 2 - 4, -f.h / 2 - 4, f.w + 8, f.h + 8);
    }
    g.restore();
  }

  // 拿著的時候，下面出現一支水平儀
  function level(g, f) {
    const below = f.y + f.h / 2 + 44;
    const y = below < H - 24 ? below : f.y - f.h / 2 - 50;
    const good = Math.abs(f.a) < tolerance;
    g.save();
    g.translate(clamp(f.x, 95, W - 95), y);
    g.fillStyle = '#FFCF33';
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(-85, -18, 170, 36, 8);
    g.fill();
    g.stroke();
    g.fillStyle = good ? '#7FE08A' : '#B9E769';
    g.beginPath();
    g.roundRect(-62, -10, 124, 20, 10);
    g.fill();
    g.stroke();
    g.fillStyle = '#F4FAFA';
    g.beginPath();
    g.arc(clamp(-f.a * 200, -50, 50), 0, 8, 0, TAU);
    g.fill();
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-12, -10); g.lineTo(-12, 10);
    g.moveTo(12, -10); g.lineTo(12, 10);
    g.stroke();
    g.restore();
  }
}
