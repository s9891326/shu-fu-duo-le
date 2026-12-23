import { Scene } from '../js/core/scene.js';
import { TAU, W, H } from '../js/core/util.js';

const FLOOR = 600;
// c：方塊邊長；layers：幾層；knife：刀寬；hard：有硬顆粒、要切兩刀的比例
const LEVELS = [
  { c: 56, layers: 2, knife: 38, colors: ['#A8E6CF', '#3FA98A'] },
  { c: 50, layers: 2, knife: 34, colors: ['#FFC2A8', '#F2789F'] },
  { c: 46, layers: 3, knife: 31, colors: ['#CDB9EE', '#F4FAFA', '#8A6FCB'] },
  { c: 43, layers: 3, knife: 29, colors: ['#FFF0A0', '#FFFFFF', '#FFCF33'] },
  { c: 40, layers: 4, knife: 27, colors: ['#BFE6F5', '#FFFFFF', '#5CC3E8', '#2F8FB8'] },
  { c: 40, layers: 3, knife: 26, hard: 0.15, colors: ['#FFD3DF', '#F2789F', '#C2507A'] },
  { c: 37, layers: 4, knife: 24, hard: 0.18, colors: ['#CBE3A0', '#FFF3D1', '#8DB85A', '#A8584A'] },
  { c: 35, layers: 4, knife: 23, hard: 0.22, colors: ['#D9B08C', '#FFF3D1', '#A87448', '#6E4522'] },
  { c: 32, layers: 5, knife: 21, hard: 0.25, colors: ['#8C86C9', '#5C5AA8', '#F4FAFA', '#3A3F86', '#FFCF33'] },
  { c: 30, layers: 6, knife: 20, hard: 0.3, colors: ['#F2789F', '#F2A65A', '#FFCF33', '#7CC46A', '#5CC3E8', '#A88BE0'] },
];

export const needs = () => ({ assets: ['soap/bg.svg'], tools: ['knife'] });

export default function soap(ctx) {
  const { c: C, layers: LAYERS, knife, hard = 0, colors } = LEVELS[ctx.level];
  const COLS = Math.floor(560 / C);
  const ROWS = Math.floor(440 / C);
  const X0 = 480 - (COLS * C) / 2;
  const Y0 = FLOOR - ROWS * C;
  const cells = Array.from({ length: COLS * ROWS }, () => ({
    depth: 0, wait: 0, hits: 0, hard: Array.from({ length: LAYERS }, () => ctx.rand() < hard),
  }));
  const total = cells.length * LAYERS;
  let left = total;
  const falling = [];
  let hint = 0;
  let sweep = false;
  let run = 0; // 這一刀不放手切下幾塊
  const scene = new Scene(ctx, paint);
  ctx.say(hard ? '有顆粒的小塊比較硬，要切兩刀。其他的劃過去就會掉。' : '刀子從上面劃過去，切好的小方塊會自己掉下來。');

  function drop(i, dir = 0, force = false) {
    const c = cells[i];
    if (c.depth >= LAYERS || c.wait > 0) return false;
    const x = X0 + (i % COLS) * C + C / 2;
    const y = Y0 + Math.floor(i / COLS) * C + C / 2;
    scene.mark(x - C / 2 - 2, y - C / 2 - 2, x + C / 2 + 2, y + C / 2 + 2);
    if (!force && c.hard[c.depth] && !c.hits) {
      c.hits = 1;
      c.wait = 0.3;
      ctx.audio.chip();
      return false;
    }
    c.hits = 0;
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
    const r = ctx.brush(knife);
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
      if (run < 30 && run + cuts >= 30) ctx.event('slice');
      run += cuts;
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
      if (!p.down) run = 0;
      if (sweep) {
        const i = cells.findIndex((c) => c.depth < LAYERS && c.wait <= 0);
        if (i >= 0) { drop(i, 0, true); ctx.audio.crumble(); }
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
      scene.draw(g);
      if (hint > 0) {
        g.globalAlpha = Math.abs(Math.sin(hint * 5)) * 0.7;
        g.strokeStyle = '#F2789F';
        g.lineWidth = 5;
        for (let i = 0; i < cells.length; i++) {
          if (cells[i].depth >= LAYERS) continue;
          const [x, y, s] = place(i);
          g.strokeRect(x + 4, y + 4, s - 8, s - 8);
        }
        g.globalAlpha = 1;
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

  // 愈裡面的層愈小愈暗，看得出深度
  function place(i) {
    const inset = Math.min(cells[i].depth * 1.8, C * 0.13);
    return [X0 + (i % COLS) * C + inset, Y0 + Math.floor(i / COLS) * C + inset, C - inset * 2];
  }

  function paint(g, [x0, y0, x1, y1]) {
    g.drawImage(ctx.img('soap/bg.svg'), 0, 0, W, H);
    g.fillStyle = 'rgba(18,52,59,.2)';
    g.beginPath();
    g.ellipse(X0 + (COLS * C) / 2, FLOOR + 6, (COLS * C) / 2 + 26, 15, 0, 0, TAU);
    g.fill();
    for (let i = 0; i < cells.length; i++) {
      const { depth, hits, hard: seeds } = cells[i];
      if (depth >= LAYERS) continue;
      const [x, y, s] = place(i);
      if (x + s + 2 < x0 || x - 2 > x1 || y + s + 2 < y0 || y - 2 > y1) continue;
      cube(g, x, y, s, colors[depth], depth * 0.05);
      if (seeds[depth]) seed(g, x, y, s, hits);
    }
  }

  // 硬顆粒；切過第一刀會出現裂痕
  function seed(g, x, y, s, cracked) {
    g.fillStyle = 'rgba(18,52,59,.62)';
    for (const [a, b] of [[0.3, 0.35], [0.65, 0.3], [0.5, 0.65]]) {
      g.beginPath();
      g.arc(x + s * a, y + s * b, s * 0.09, 0, TAU);
      g.fill();
    }
    if (!cracked) return;
    g.strokeStyle = '#12343B';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(x + s * 0.1, y + s * 0.2);
    g.lineTo(x + s * 0.45, y + s * 0.45);
    g.lineTo(x + s * 0.4, y + s * 0.6);
    g.lineTo(x + s * 0.9, y + s * 0.85);
    g.stroke();
  }

  function cube(g, x, y, s, color, shade) {
    g.fillStyle = color;
    g.fillRect(x, y, s, s);
    g.fillStyle = 'rgba(255,255,255,.45)';
    const e = s * 0.12;
    g.fillRect(x, y, s, e);
    g.fillRect(x, y, e, s);
    g.fillStyle = 'rgba(18,52,59,.14)';
    g.fillRect(x, y + s - e, s, e);
    g.fillRect(x + s - e, y, e, s);
    if (shade) {
      g.fillStyle = `rgba(18,52,59,${shade})`;
      g.fillRect(x, y, s, s);
    }
    g.strokeStyle = 'rgba(18,52,59,.55)';
    g.lineWidth = 1.5;
    g.strokeRect(x, y, s, s);
  }
}
