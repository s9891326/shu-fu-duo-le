import { Scene } from '../js/core/scene.js';
import { plate } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const [CX, CY] = [480, 366];
const LOOKS = [
  { shape: 'heart', soft: '#F9B4C8', shell: ['#E8533F'] },
  { shape: 'cloud', soft: '#CBEBF8', shell: ['#5CC3E8', '#F4FAFA'] },
  { shape: 'star', soft: '#FFE9A0', shell: ['#FFCF33', '#FF9F4A'] },
  { shape: 'bear', soft: '#F1CFA5', shell: ['#A9714B', '#F2C48D'] },
  { shape: 'donut', soft: '#F6D9A8', shell: ['#F2789F', '#FFF3D1'] },
  { shape: 'paw', soft: '#F7C6D4', shell: ['#5A4A78', '#B497D6', '#F2789F'] },
  { shape: 'fish', soft: '#FFD9B0', shell: ['#2F8F83', '#5CC3E8', '#FFCF33'] },
  { shape: 'moon', soft: '#FFF3D1', shell: ['#2C4F86', '#7C6BC0', '#FFCF33'] },
  { shape: 'cat', soft: '#FFE3C2', shell: ['#3E4A52', '#FF9F4A', '#FFF3D1'] },
  { shape: 'gem', soft: '#D9F6F2', shell: ['#1F7A55', '#5CC3E8', '#B497D6', '#F2789F'] },
];
const ring = (f, n = 90) => Array.from({ length: n }, (_, i) => f((i / n) * TAU));
// 每個形狀是一圈或好幾圈點（好幾圈就疊在一起）
const SHAPES = {
  heart: () => [ring((t) => [Math.sin(t) ** 3 * 285, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 17 - 8])],
  cloud: () => [[-170, 50, 120], [-50, -50, 150], [110, -20, 135], [195, 70, 100], [20, 80, 140]].map(([x, y, s]) => ring((t) => [x + Math.cos(t) * s, y + Math.sin(t) * s], 50)),
  star: () => [Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU - Math.PI / 2; const d = i % 2 ? 165 : 300; return [Math.cos(a) * d, Math.sin(a) * d + 20]; })],
  bear: () => [[-165, -165, 82], [165, -165, 82], [0, 20, 240]].map(([x, y, s]) => ring((t) => [x + Math.cos(t) * s * (s > 100 ? 1.12 : 1), y + Math.sin(t) * s], 60)),
  donut: () => [ring((t) => [Math.cos(t) * 285, Math.sin(t) * 265])],
  paw: () => [ring((t) => [Math.cos(t) * 185, 95 + Math.sin(t) * 150]), ...[[-215, -45, 72], [-90, -165, 80], [90, -165, 80], [215, -45, 72]].map(([x, y, s]) => ring((t) => [x + Math.cos(t) * s, y + Math.sin(t) * s * 1.2], 50))],
  fish: () => [ring((t) => [-60 + Math.cos(t) * 260, Math.sin(t) * 185]), [[130, 0], [335, -190], [295, 0], [335, 190]]],
  moon: () => [[...ring((t) => t, 60).filter((t) => t > 0.75 && t < TAU - 0.75).map((t) => [Math.cos(t) * 280 + 40, Math.sin(t) * 280]), ...Array.from({ length: 24 }, (_, i) => { const a = -1.32 - (i / 23) * (TAU - 2.64); return [Math.cos(a) * 197 + 196, Math.sin(a) * 197]; })]],
  cat: () => [ring((t) => [Math.cos(t) * 270, 30 + Math.sin(t) * 225]), [[-255, 30], [-225, -265], [-60, -170]], [[255, 30], [225, -265], [60, -170]]],
  gem: () => [[[-180, -210], [180, -210], [305, -70], [0, 285], [-305, -70]]],
};
const within = (poly, x, y) => { let on = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b, c, d] = [...poly[i], ...poly[j]]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) on = !on; } return on; };

export const needs = () => ({ assets: ['crush/bg.svg'] });

