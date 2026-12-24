import { backdrop, INK } from '../js/core/kit.js';
import { plate } from '../js/core/hud.js';
import { clamp, ramp, TAU } from '../js/core/util.js';

const polar = (f, n = 240) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU - Math.PI / 2; const d = f(a + Math.PI / 2, i / n); return [Math.cos(a) * d, Math.sin(a) * d]; });
const poly = (pts) => pts.map(([x, y]) => [x / 100, y / 100]);
const star = (n, k) => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * TAU - Math.PI / 2; const d = i % 2 ? k : 1; return [Math.cos(a) * d, Math.sin(a) * d]; });
const mirror = (half) => [...half, ...[...half].reverse().filter(([x]) => x > 0.5).map(([x, y]) => [-x, y])];
// 每一關：[外框…, 裡面的洞…]，最後是紙的顏色
const SHAPES = [
  { c: '#FFCF33', p: [star(5, 0.48)] },
  { c: '#E8533F', p: [Array.from({ length: 120 }, (_, i) => { const t = (i / 120) * TAU; return [(16 * Math.sin(t) ** 3) / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]; })] },
  { c: '#F2789F', p: [polar((a) => 0.72 + 0.26 * Math.cos(a * 6)), polar(() => 0.22, 60)] },
  { c: '#6CBF4B', p: [poly(mirror([[0, -100], [34, -56], [18, -56], [54, -12], [32, -12], [74, 44], [16, 44], [16, 88], [0, 88]]))] },
  { c: '#FF9F4A', p: [poly(mirror([[0, -48], [30, -52], [58, -96], [80, -44], [90, 10], [72, 56], [36, 84], [0, 92]])), poly([[-52, -8], [-34, -22], [-16, -8], [-34, 8]]), poly([[52, -8], [34, -22], [16, -8], [34, 8]])] },
  { c: '#5CC3E8', p: [poly([[-98, 0], [-60, -40], [-10, -58], [20, -84], [36, -48], [62, -20], [98, -52], [90, 0], [98, 52], [62, 20], [36, 44], [6, 78], [-10, 52], [-60, 38]]), polar(() => 0.09, 40).map(([x, y]) => [x - 0.62, y - 0.08])] },
  { c: '#B497D6', p: [poly(mirror([[0, -50], [10, -84], [16, -50], [50, -92], [92, -74], [90, -20], [56, 2], [78, 28], [66, 74], [30, 70], [10, 28], [0, 62]])), polar(() => 0.13, 40).map(([x, y]) => [x - 0.62, y - 0.48]), polar(() => 0.13, 40).map(([x, y]) => [x + 0.62, y - 0.48])] },
  { c: '#2F8F83', p: [polar((a) => 0.74 + 0.2 * Math.cos(a * 8) + 0.06 * Math.cos(a * 24), 360), star(8, 0.55).map(([x, y]) => [x * 0.36, y * 0.36])] },
  { c: '#E8533F', p: [poly(mirror([[0, -96], [14, -78], [46, -78], [40, -58], [70, -40], [56, -20], [92, 4], [64, 22], [80, 58], [46, 54], [40, 88], [16, 70], [0, 94]])), poly(mirror([[0, -44], [20, -20], [8, 0], [30, 24], [0, 48]])), poly([[-52, -6], [-38, -20], [-32, 6]]), poly([[52, -6], [38, -20], [32, 6]])] },
  { c: '#8FD3EE', p: [Array.from({ length: 6 }, (_, k) => [[-0.09, -0.26], [-0.09, -0.42], [-0.3, -0.56], [-0.24, -0.66], [-0.09, -0.58], [-0.09, -0.76], [-0.2, -0.86], [0, -1], [0.2, -0.86], [0.09, -0.76], [0.09, -0.58], [0.24, -0.66], [0.3, -0.56], [0.09, -0.42], [0.09, -0.26]].map(([x, y]) => { const a = (k / 6) * TAU; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; })).flat(), star(6, 0.55).map(([x, y]) => [x * 0.17, y * 0.17])] },
];
const [CX, CY, Z] = [480, 362, 300];
export const needs = () => ({});

