import { Scene } from '../js/core/scene.js';
import { ramp, TAU, W, H } from '../js/core/util.js';

// tough：厚皮泡泡的比例（要按 hits 下）；colors > 1 時要照順序按顏色，按錯只會彈回來
const LEVELS = [
  { r: 46, back: '#5CC3E8', look: 'clear' },
  { r: 38, back: '#FFCF33', look: 'heart' },
  { r: 33, back: '#12343B', look: 'rainbow' },
  { r: 35, back: '#4E9FA8', look: 'clear', tough: 0.3, hits: 2 },
  { r: 35, back: '#FFCF33', colors: 2 },
  { r: 32, back: '#5CC3E8', colors: 3 },
  { r: 31, back: '#12343B', colors: 3, tough: 0.3, hits: 2 },
  { r: 29, back: '#F2789F', colors: 4, tough: 0.15, hits: 2 },
  { r: 25, back: '#4E9FA8', colors: 4, tough: 0.3, hits: 2 },
  { r: 22, back: '#12343B', colors: 5, tough: 0.35, hits: 2 },
];
const PHASES = [['粉紅色', '#F2789F'], ['黃色', '#FFCF33'], ['藍色', '#5CC3E8'], ['綠色', '#6CBB6A'], ['紫色', '#A88BE0']];

export const needs = () => ({});

const inHeart = (x, y) => {
  const a = (x - W / 2) / 215;
  const b = -(y - H / 2 + 20) / 215;
  return (a * a + b * b - 1) ** 3 - a * a * b ** 3 <= 0.02;
};