export default function crush(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const look = LOOKS[lv];
  const parts = SHAPES[look.shape]();
  const hole = look.shape === 'donut' ? 82 : 0;
  const outline = (g) => { g.beginPath(); for (const q of parts) { q.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); } };
  const solid = (x, y) => parts.some((q) => within(q, x, y)) && Math.hypot(x, y) > hole;
  const size = ramp(lv, 74, 44); // 碎片大小
  // 一層殼切成一片片不規則的碎片
  const shells = look.shell.map((color, z) => {
    const sites = [];
    const s = size * (1 - z * 0.06);
    for (let y = -320; y < 320; y += s) for (let x = -350; x < 350; x += s) {
      const q = [x + r.range(0.08, 0.92) * s, y + r.range(0.08, 0.92) * s];
      sites.push(q);
    }
    const cells = sites.map(([x, y]) => {
      let poly = [[x - 120, y - 120], [x + 120, y - 120], [x + 120, y + 120], [x - 120, y + 120]];
      for (const [a, b] of sites) {
        if ((a === x && b === y) || Math.hypot(a - x, b - y) > s * 3) continue;
        const [nx, ny, m] = [a - x, b - y, (a * a + b * b - x * x - y * y) / 2];
        const out = [];
        poly.forEach((p, i) => {
          const q = poly[(i + 1) % poly.length];
          const [dp, dq] = [p[0] * nx + p[1] * ny - m, q[0] * nx + q[1] * ny - m];
          if (dp <= 0) out.push(p);
          if (dp * dq < 0) { const k = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
        });
        poly = out;
      }
      return { x, y, poly, z };
    }).filter((c) => solid(c.x, c.y) || c.poly.some(([x, y]) => solid(x, y)));
    // 有些碎片特別厚，要壓久一點
    for (const c of cells) { c.thick = lv > 1 && r() < ramp(lv, 0.05, 0.3); c.full = c.hp = c.thick ? 3 : 1; c.tilt = r.range(-0.1, 0.1); }
    return { color, cells };
  });
  const all = shells.flatMap((s) => s.cells);
  const reach = ctx.brush(rampInt(lv, 56, 42));
  let flying = [];
  let left = all.length;
  let clock = 0;
  let dent = 0;
  let at = null;
  let push = 0;
  let sweep = false;
  let glow = 0;
  let burst = 0; // 這一下碎了幾片
  ctx.say('按下去喀滋一聲，按著不放可以壓碎厚的地方。把脆皮全部捏掉。');
  const scene = new Scene(ctx, paintAll);
  scene.markAll();

  // 只能碰到最外面那一層
  const top = (c) => !all.some((o) => o.z < c.z && o.hp > 0 && Math.hypot(o.x - c.x, o.y - c.y) < size * 0.72);
  function hurt(c, n) {
    const before = c.hp;
    c.hp -= n;
    scene.mark(CX + c.x - 100, CY + c.y - 100, CX + c.x + 100, CY + c.y + 100);
    if (c.hp > 0) { if (Math.ceil(before) !== Math.ceil(c.hp)) ctx.audio.chip(); return; }
    c.hp = 0;
    left--;
    burst++;
    if (burst === 8) ctx.event('handful');
    ctx.audio.hit({ f: 1600 + r() * 2600, q: 3, t: 0.05, gain: 0.5 });
    if (burst % 3 === 1) ctx.audio.crumble();
    const a = Math.atan2(c.y - (at?.[1] ?? 0), c.x - (at?.[0] ?? 0));
    flying.push({ c, x: 0, y: 0, vx: Math.cos(a) * r.range(60, 220), vy: Math.sin(a) * 90 - r.range(130, 330), a: 0, va: r.range(-7, 7), t: 0 });
    ctx.fx.spray(CX + c.x, CY + c.y, 5, { color: [shells[c.z].color, '#fff'], speed: 190, kind: 'chip', r: 5 });
    ctx.setProgress(1 - left / all.length);
    if (left <= all.length * 0.035 && !sweep) { sweep = true; at = [0, 0]; }
  }
  function press(n, wide) {
    const [x, y] = at;
    const near = all.filter((c) => c.hp > 0 && Math.hypot(c.x - x, c.y - y) < wide + size * 0.3 && top(c)).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    near.forEach((c, i) => hurt(c, i ? n * 0.6 : n));
  }
  return {
    get state() { return { all, left }; },
    css: 'pointer',
    hint() { glow = 2.4; ctx.say(`還有 ${left} 片，亮起來的地方就是。`); },
    bot() {
      if (left <= 0 || sweep) return null;
      const c = all.find((q) => q.hp > 0 && top(q));
      return c ? { tap: [CX + c.x, CY + c.y] } : null;
    },
    down(p) { at = [p.x - CX, p.y - CY]; push = 0; burst = 0; if (solid(...at) || all.some((c) => c.hp > 0 && Math.hypot(c.x - at[0], c.y - at[1]) < size * 0.6)) { dent = 1; press(1, reach * 0.75); ctx.audio.tone({ f: 170, to: 110, t: 0.08, type: 'triangle', gain: 0.2 }); } },
    move(p) { if (p.down) at = [p.x - CX, p.y - CY]; },
    up() { if (!sweep) at = null; },
    update(dt, p) {
      clock += dt;
      glow = Math.max(0, glow - dt);
      dent = p.down ? Math.min(1, dent + dt * 3) : Math.max(0, dent - dt * 5);
      if (sweep) { const c = all.find((q) => q.hp > 0); if (c && Math.random() < dt * 22) hurt(c, 9); if (!c && left === 0) { left = -1; ctx.finish('喀滋喀滋，全部捏碎了。'); } } else if (p.down && at) {
        // 按愈久壓得愈開
        push += dt;
        if (push > 0.16) press(dt * 3.4, reach * clamp(0.5 + push * 0.5, 0, 1.25));
      }
      flying = flying.filter((q) => { q.t += dt; q.vy += 1300 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt; return q.y < 560; });
    },
    draw(g) {
      scene.draw(g);
      if (glow) { g.save(); g.translate(CX, CY); g.fillStyle = `rgba(255,255,255,${0.35 + 0.35 * Math.sin(clock * 9)})`; for (const c of all) if (c.hp > 0 && top(c)) { g.beginPath(); for (const q of c.poly) g.lineTo(...q); g.fill(); } g.restore(); }
      if (at && dent && !sweep && solid(...at)) { g.fillStyle = `rgba(18,52,59,${0.16 * dent})`; g.beginPath(); g.ellipse(CX + at[0], CY + at[1] + 4, reach * (0.6 + dent * 0.4), reach * (0.5 + dent * 0.36), 0, 0, TAU); g.fill(); }
      for (const q of flying) {
        g.save();
        g.translate(CX + q.c.x + q.x, CY + q.c.y + q.y);
        g.rotate(q.a);
        g.translate(-q.c.x, -q.c.y);
        piece(g, q.c, false);
        g.restore();
      }
      plate(g, 800, 14, 144, 44, `${Math.max(0, left)} 片`, { size: 26, fill: '#FFCF33' });
    },
  };
  function piece(g, c, inside = true) {
    g.beginPath();
    for (const q of c.poly) g.lineTo(...q);
    g.closePath();
    g.fillStyle = shells[c.z].color;
    g.fill();
    g.fillStyle = c.tilt > 0 ? `rgba(255,255,255,${c.tilt * 1.6})` : `rgba(18,52,59,${-c.tilt * 1.1})`;
    g.fill();
    if (c.thick) { g.fillStyle = 'rgba(18,52,59,.2)'; g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; for (const [x, y] of [[-7, -5], [6, -2], [-1, 8]]) { g.beginPath(); g.arc(c.x + x, c.y + y, 3.5, 0, TAU); g.fill(); } }
    g.strokeStyle = inside ? 'rgba(18,52,59,.3)' : '#12343B';
    g.lineWidth = inside ? 2 : 3;
    g.lineJoin = 'round';
    g.stroke();
    if (c.hp > 0 && c.hp < c.full) { g.strokeStyle = '#12343B'; g.lineWidth = 3; g.beginPath(); c.poly.forEach((q, i) => { if (i % 2) return; g.moveTo(c.x, c.y); g.lineTo(c.x + (q[0] - c.x) * 0.7 + 4, c.y + (q[1] - c.y) * 0.7); }); g.stroke(); }
  }
  function paintAll(g) {
    g.drawImage(ctx.img('crush/bg.svg'), 0, 0, W, H);
    g.save();
    g.translate(CX, CY);
    g.lineJoin = 'round';
    g.save();
    g.translate(0, 16);
    outline(g);
    g.fillStyle = 'rgba(18,52,59,.2)';
    g.fill();
    g.restore();
    outline(g);
    g.strokeStyle = '#12343B';
    g.lineWidth = 14;
    g.stroke();
    g.fillStyle = look.soft;
    g.fill();
    g.save();
    g.clip();
    // 裡面軟軟的，還有一張臉
    g.fillStyle = 'rgba(255,255,255,.45)';
    g.beginPath(); g.ellipse(-90, -110, 90, 42, -0.4, 0, TAU); g.fill();
    if (!hole) {
      g.fillStyle = '#12343B';
      for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 62, 6, 13, 0, TAU); g.fill(); }
      g.lineWidth = 7;
      g.lineCap = 'round';
      g.beginPath(); g.arc(0, 18, 24, 0.3, Math.PI - 0.3); g.stroke();
      g.fillStyle = 'rgba(232,83,63,.35)';
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 104, 34, 24, 14, 0, 0, TAU); g.fill(); }
    }
    for (let z = shells.length - 1; z >= 0; z--) for (const c of shells[z].cells) if (c.hp > 0) piece(g, c);
    g.restore();
    if (hole) { g.save(); g.beginPath(); g.arc(0, 0, hole, 0, TAU); g.fillStyle = '#12343B'; g.lineWidth = 14; g.stroke(); g.clip(); g.drawImage(ctx.img('crush/bg.svg'), -CX, -CY, W, H); g.restore(); }
    g.restore();
  }
}