export default function snip(ctx) {
  const lv = ctx.level;
  const { c: tint, p } = SHAPES[lv];
  // 先剪裡面的洞，最後剪外框；每條線切成等距的點
  const lines = [...p.slice(1), p[0]].map((q) => {
    const pts = q.map(([x, y]) => [CX + x * Z, CY + y * Z]);
    const out = [];
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k < d; k += 4) out.push([a[0] + ((b[0] - a[0]) * k) / d, a[1] + ((b[1] - a[1]) * k) / d]); });
    out.push(out[0]);
    return out;
  });
  const total = lines.reduce((s, l) => s + l.length, 0);
  const wide = ramp(lv, 46, 22);
  let at = 0;
  let k = 0;
  let cutting = false;
  let slips = 0;
  let bite = 0;
  let fall = 0;
  let nicks = [];
  let hint = 0;
  let clock = 0;
  let over = false;
  const near = () => (ctx.narrow ? wide * 1.35 : wide);
  ctx.say(lines.length > 1 ? '先剪裡面的洞，再剪外框。從剪刀的位置按住，沿著虛線剪。' : '從剪刀的位置按住，沿著虛線剪一圈。');
  function follow(p1) {
    const l = lines[at];
    const lim = Math.min(l.length - 1, k + 22);
    let best = k;
    let far = Math.hypot(l[k][0] - p1[0], l[k][1] - p1[1]);
    for (let i = k + 1; i <= lim; i++) { const d = Math.hypot(l[i][0] - p1[0], l[i][1] - p1[1]); if (d <= far + 0.01) { far = d; best = i; } }
    if (Math.hypot(l[k][0] - p1[0], l[k][1] - p1[1]) > near() + 80 || far > near()) { cutting = false; slips++; nicks.push([...l[k], p1[0] - l[k][0], p1[1] - l[k][1]]); ctx.audio.hit({ f: 600, t: 0.12, gain: 0.5 }); ctx.say('剪歪了一點，回到剪刀那裡接著剪。'); return; }
    if (best > k) { bite += best - k; k = best; if (bite > 14) { bite = 0; ctx.audio.hit({ f: 2600, q: 3, t: 0.05, gain: 0.45 }); } }
    ctx.setProgress((lines.slice(0, at).reduce((s, q) => s + q.length, 0) + k) / total);
    if (k < l.length - 1) return;
    ctx.audio.step(); ctx.fx.spray(...l[0], 12, { kind: 'chip', color: ['#fff', tint], speed: 240 });
    cutting = false;
    if (at < lines.length - 1) { at++; k = 0; ctx.say(at === lines.length - 1 ? '剩下最外面這一圈。' : '再剪下一個洞。'); return; }
    over = true;
    ctx.finish(slips ? `剪好了，歪了 ${slips} 次。` : '剪好了，一刀都沒歪。');
  }
  return {
    css: 'crosshair',
    down(q) { if (over) return; const [x, y] = lines[at][k]; if (Math.hypot(q.x - x, q.y - y) < (ctx.narrow ? 90 : 60)) { cutting = true; ctx.audio.click(); } else { hint = 1.2; } },
    move(q) { if (cutting && q.down && !over) follow([q.x, q.y]); },
    up() { cutting = false; },
    hint() { hint = 1.8; ctx.say('從亮圈圈這裡開始剪。'); },
    bot() { if (over) return null; const l = lines[at]; const path = l.slice(k).filter((_, i, a) => i % 4 === 0 || i === a.length - 1); return { drag: path.length > 1 ? path : [l[k], l[k]], n: 1 }; },
    update(dt) { clock += dt; hint = Math.max(0, hint - dt); if (over) fall += dt; },
    draw(g) {
      backdrop(g, '#E8DCC8', 'rgba(169,113,75,.13)');
      const trace = (l) => { g.beginPath(); for (const q of l) g.lineTo(...q); g.closePath(); };
      const shape = new Path2D();
      for (const l of lines) { l.forEach((q, i) => (i ? shape.lineTo(...q) : shape.moveTo(...q))); shape.closePath(); }
      const sheet = new Path2D(); sheet.roundRect(130, 20, 700, 680, 8); sheet.addPath(shape);
      // 多餘的紙：剪完會掉下去
      g.save(); g.translate(0, fall * fall * 900); g.rotate(fall * 0.12); g.globalAlpha = clamp(1.4 - fall * 1.4);
      g.fillStyle = 'rgba(18,52,59,.18)'; g.fillRect(136, 28, 700, 680);
      if (over) { g.fillStyle = tint; g.fill(sheet, 'evenodd'); } else { g.fillStyle = tint; g.beginPath(); g.roundRect(130, 20, 700, 680, 8); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.stroke(); }
      g.restore();
      if (over) { g.save(); g.translate(480, 360); const s = 1 + Math.sin(Math.min(1, fall * 2) * Math.PI) * 0.06; g.scale(s, s); g.translate(-480, -360); g.save(); g.translate(7, 11); g.fillStyle = 'rgba(18,52,59,.25)'; g.fill(shape, 'evenodd'); g.restore(); g.fillStyle = tint; g.fill(shape, 'evenodd'); g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(shape); g.restore(); return; }
      lines.forEach((l, i) => {
        g.lineJoin = g.lineCap = 'round';
        if (i < at) { trace(l); g.fillStyle = '#C9B99E'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); return; }
        g.setLineDash([12, 12]); trace(l); g.strokeStyle = i === at ? '#fff' : 'rgba(255,255,255,.5)'; g.lineWidth = 5; g.stroke(); g.setLineDash([]);
        if (i === at && k) { g.beginPath(); for (const q of l.slice(0, k + 1)) g.lineTo(...q); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); }
      });
      g.strokeStyle = INK; g.lineWidth = 4; for (const [x, y, a, b] of nicks) { const d = Math.hypot(a, b) || 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (a / d) * 22, y + (b / d) * 22); g.stroke(); }
      const l = lines[at];
      const [x, y] = l[k];
      const to = l[Math.min(l.length - 1, k + 6)];
      if (!cutting) { g.strokeStyle = '#fff'; g.lineWidth = 5 + (hint ? 6 : 0); g.beginPath(); g.arc(x, y, 34 + Math.sin(clock * 6) * 5, 0, TAU); g.stroke(); }
      // 剪刀
      g.save(); g.translate(x, y); g.rotate(Math.atan2(to[1] - y, to[0] - x));
      const open = cutting ? 0.12 + Math.abs(Math.sin(k * 0.22)) * 0.3 : 0.32;
      for (const s of [1, -1]) { g.save(); g.translate(-16, 0); g.rotate(open * s); g.fillStyle = '#DDE7EA'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(52, 0); g.lineTo(-6, -8 * s); g.lineTo(-10, 6 * s); g.closePath(); g.fill(); g.stroke(); g.strokeStyle = INK; g.lineWidth = 15; g.beginPath(); g.ellipse(-44, 9 * s, 19, 14, 0, 0, TAU); g.stroke(); g.strokeStyle = '#E8533F'; g.lineWidth = 8; g.stroke(); g.restore(); }
      g.fillStyle = INK; g.beginPath(); g.arc(-16, 0, 5, 0, TAU); g.fill();
      g.restore();
      if (lines.length > 1) plate(g, 10, 12, 112, 42, `${at + 1} / ${lines.length} 刀`, { size: 21 });
    },
  };
}
