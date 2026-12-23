import { backdrop, disc, tile } from '../js/core/kit.js';
import { KEYS } from '../js/core/arcade.js';
import { plate, text } from '../js/core/hud.js';
import { clamp, ramp, TAU } from '../js/core/util.js';

const GOALS = [3, 3, 3, 3, 4, 4, 4, 5, 5, 5];
const [L, R, T, B] = [190, 770, 24, 696];
const GATE = 115; // 球門半寬
const PR = 24;
const MR = 38;
export const needs = () => ({});

export default function hockey(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const goal = GOALS[lv];
  const puck = { x: 480, y: 420, vx: 0, vy: 0 };
  const me = { x: 480, y: 600, vx: 0, vy: 0, n: 0, side: 1 };
  const pc = { x: 480, y: 110, vx: 0, vy: 0, n: 0, side: -1 };
  const quick = ramp(lv, 200, 470);
  let over = false;
  let wait = 0;
  let still = 0;
  ctx.say(`移動紅色圓盤把冰球打進上面的球門，先進 ${goal} 球就贏。不能過中線。`);
  // 要往哪裡移動：side 1 是下面的人
  function brain(q, foe, wit) {
    const s = q.side;
    const mine = (puck.y - 360) * s > -PR;
    const home = s > 0 ? B - 80 : T + 80;
    if (!mine || puck.vy * s > 500) return [clamp(480 + (puck.x - 480) * 0.55, 480 - GATE, 480 + GATE), home];
    const behind = (q.y - puck.y) * s > 26;
    if (!behind) return [puck.x + (puck.x > 480 ? -1 : 1) * 80, puck.y + s * 110]; // 先繞到球後面
    const gate = [480 + (foe.x > 480 ? -1 : 1) * GATE * 0.6 * wit, s > 0 ? T : B];
    const a = Math.atan2(gate[1] - puck.y, gate[0] - puck.x);
    const [bx, by] = [puck.x - Math.cos(a) * (PR + MR), puck.y - Math.sin(a) * (PR + MR)];
    return Math.hypot(q.x - bx, q.y - by) > 34 ? [bx, by] : [puck.x + Math.cos(a) * 60, puck.y + Math.sin(a) * 60];
  }
  function go(q, x, y, v, dt) {
    const [ox, oy] = [q.x, q.y];
    const d = Math.hypot(x - q.x, y - q.y);
    const k = Math.min(1, (v * dt) / (d || 1));
    q.x = clamp(q.x + (x - q.x) * k, L + MR, R - MR);
    q.y = clamp(q.y + (y - q.y) * k, q.side > 0 ? 360 + MR : T + MR, q.side > 0 ? B - MR : 360 - MR);
    q.vx = (q.x - ox) / dt;
    q.vy = (q.y - oy) / dt;
  }
  function strike(q) {
    const [dx, dy] = [puck.x - q.x, puck.y - q.y];
    const d = Math.hypot(dx, dy) || 1;
    if (d >= PR + MR) return;
    const [nx, ny] = [dx / d, dy / d];
    puck.x = q.x + nx * (PR + MR);
    puck.y = q.y + ny * (PR + MR);
    const v = (puck.vx - q.vx) * nx + (puck.vy - q.vy) * ny;
    if (v < 0) { puck.vx -= 1.8 * v * nx; puck.vy -= 1.8 * v * ny; ctx.audio.hit({ f: 1500, q: 5, t: 0.06, gain: Math.min(0.7, -v / 900) }); }
    still = 0;
  }
  function score(mine) {
    if (mine) { me.n++; ctx.audio.coin(me.n * 2); ctx.fx.spray(puck.x, T, 24, { color: ['#FFCF33', '#E8533F', '#fff'], speed: 320 }); } else { pc.n++; ctx.audio.hurt(); }
    ctx.setProgress(me.n / goal);
    if (me.n >= goal) { over = true; if (!pc.n) ctx.event('shutout'); ctx.finish(`${me.n} 比 ${pc.n}，贏了。`); return; }
    if (pc.n >= goal) { over = true; ctx.fail(`${me.n} 比 ${pc.n}，再打一場。`); return; }
    Object.assign(puck, { x: 480, y: mine ? 270 : 450, vx: 0, vy: 0 });
    wait = 0.7;
  }
  return {
    timed: true,
    css: 'none',
    keys: KEYS,
    bot() { return over ? null : { move: brain(me, pc, 1) }; },
    update(dt, p) {
      if (over) return;
      const k = (c) => (ctx.keys.has(c) ? 1 : 0);
      const [kx, ky] = [k('ArrowRight') - k('ArrowLeft'), k('ArrowDown') - k('ArrowUp')];
      if (kx || ky) go(me, me.x + kx * 99, me.y + ky * 99, 620, dt); else if (p.touch ? p.down : p.inside) go(me, p.x, p.y - (p.touch ? 40 : 0), 1500, dt); else go(me, me.x, me.y, 1, dt);
      go(pc, ...brain(pc, me, ramp(lv, 0, 1)), quick, dt);
      if (wait > 0) { wait -= dt; return; }
      const n = 4;
      for (let i = 0; i < n; i++) {
        puck.x += (puck.vx * dt) / n;
        puck.y += (puck.vy * dt) / n;
        if (puck.x < L + PR || puck.x > R - PR) { puck.x = clamp(puck.x, L + PR, R - PR); puck.vx *= -0.92; ctx.audio.click(); }
        const open = Math.abs(puck.x - 480) < GATE - 6;
        if (!open && (puck.y < T + PR || puck.y > B - PR)) { puck.y = clamp(puck.y, T + PR, B - PR); puck.vy *= -0.92; ctx.audio.click(); }
        strike(me);
        strike(pc);
        if (puck.y < T - 8) { score(true); return; }
        if (puck.y > B + 8) { score(false); return; }
      }
      const f = Math.exp(-dt * 0.35);
      const v = Math.hypot(puck.vx, puck.vy);
      const cap = v > 1150 ? 1150 / v : 1;
      puck.vx *= f * cap;
      puck.vy *= f * cap;
      // 卡在角落或中線太久就吹一下
      still = v < 40 ? still + dt : 0;
      if (still > 1.6) { still = 0; const a = Math.atan2(360 - puck.y, 480 - puck.x) + r.range(-0.4, 0.4); puck.vx = Math.cos(a) * 200; puck.vy = Math.sin(a) * 200 + r.pick([-60, 60]); }
    },
    draw(g) {
      backdrop(g, '#3E4F86', 'rgba(255,255,255,.08)');
      tile(g, L - 14, T - 14, R - L + 28, B - T + 28, '#E8F6FA', { r: 34, line: 8, shine: false });
      g.lineWidth = 6;
      g.strokeStyle = '#F2789F';
      g.beginPath();
      g.moveTo(L, 360); g.lineTo(R, 360);
      g.moveTo(560, 360); g.arc(480, 360, 80, 0, TAU);
      g.moveTo(480 + GATE, T); g.arc(480, T, GATE, 0, Math.PI);
      g.moveTo(480 + GATE, B); g.arc(480, B, GATE, 0, Math.PI, true);
      g.stroke();
      g.fillStyle = '#12343B';
      g.fillRect(480 - GATE, T - 18, GATE * 2, 14);
      g.fillRect(480 - GATE, B + 4, GATE * 2, 14);
      disc(g, puck.x, puck.y, PR, '#22343B', { shine: false });
      disc(g, puck.x, puck.y, PR * 0.62, '#4A5F6B', { line: 0, shine: false });
      for (const [q, c, d] of [[me, '#E8533F', '#F27B6B'], [pc, '#2E8FD0', '#6BB9EA']]) { disc(g, q.x, q.y, MR, c, { shine: false }); disc(g, q.x, q.y, MR * 0.5, d); }
      plate(g, 24, 330, 142, 56, `先進 ${goal} 球`, { size: 23 });
      text(g, String(pc.n), 95, 200, { size: 90, fill: '#6BB9EA' });
      text(g, String(me.n), 95, 520, { size: 90, fill: '#F27B6B' });
    },
  };
}
