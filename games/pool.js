import { backdrop, disc, tile } from '../js/core/kit.js';
import { Floats, hearts, plate, text } from '../js/core/hud.js';
import { Sling } from '../js/core/sling.js';
import { clamp, TAU } from '../js/core/util.js';

// [幾顆球, 失誤幾次就輸, 是不是排成三角形]
const LEVELS = [[4, 5], [5, 5], [5, 4], [6, 6, 1], [6, 5], [7, 5], [7, 4], [8, 5], [9, 5], [10, 6, 1]];
const [L, R, T, B] = [100, 860, 118, 618];
const BR = 16;
const HOLES = [[L, T], [480, T - 6], [R, T], [L, B], [480, B + 6], [R, B]];
const FILL = ['#fff', '#FFCF33', '#2E6FB7', '#E8533F', '#8A5BC0', '#FF9F4A', '#2F8F5B', '#A33A2C', '#22343B', '#F2789F', '#5CC3E8'];
const STEP = 1 / 240;
export const needs = () => ({});

// 一小步物理，回傳這一步掉進洞的球；真的打球和自動玩家推演用同一份
export function step(balls, sound) {
  const gone = [];
  for (const q of balls) {
    const v = Math.hypot(q.vx, q.vy);
    if (!v) continue;
    const k = Math.max(0, v - (230 + v * 0.22) * STEP) / v;
    q.vx *= k;
    q.vy *= k;
    q.x += q.vx * STEP;
    q.y += q.vy * STEP;
    if (HOLES.some(([x, y]) => Math.hypot(q.x - x, q.y - y) < 29)) { gone.push(q); continue; }
    if (q.x < L + BR || q.x > R - BR) { q.x = clamp(q.x, L + BR, R - BR); q.vx *= -0.82; sound?.('wall', v); }
    if (q.y < T + BR || q.y > B - BR) { q.y = clamp(q.y, T + BR, B - BR); q.vy *= -0.82; sound?.('wall', v); }
  }
  for (const q of gone) balls.splice(balls.indexOf(q), 1);
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
    const [a, b] = [balls[i], balls[j]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const d2 = dx * dx + dy * dy;
    if (d2 >= 4 * BR * BR || !d2) continue;
    const d = Math.sqrt(d2);
    const [nx, ny] = [dx / d, dy / d];
    const m = (2 * BR - d) / 2;
    a.x -= nx * m; a.y -= ny * m; b.x += nx * m; b.y += ny * m;
    const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (v <= 0) continue;
    a.vx -= v * 0.97 * nx; a.vy -= v * 0.97 * ny; b.vx += v * 0.97 * nx; b.vy += v * 0.97 * ny;
    sound?.('ball', v);
  }
  return gone;
}
const moving = (balls) => balls.some((q) => q.vx || q.vy);

