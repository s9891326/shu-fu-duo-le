import { pic, tile } from '../js/core/kit.js';
import { Floats, plate, shadow } from '../js/core/hud.js';
import { dots, Sling } from '../js/core/sling.js';
import { clamp, ramp, W, H } from '../js/core/util.js';

// [要進幾球, 有幾顆球]
const LEVELS = [[5, 10], [5, 10], [6, 12], [6, 11], [6, 11], [7, 12], [7, 12], [8, 13], [8, 12], [9, 13]];
const G = 1100;
const FLOOR = 640;
const BR = 27;
const RIM = 48;
export const needs = () => ({ assets: ['hoops/bg.svg', 'hoops/ball.svg'] });

export default function hoops(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const [need, balls] = LEVELS[lv];
  const sling = new Sling({ far: 240, power: 5.2 });
  const sway = lv < 4 ? 0 : ramp(lv, 30, 95);
  const flat = lv % 2;
  let clock = 0;
  let spot = null;
  let base = null;
  let ball = null;
  let used = 0;
  let got = 0;
  let clean = 0;
  let net = 0;
  let over = false;
  const floats = new Floats();
  const hoop = (t = clock) => [base[0] + (flat ? Math.sin(t * 1.3) * sway : 0), base[1] + (flat ? 0 : Math.sin(t * 1.3) * sway)];
  function place() { spot = [r.range(110, ramp(lv, 330, 440)), 590]; base = [r.range(690, 800), r.range(ramp(lv, 330, 250), 390)]; ball = null; }
  place();
  ctx.say(`按住往後拉再放開就投出去，${balls} 顆球要進 ${need} 顆。`);
  function throwIt([vx, vy]) { ball = { x: spot[0], y: spot[1], vx, vy, a: 0, t: 0, touch: false, last: spot[1] }; used++; ctx.audio.whoosh(); }
  function peg(x, y) {
    const [dx, dy] = [ball.x - x, ball.y - y];
    const d = Math.hypot(dx, dy) || 1;
    if (d > BR + 4) return;
    const [nx, ny] = [dx / d, dy / d];
    ball.x = x + nx * (BR + 4);
    ball.y = y + ny * (BR + 4);
    const v = ball.vx * nx + ball.vy * ny;
    if (v < 0) { ball.vx -= 1.6 * v * nx; ball.vy -= 1.6 * v * ny; ball.touch = true; ctx.audio.chip(); }
  }
  function end() {
    if (got >= need) { over = true; ctx.finish(`投 ${used} 球進 ${got} 球。`); } else if (balls - used < need - got) { over = true; ctx.fail(`進了 ${got} 球，還差 ${need - got} 球。`); } else place();
  }
  return {
    timed: true,
    css: 'grab',
    down(p) { if (!ball && !over) sling.down(p); },
    move(p) { sling.move(p); },
    up(p) { if (!sling.from) return; const v = sling.up(p); if (v && !ball && !over) throwIt(v); },
    bot() {
      if (over || ball) return null;
      const [, y] = hoop();
      const vy = Math.sqrt(2 * G * (spot[1] - y + 120));
      const t = vy / G + Math.sqrt(240 / G);
      const [x, y2] = hoop(clock + t + 0.07);
      const vy2 = Math.sqrt(2 * G * (spot[1] - y2 + 120));
      return sling.drag((x - 2 - spot[0]) / (vy2 / G + Math.sqrt(240 / G)), -vy2, spot[0], spot[1]);
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      net = Math.max(0, net - dt * 2);
      if (!ball) return;
      for (let i = 0; i < 4; i++) {
        const h = dt / 4;
        const [hx, hy] = hoop();
        ball.last = ball.y;
        ball.vy += G * h;
        ball.x += ball.vx * h;
        ball.y += ball.vy * h;
        peg(hx - RIM, hy);
        peg(hx + RIM, hy);
        const board = hx + RIM + 16;
        if (ball.y > hy - 125 && ball.y < hy + 16 && Math.abs(ball.x - board) < BR + 5) { const s = Math.sign(ball.x - board) || -1; ball.x = board + s * (BR + 5); if (ball.vx * s < 0) { ball.vx *= -0.62; ball.touch = true; ctx.audio.thud(); } }
        if (!ball.in && ball.vy > 0 && ball.last <= hy && ball.y > hy && Math.abs(ball.x - hx) < RIM - 8) {
          ball.in = true;
          got++;
          net = 1;
          clean = ball.touch ? 0 : clean + 1;
          ctx.audio.coin(got * 2);
          ctx.audio.whoosh();
          floats.add(ball.touch ? '進了！' : '空心！', hx, hy - 60, '#FFCF33', 46);
          ctx.fx.sparkle(hx, hy + 20, 6, 40);
          if (clean === 3) ctx.event('swish');
          ctx.setProgress(got / need);
          ball.vx *= 0.35;
        }
        if (ball.y > FLOOR - BR && ball.vy > 0) { ball.y = FLOOR - BR; ball.vy *= -0.6; ball.vx *= 0.8; ball.hops = (ball.hops || 0) + 1; ctx.audio.thud(); }
      }
      ball.a += ball.vx * dt * 0.02;
      ball.t += dt;
      if (ball.hops > 1 || ball.x < -60 || ball.x > W + 60 || ball.t > 5) { if (!ball.in) clean = 0; ball = null; if (!over) end(); }
    },
    draw(g) {
      g.drawImage(ctx.img('hoops/bg.svg'), 0, 0, W, H);
      const [hx, hy] = hoop();
      tile(g, hx + RIM + 34, hy - 40, 14, FLOOR - hy + 40, '#5B6E75', { r: 4, shine: false });
      tile(g, hx + RIM + 12, hy - 128, 14, 146, '#fff', { r: 5, shine: false });
      g.fillStyle = '#E8533F';
      g.fillRect(hx + RIM + 14, hy - 80, 8, 50);
      const front = () => { g.strokeStyle = '#12343B'; g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(hx - RIM, hy); g.lineTo(hx + RIM + 12, hy); g.stroke(); g.strokeStyle = '#FF7A3D'; g.lineWidth = 6; g.stroke(); };
      const at = ball || { x: spot[0], y: spot[1], a: 0 };
      shadow(g, at.x, FLOOR + 6, 30 * clamp(1.2 - (FLOOR - at.y) / 700, 0.3, 1));
      pic(g, ctx.img('hoops/ball.svg'), at.x, at.y, 62, { a: at.a });
      g.strokeStyle = 'rgba(255,255,255,.95)';
      g.lineWidth = 4;
      const s = Math.sin(net * 12) * net * 8;
      g.beginPath();
      for (let i = 0; i < 5; i++) { const k = -1 + i * 0.5; g.moveTo(hx + k * RIM, hy + 5); g.lineTo(hx + k * RIM * 0.55 + s, hy + 62 + net * 8); }
      for (const [k, d] of [[0.82, 24], [0.66, 44]]) { g.moveTo(hx - RIM * k + s * 0.5, hy + d); g.lineTo(hx + RIM * k + s * 0.5, hy + d); }
      g.stroke();
      front();
      if (sling.pull) { const [vx, vy] = sling.pull; dots(g, Array.from({ length: 11 }, (_, i) => { const t = 0.05 + i * ramp(lv, 0.072, 0.05); return [spot[0] + vx * t, spot[1] + vy * t + (G * t * t) / 2]; }), 7); }
      plate(g, 16, 12, 170, 46, `進 ${got} / ${need}`, { size: 25, fill: '#FFCF33' });
      plate(g, 200, 12, 160, 46, `剩 ${balls - used} 顆`, { size: 24 });
      floats.draw(g);
    },
  };
}
