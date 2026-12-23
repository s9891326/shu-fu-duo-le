import { backdrop, disc, tile } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { clamp, ramp } from '../js/core/util.js';

const GOALS = [3, 3, 4, 5, 5, 5, 6, 6, 7, 7];
const [L, R, T, B] = [190, 770, 30, 690];
export const needs = () => ({});

export default function pong(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const goal = GOALS[lv];
  const me = { x: 480, y: B - 34, w: ramp(lv, 140, 112), v: 0, n: 0 };
  const pc = { x: 480, y: T + 34, w: ramp(lv, 104, 124), n: 0, off: 0 };
  const base = ramp(lv, 360, 500);
  const ball = { x: 480, y: 360, vx: 0, vy: 0 };
  let wait = 1;
  let serve = 1;
  let over = false;
  let hits = 0;
  let trail = [];
  ctx.say(`左右移動球拍把球打回去，先拿 ${goal} 分就贏。用球拍邊邊打，角度會更斜。`);
  function put(dir) { Object.assign(ball, { x: 480, y: 360, vx: 0, vy: 0 }); serve = dir; wait = 0.9; hits = 0; trail = []; }
  function point(mine) {
    if (mine) { me.n++; ctx.audio.coin(me.n); ctx.fx.sparkle(ball.x, T + 20, 6, 60); } else { pc.n++; ctx.audio.hurt(); }
    ctx.setProgress(me.n / goal);
    if (me.n >= goal) { over = true; if (!pc.n) ctx.event('shutout'); ctx.finish(`${me.n} 比 ${pc.n}，贏了。`); } else if (pc.n >= goal) { over = true; ctx.fail(`${me.n} 比 ${pc.n}，再打一場。`); } else put(mine ? -1 : 1);
  }
  function bounce(q, dir) {
    const k = clamp((ball.x - q.x) / (q.w / 2), -1, 1);
    hits++;
    const v = base * Math.min(2, 1 + hits * 0.045);
    const a = k * 1.02;
    ball.vx = Math.sin(a) * v + (q.v || 0) * 0.08;
    ball.vy = Math.cos(a) * v * dir;
    pc.off = r.range(-1, 1) * ramp(lv, 62, 40);
    ctx.audio.hit({ f: dir < 0 ? 1100 : 850, q: 4, t: 0.06, gain: 0.5 });
    ctx.fx.spray(ball.x, ball.y, 5, { color: '#fff', speed: 140 });
  }
  const land = (y) => { const t = (y - ball.y) / ball.vy; const w = R - L - 28; let x = (((ball.x + ball.vx * t - L - 14) % (2 * w)) + 2 * w) % (2 * w); if (x > w) x = 2 * w - x; return L + 14 + x; };
  return {
    timed: true,
    css: 'ew-resize',
    keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'],
    bot() { if (over) return null; const x = ball.vy > 0 ? land(me.y) : 480; return { move: [x + (pc.x > x ? 1 : -1) * me.w * 0.38, 600] }; },
    update(dt, p) {
      if (over) return;
      const k = (c) => (ctx.keys.has(c) ? 1 : 0);
      const dir = Math.max(k('ArrowRight'), k('KeyD')) - Math.max(k('ArrowLeft'), k('KeyA'));
      const from = me.x;
      if (dir) me.x += dir * 620 * dt; else if (p.touch ? p.down : p.inside) me.x += clamp(p.x - me.x, -1300 * dt, 1300 * dt);
      me.x = clamp(me.x, L + me.w / 2, R - me.w / 2);
      me.v = (me.x - from) / dt;
      const to = ball.vy < 0 ? ball.x + pc.off : 480;
      const m = ramp(lv, 190, 385) * dt;
      pc.x = clamp(pc.x + clamp(to - pc.x, -m, m), L + pc.w / 2, R - pc.w / 2);
      if (wait > 0) { wait -= dt; if (wait <= 0) { const a = r.range(-0.6, 0.6); ball.vx = Math.sin(a) * base * 0.8; ball.vy = Math.cos(a) * base * 0.8 * serve; ctx.audio.pop(); } return; }
      trail.push([ball.x, ball.y]);
      if (trail.length > 8) trail.shift();
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      if (ball.x < L + 14 || ball.x > R - 14) { ball.x = clamp(ball.x, L + 14, R - 14); ball.vx = -ball.vx; ctx.audio.click(); }
      if (ball.vy > 0 && ball.y > me.y - 24 && ball.y < me.y + 14 && Math.abs(ball.x - me.x) < me.w / 2 + 12) { ball.y = me.y - 24; bounce(me, -1); }
      if (ball.vy < 0 && ball.y < pc.y + 24 && ball.y > pc.y - 14 && Math.abs(ball.x - pc.x) < pc.w / 2 + 12) { ball.y = pc.y + 24; bounce(pc, 1); }
      if (ball.y < T - 10) point(true); else if (ball.y > B + 10) point(false);
    },
    draw(g) {
      backdrop(g, '#D9774A', 'rgba(255,255,255,.08)');
      tile(g, L - 8, T - 14, R - L + 16, B - T + 28, '#2F7FA8', { r: 12, line: 6, shine: false });
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.fillRect(478, T - 10, 4, B - T + 20);
      for (let x = L; x < R; x += 22) g.fillRect(x, 356, 12, 8);
      text(g, String(pc.n), 300, 270, { size: 90, fill: 'rgba(255,255,255,.45)', line: null });
      text(g, String(me.n), 300, 460, { size: 90, fill: 'rgba(255,255,255,.45)', line: null });
      trail.forEach(([x, y], i) => { g.globalAlpha = i / 14; disc(g, x, y, 5 + i, '#fff', { line: 0, shine: false }); });
      g.globalAlpha = 1;
      tile(g, me.x - me.w / 2, me.y - 11, me.w, 22, '#E8533F', { r: 11 });
      tile(g, pc.x - pc.w / 2, pc.y - 11, pc.w, 22, '#3A4A58', { r: 11 });
      disc(g, ball.x, ball.y, 14, '#FFF3D1');
      plate(g, 20, 330, 140, 56, `先拿 ${goal} 分`, { size: 24 });
      plate(g, 800, 540, 130, 50, '你', { fill: '#E8533F', color: '#fff' });
      plate(g, 800, 130, 130, 50, '電腦', { fill: '#3A4A58', color: '#fff' });
    },
  };
}