export default function pool(ctx) {
  const r = ctx.rand;
  const [many, chances, rack] = LEVELS[ctx.level];
  const sling = new Sling({ far: 220, power: 6 });
  const cue = { n: 0, x: 270, y: 368, vx: 0, vy: 0 };
  const balls = [cue];
  if (rack) for (let k = 0, n = 1; n <= many; k++) for (let i = 0; i <= k && n <= many; i++) balls.push({ n: n++, x: 600 + k * 29, y: 368 + (i - k / 2) * 33.5, vx: 0, vy: 0 });
  else while (balls.length <= many) { const q = { n: balls.length, x: r.range(L + 90, R - 60), y: r.range(T + 60, B - 60), vx: 0, vy: 0 }; if (balls.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > 70)) balls.push(q); }
  let miss = 0;
  let left = 0;
  let run = null; // 這一桿進了幾顆、母球有沒有掉
  let row = 0;
  let over = false;
  const sunk = [];
  const floats = new Floats();
  ctx.say(`按住往後拉再放開，把 ${many} 顆球全部打進洞。沒進球算一次失誤，白球掉進去也算。`);
  const sound = (kind, v) => { if (v > 40) ctx.audio.hit({ f: kind === 'ball' ? 2200 : 500, q: 4, t: 0.05, gain: Math.min(0.55, v / 1400) }); };
  function shoot([vx, vy]) { cue.vx = vx; cue.vy = vy; run = { got: 0, foul: false }; ctx.audio.hit({ f: 1300, q: 3, t: 0.07, gain: 0.5 }); }
  function settle() {
    const { got, foul } = run;
    run = null;
    if (foul) {
      Object.assign(cue, { x: 270, y: 368, vx: 0, vy: 0 });
      for (let k = 0; k < 60 && balls.some((q) => Math.hypot(q.x - cue.x, q.y - cue.y) < 34); k++) { cue.x = r.range(L + 40, 420); cue.y = r.range(T + 40, B - 40); }
      balls.unshift(cue);
    }
    if (balls.length === 1) { over = true; ctx.finish(miss ? `失誤 ${miss} 次，全部進洞。` : '一次都沒失誤，清台！'); return; }
    if (got && !foul) { row += got; if (row >= 3) ctx.event('runout'); return; }
    row = 0;
    miss++;
    floats.add(foul ? '白球掉進去了' : '沒進', 480, 360, '#fff', 48);
    if (miss >= chances) { over = true; ctx.fail(`失誤太多次了，還剩 ${balls.length - 1} 顆。`); }
  }
  // 瞄準線：白球會先撞到哪顆、那顆會往哪跑
  function sight([vx, vy]) {
    const v = Math.hypot(vx, vy);
    const [dx, dy] = [vx / v, vy / v];
    let best = null;
    for (const q of balls) {
      if (q === cue) continue;
      const t = (q.x - cue.x) * dx + (q.y - cue.y) * dy;
      const off = Math.abs((q.x - cue.x) * dy - (q.y - cue.y) * dx);
      if (t < 0 || off >= 2 * BR) continue;
      const d = t - Math.sqrt(4 * BR * BR - off * off);
      if (!best || d < best.d) best = { d, q };
    }
    const wall = Math.min(dx > 0 ? (R - BR - cue.x) / dx : dx < 0 ? (L + BR - cue.x) / dx : 9999, dy > 0 ? (B - BR - cue.y) / dy : dy < 0 ? (T + BR - cue.y) / dy : 9999);
    const d = best && best.d < wall ? best.d : wall;
    return { x: cue.x + dx * d, y: cue.y + dy * d, q: best && best.d < wall ? best.q : null };
  }
  return {
    timed: true,
    css: 'grab',
    down(p) { if (!run && !over) sling.down(p); },
    move(p) { sling.move(p); },
    up(p) { if (!sling.from) return; const v = sling.up(p); if (v && !run && !over) shoot(v); },
    bot() {
      if (over || run) return null;
      let best = [-1, [900, 13]];
      const tries = [];
      for (const q of balls) for (const [hx, hy] of q === cue ? [] : HOLES) {
        const d = Math.hypot(hx - q.x, hy - q.y);
        const [gx, gy] = [q.x - ((hx - q.x) / d) * 2 * BR, q.y - ((hy - q.y) / d) * 2 * BR];
        const a = Math.atan2(gy - cue.y, gx - cue.x);
        if (Math.cos(a - Math.atan2(hy - q.y, hx - q.x)) < 0.25) continue;
        for (const e of [0, 0.008, -0.008]) for (const v of [520, 850, 1200]) tries.push([a + e, v]);
      }
      for (let i = 0; i < 16; i++) tries.push([r() * TAU, 1250]);
      for (const [a, v] of tries) {
        const copy = balls.map((q) => ({ ...q }));
        copy[0].vx = Math.cos(a) * v;
        copy[0].vy = Math.sin(a) * v;
        let s = 0;
        for (let k = 0; k < 1100 && moving(copy); k++) for (const q of step(copy)) s += q.n ? 10 : -25;
        if (s > best[0]) best = [s, [Math.cos(a) * v, Math.sin(a) * v]];
        if (s >= 10) break;
      }
      return sling.drag(...best[1]);
    },
    update(dt) {
      floats.update(dt);
      if (!run) return;
      left += dt;
      while (left >= STEP) {
        left -= STEP;
        for (const q of step(balls, sound)) {
          const [x, y] = [q.x, q.y];
          if (!q.n) { run.foul = true; ctx.audio.hurt(); continue; }
          run.got++;
          sunk.push(q.n);
          ctx.audio.coin(sunk.length * 2);
          ctx.fx.spray(x, y, 14, { color: [FILL[q.n], '#fff'], speed: 220 });
          floats.add('進洞！', clamp(x, 150, 810), y + (y < 300 ? 60 : -50));
          ctx.setProgress(sunk.length / many);
        }
        if (!moving(balls)) { settle(); left = 0; break; }
      }
    },
    draw(g) {
      backdrop(g, '#5B4A6B', 'rgba(255,255,255,.06)');
      tile(g, L - 46, T - 46, R - L + 92, B - T + 92, '#8A5A32', { r: 30, line: 7, shine: false });
      tile(g, L - 6, T - 6, R - L + 12, B - T + 12, '#2F9A6B', { r: 8, line: 5, shine: false });
      for (const [x, y] of HOLES) { g.fillStyle = '#12343B'; g.beginPath(); g.arc(x, y, 27, 0, TAU); g.fill(); }
      const ball = (n, x, y, s = BR) => { disc(g, x, y, s, FILL[n], { line: 3 }); if (n) { disc(g, x, y, s * 0.5, '#fff', { line: 0, shine: false }); text(g, String(n), x, y + 1, { size: s * 0.85, fill: '#12343B', line: null }); } };
      if (sling.pull && !run) {
        const hit = sight(sling.pull);
        g.strokeStyle = 'rgba(255,255,255,.8)';
        g.lineWidth = 3;
        g.setLineDash([10, 9]);
        g.beginPath();
        g.moveTo(cue.x, cue.y);
        g.lineTo(hit.x, hit.y);
        if (hit.q) { const a = Math.atan2(hit.q.y - hit.y, hit.q.x - hit.x); g.moveTo(hit.q.x, hit.q.y); g.lineTo(hit.q.x + Math.cos(a) * 90, hit.q.y + Math.sin(a) * 90); }
        g.stroke();
        g.setLineDash([]);
        g.beginPath();
        g.arc(hit.x, hit.y, BR, 0, TAU);
        g.stroke();
      }
      for (const q of balls) ball(q.n, q.x, q.y);
      if (sling.pull && !run) { // 球桿
        const a = Math.atan2(sling.pull[1], sling.pull[0]);
        g.save();
        g.translate(cue.x, cue.y);
        g.rotate(a);
        const d = -BR - 8 - sling.k * 80;
        tile(g, d - 260, -6, 260, 12, '#E2B26B', { r: 5, line: 3, shine: false });
        tile(g, d - 10, -5, 10, 10, '#5CC3E8', { r: 2, line: 2, shine: false });
        g.restore();
        plate(g, 400, 674, 160, 38, `力道 ${Math.round(sling.k * 100)}`, { size: 22, fill: sling.k > 0.8 ? '#FF9F4A' : '#fff' });
      }
      hearts(g, 40, 34, chances - miss, chances, 34);
      sunk.forEach((n, i) => ball(n, 920 - i * 36, 34, 15));
      floats.draw(g);
    },
  };
}