export default function bubble(ctx) {
  const { r: R, back, look, tough = 0, hits = 1, colors = 1 } = LEVELS[ctx.level];
  const list = [];
  const step = R * 2 + ramp(ctx.level, 7, 4);
  const rowH = step * 0.87;
  const rows = Math.floor((H - 48 - R * 2) / rowH) + 1;
  const wide = Math.floor((W - 72 - R * 2) / step) + 1;
  const top = (H - (rows - 1) * rowH) / 2;
  for (let y = 0; y < rows; y++) {
    const n = y % 2 ? wide - 1 : wide;
    const left = (W - (n - 1) * step) / 2;
    for (let x = 0; x < n; x++) {
      const px = left + x * step;
      const py = top + y * rowH;
      const phase = colors > 1 ? ctx.rand.int(0, colors - 1) : 0;
      let color = '#DDF3FB';
      if (look === 'heart') color = inHeart(px, py) ? '#F2789F' : '#FFF3D1';
      if (look === 'rainbow') color = `hsl(${(y / rows) * 300} 78% 70%)`;
      if (colors > 1) color = PHASES[phase][1];
      const hp = ctx.rand() < tough ? hits : 1;
      list.push({ x: px, y: py, color, phase, hp, full: hp, popped: false, inside: false, t: 0, bump: 0, rot: ctx.rand() * TAU });
    }
  }
  const total = list.reduce((s, b) => s + b.hp, 0);
  let phase = 0;
  let left = total;
  let hint = 0;
  let streak = 0; // 這次按住不放按破幾顆
  const scene = new Scene(ctx, paint);
  announce();

  function announce() {
    const thick = tough ? `有圈圈的比較厚，要按 ${hits} 下。` : '';
    if (colors > 1) ctx.say(`現在按${PHASES[phase][0]}的。${thick}`);
    else ctx.say(`一顆一顆按，或按住滑過去。${thick}`);
  }

  function press(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const y = y0 + ((y1 - y0) * i) / n;
      for (const b of list) {
        if (b.popped) continue;
        const over = Math.hypot(b.x - x, b.y - y) < R;
        // 每次滑進來只算按一下
        if (over && !b.inside) hit(b);
        b.inside = over;
      }
    }
  }
  function hit(b) {
    b.bump = 1;
    if (b.phase !== phase) {
      ctx.audio.tone({ f: 190, to: 150, t: 0.07, gain: 0.12 });
      ctx.event('oops');
      return;
    }
    b.hp--;
    left--;
    ctx.setProgress(1 - left / total);
    if (b.hp > 0) {
      ctx.audio.tone({ f: 260 + (b.full - b.hp) * 90, to: 180, t: 0.09, gain: 0.3 });
      return;
    }
    b.popped = true;
    if (++streak === 20) ctx.event('slide');
    b.t = 1;
    ctx.audio.pop();
    ctx.fx.add({ x: b.x, y: b.y, r: R, life: 0.28, kind: 'ring', color: '#fff' });
    navigator.vibrate?.(8);
    if (!left) { ctx.finish(); return; }
    if (!list.some((q) => !q.popped && q.phase === phase)) {
      while (!list.some((q) => !q.popped && q.phase === phase)) phase++;
      ctx.audio.step();
      scene.markAll(); // 每種顏色的明暗都換了
      announce();
    }
  }

  return {
    hint() { hint = 1.8; },
    update(dt, p) {
      hint = Math.max(0, hint - dt);
      if (left) for (const s of p.segs) press(...s);
      if (!p.down) streak = 0;
      if (!p.down) for (const b of list) b.inside = false;
      for (const b of list) {
        if (!b.t && !b.bump) continue;
        scene.mark(b.x - R - 6, b.y - R - 6, b.x + R + 8, b.y + R + 10);
        b.t = Math.max(0, b.t - dt * 6);
        b.bump = Math.max(0, b.bump - dt * 6);
      }
    },
    draw(g) {
      scene.draw(g);
      if (hint <= 0) return;
      g.save();
      g.globalAlpha = Math.abs(Math.sin(hint * 5));
      g.strokeStyle = '#E8533F';
      g.lineWidth = 6;
      for (const b of list) {
        if (b.popped || b.phase !== phase) continue;
        g.beginPath();
        g.arc(b.x, b.y, R, 0, TAU);
        g.stroke();
      }
      g.restore();
    },
  };

  function paint(g, [x0, y0, x1, y1]) {
    g.fillStyle = back;
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.3)';
    g.fillRect(20, 14, W - 40, H - 28);
    const pad = R + 10;
    for (const b of list) {
      if (b.x + pad < x0 || b.x - pad > x1 || b.y + pad < y0 || b.y - pad > y1) continue;
      g.save();
      g.translate(b.x, b.y);
      g.lineWidth = Math.max(2, R * 0.09);
      if (b.popped) flat(g, b);
      else full(g, b);
      g.restore();
    }
  }

  function flat(g, b) {
    g.globalAlpha = 0.5;
    g.fillStyle = b.color;
    g.beginPath();
    g.arc(0, 0, R - 1 + b.t * 4, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(18,52,59,.45)';
    g.stroke();
    g.rotate(b.rot);
    g.beginPath();
    g.moveTo(-R * 0.55, -R * 0.1);
    g.quadraticCurveTo(0, R * 0.35, R * 0.5, -R * 0.25);
    g.moveTo(-R * 0.15, R * 0.12);
    g.lineTo(-R * 0.3, R * 0.55);
    g.moveTo(R * 0.15, R * 0.08);
    g.lineTo(R * 0.32, R * 0.5);
    g.stroke();
  }

  function full(g, b) {
    const s = 1 - Math.sin(b.bump * Math.PI) * 0.12;
    g.scale(s, s);
    // 還沒輪到的顏色先暗一點，看得出現在該按哪些
    const wait = b.phase !== phase;
    g.fillStyle = 'rgba(18,52,59,.22)';
    g.beginPath();
    g.arc(3, 5, R, 0, TAU);
    g.fill();
    g.fillStyle = b.color;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.fill();
    if (wait) {
      g.fillStyle = 'rgba(18,52,59,.3)';
      g.fill();
    }
    g.strokeStyle = '#12343B';
    g.stroke();
    g.fillStyle = 'rgba(18,52,59,.13)';
    g.beginPath();
    g.arc(0, 0, R - 3, 0.1, Math.PI * 0.85);
    g.arc(-R * 0.15, -R * 0.18, R - 5, Math.PI * 0.8, 0.15, true);
    g.fill();
    if (!wait) {
      g.fillStyle = 'rgba(255,255,255,.95)';
      g.beginPath();
      g.ellipse(-R * 0.36, -R * 0.4, R * 0.28, R * 0.16, -0.7, 0, TAU);
      g.fill();
    }
    g.strokeStyle = 'rgba(18,52,59,.75)';
    g.lineWidth = Math.max(2, R * 0.08);
    for (let i = 1; i < b.hp; i++) {
      g.beginPath();
      g.arc(0, 0, R * (0.78 - i * 0.24), 0, TAU);
      g.stroke();
    }
  }
}
