import { TAU, W, H } from '../js/core/util.js';

export const needs = () => ({});

const R = 33;
const BACK = ['#5CC3E8', '#FFCF33', '#12343B'];
const inHeart = (x, y) => {
  const a = (x - W / 2) / 215;
  const b = -(y - H / 2 + 20) / 215;
  return (a * a + b * b - 1) ** 3 - a * a * b ** 3 <= 0.02;
};

export default function bubble(ctx) {
  const list = [];
  const step = R * 2 + 6;
  const rowH = step * 0.87;
  const rows = 10;
  const top = (H - (rows - 1) * rowH) / 2;
  for (let y = 0; y < rows; y++) {
    const n = y % 2 ? 11 : 12;
    const left = (W - (n - 1) * step) / 2;
    for (let x = 0; x < n; x++) {
      const px = left + x * step;
      const py = top + y * rowH;
      let color = '#DDF3FB';
      if (ctx.level === 1) color = inHeart(px, py) ? '#F2789F' : '#FFF3D1';
      if (ctx.level === 2) color = `hsl(${(y / rows) * 300} 78% 70%)`;
      list.push({ x: px, y: py, color, popped: false, t: 0, rot: ctx.rand() * TAU });
    }
  }
  let left = list.length;
  let hint = 0;
  ctx.say('一顆一顆按，或按住滑過去。');

  function press(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 12));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const y = y0 + ((y1 - y0) * i) / n;
      const b = list.find((q) => !q.popped && Math.hypot(q.x - x, q.y - y) < R);
      if (!b) continue;
      b.popped = true;
      b.t = 1;
      left--;
      ctx.audio.pop();
      ctx.fx.add({ x: b.x, y: b.y, r: R, life: 0.28, kind: 'ring', color: '#fff' });
      navigator.vibrate?.(8);
      ctx.setProgress(1 - left / list.length);
      if (!left) ctx.finish();
    }
  }

  return {
    hint() { hint = 1.8; },
    update(dt, p) {
      hint = Math.max(0, hint - dt);
      if (left) for (const s of p.segs) press(...s);
      for (const b of list) b.t = Math.max(0, b.t - dt * 6);
    },
    draw(g) {
      g.fillStyle = BACK[ctx.level];
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.3)';
      g.fillRect(24, 16, W - 48, H - 32);
      g.lineWidth = 3;
      for (const b of list) {
        g.save();
        g.translate(b.x, b.y);
        if (b.popped) {
          g.globalAlpha = 0.55;
          g.fillStyle = b.color;
          g.beginPath();
          g.arc(0, 0, R - 1 + b.t * 4, 0, TAU);
          g.fill();
          g.strokeStyle = 'rgba(18,52,59,.45)';
          g.stroke();
          g.rotate(b.rot);
          g.globalAlpha = 0.6;
          g.beginPath();
          g.moveTo(-R * 0.55, -R * 0.1);
          g.quadraticCurveTo(0, R * 0.35, R * 0.5, -R * 0.25);
          g.moveTo(-R * 0.15, R * 0.12);
          g.lineTo(-R * 0.3, R * 0.55);
          g.moveTo(R * 0.15, R * 0.08);
          g.lineTo(R * 0.32, R * 0.5);
          g.stroke();
        } else {
          g.fillStyle = 'rgba(18,52,59,.22)';
          g.beginPath();
          g.arc(3, 5, R, 0, TAU);
          g.fill();
          g.fillStyle = b.color;
          g.beginPath();
          g.arc(0, 0, R, 0, TAU);
          g.fill();
          g.strokeStyle = '#12343B';
          g.stroke();
          g.fillStyle = 'rgba(18,52,59,.13)';
          g.beginPath();
          g.arc(0, 0, R - 3, 0.1, Math.PI * 0.85);
          g.arc(-5, -6, R - 5, Math.PI * 0.8, 0.15, true);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,.95)';
          g.beginPath();
          g.ellipse(-R * 0.36, -R * 0.4, R * 0.28, R * 0.16, -0.7, 0, TAU);
          g.fill();
          if (hint > 0) {
            g.globalAlpha = Math.abs(Math.sin(hint * 5));
            g.strokeStyle = '#F2789F';
            g.lineWidth = 7;
            g.beginPath();
            g.arc(0, 0, R, 0, TAU);
            g.stroke();
          }
        }
        g.restore();
      }
    },
  };
}
