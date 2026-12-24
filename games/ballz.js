import { backdrop, disc, tile } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU } from '../js/core/util.js';

const [N, S, X0, Y0] = [7, 92, 158, 34];
const [X1, FLOOR, ROWS] = [X0 + N * S, 688, 7];
const [R, V] = [10, 900];
export const needs = () => ({});

export default function ballz(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 11, 32);
  let turn = 0;
  let count = free ? 3 : rampInt(lv, 4, 7);
  let blocks = []; // { c, r, hp, hit } 或 { c, r, plus }
  let balls = [];
  let home = 480;
  let nextHome = null;
  let waiting = 0;
  let gap = 0;
  let aim = null;
  let start = null;
  let phase = 'aim';
  let drop = 0;
  let time = 0;
  let over = false;
  let hits = 0;
  let clock = 0;
  const thick = () => (free ? Math.min(0.72, 0.42 + turn / 160) : ramp(lv, 0.4, 0.58));
  function row() {
    turn++;
    for (const b of blocks) b.r++;
    const cols = r.shuffle([...Array(N).keys()]);
    const gift = cols.pop(); // 每一排都有一顆加球
    blocks.push({ c: gift, r: 0, plus: true, in: 0 });
    let made = 0;
    for (const c of cols) if (r() < thick() || !made) { made++; blocks.push({ c, r: 0, hp: Math.max(1, Math.round((turn + (free ? (turn * turn) / 90 : lv * 0.5)) * (r() < 0.16 ? 1.9 : r.range(0.7, 1.15)))), hit: 0, in: 0 }); }
    drop = 1;
  }
  row(); row();
  ctx.say(`往想射的方向瞄準，放開就發射一整串球。方塊碰到底線就輸了。${free ? '' : `撐過 ${goal} 排。`}`);
  // 一小步一小步走，碰到牆和方塊就反彈
  function step(b, dt, list, onHit) {
    for (const axis of ['x', 'y']) {
      const v = axis === 'x' ? 'vx' : 'vy';
      b[axis] += b[v] * dt;
      if (axis === 'x' && (b.x < X0 + R || b.x > X1 - R)) { b.x = clamp(b.x, X0 + R, X1 - R); b.vx *= -1; }
      if (axis === 'y' && b.y < Y0 + R) { b.y = Y0 + R; b.vy = Math.abs(b.vy); }
      for (const q of list) {
        if (q.dead) continue;
        const [x, y] = [X0 + q.c * S, Y0 + q.r * S];
        if (q.plus) { if (Math.hypot(b.x - x - S / 2, b.y - y - S / 2) < 26) onHit(q); continue; }
        if (b.x + R <= x + 3 || b.x - R >= x + S - 3 || b.y + R <= y + 3 || b.y - R >= y + S - 3) continue;
        b[axis] -= b[v] * dt; b[v] *= -1; onHit(q);
        break;
      }
    }
  }
  const shoot = (a) => { phase = 'fly'; waiting = count; gap = 0; time = 0; nextHome = null; aim = [Math.cos(a) * V, Math.sin(a) * V]; ctx.audio.whoosh(); };
  const angle = (p) => { const a = Math.atan2(p.y - FLOOR, p.x - home); return a > 0 ? (p.x < home ? -Math.PI + 0.14 : -0.14) : clamp(a, -Math.PI + 0.14, -0.14); };
  function trace(a, len = 60) { const b = { x: home, y: FLOOR - R, vx: Math.cos(a) * V, vy: Math.sin(a) * V }; const out = []; let hit = 0; const list = blocks.map((q) => ({ ...q })); for (let k = 0; k < len * 4 && hit < 2 && b.y < FLOOR; k++) { step(b, 0.006, list, (q) => { if (!q.plus) hit++; }); if (k % 4 === 0) out.push([b.x, b.y]); } return out; }
  function rate(a) {
    let v = 0;
    const list = blocks.map((q) => ({ ...q }));
    for (let k = 0; k < Math.min(4, count); k++) { const b = { x: home, y: FLOOR - R, vx: Math.cos(a) * V, vy: Math.sin(a) * V }; const m = count / Math.min(4, count); for (let t = 0; t < 260 && b.y < FLOOR + 1; t++) step(b, 0.011, list, (q) => { if (q.plus) { if (!q.dead) v += 5; q.dead = true; } else { q.hp -= m; v += m * (1 + q.r * q.r * 0.16); if (q.hp <= 0) { q.dead = true; v += 2 + q.r * 2; } } }); }
    return v;
  }
  return {
    css: 'crosshair',
    down(p) { if (over || phase !== 'aim') return; start = angle(p); },
    move(p) { if (start !== null && p.down) start = angle(p); },
    up() { if (start === null || over || phase !== 'aim') { start = null; return; } const a = start; start = null; shoot(a); },
    hint() { if (phase !== 'aim' || over) return; let best = [0, -1.5]; for (let a = -3; a < -0.13; a += 0.06) { const v = rate(a); if (v > best[0]) best = [v, a]; } start = best[1]; ctx.say('往虛線的方向射。'); setTimeout(() => { start = null; }, 1600); },
    bot() { if (over || phase !== 'aim' || drop) return null; let best = [-1, -1.5]; for (let a = -3; a < -0.13; a += 0.055) { const v = rate(a); if (v > best[0]) best = [v, a]; } const [, a] = best; return { drag: [[home, 600], [home + Math.cos(a) * 200, FLOOR + Math.sin(a) * 200]], n: 2 }; },
    update(dt) {
      clock += dt;
      drop = Math.max(0, drop - dt * 5);
      for (const b of blocks) { b.in = Math.min(1, (b.in || 0) + dt * 5); if (b.hit) b.hit = Math.max(0, b.hit - dt * 7); }
      if (phase !== 'fly') return;
      time += dt;
      const fast = time > 9 ? 3 : time > 4 ? 2 : 1; // 飛太久自動加速
      gap -= dt * fast;
      while (waiting && gap <= 0) { waiting--; gap += 0.06; balls.push({ x: home, y: FLOOR - R, vx: aim[0], vy: aim[1] }); }
      for (let k = 0; k < 3 * fast; k++) for (const b of balls) {
        if (b.done) continue;
        step(b, dt / 3, blocks, (q) => {
          if (q.plus) { q.dead = true; count++; ctx.audio.coin(3); ctx.fx.sparkle(b.x, b.y, 4, 20); return; }
          q.hp--; q.hit = 1; hits++;
          if (hits % 2) ctx.audio.tone({ f: 420 + (hits % 20) * 24, t: 0.04, type: 'triangle', gain: 0.12 });
          if (q.hp <= 0) { q.dead = true; ctx.audio.pop(); ctx.fx.spray(X0 + (q.c + 0.5) * S, Y0 + (q.r + 0.5) * S, 8, { kind: 'chip', color: ['#fff', '#FFCF33', '#FF9F4A'], speed: 260, r: 7 }); }
        });
        // 一直左右平飛的球，推它一把
        if (Math.abs(b.vy) < 40) b.vy = b.vy < 0 ? -60 : 60;
        if (b.y > FLOOR - R && b.vy > 0) { b.done = true; nextHome ??= clamp(b.x, X0 + 20, X1 - 20); }
      }
      blocks = blocks.filter((q) => !q.dead);
      balls = balls.filter((b) => !b.done);
      if (waiting || balls.length) return;
      home = nextHome ?? home;
      if (free) ctx.score(turn - 1);
      ctx.setProgress((turn - 1) / goal);
      if (turn > goal) { over = true; phase = 'end'; ctx.finish(`撐過 ${goal} 排，手上有 ${count} 顆球。`); return; }
      row();
      blocks = blocks.filter((q) => !(q.plus && q.r >= ROWS));
      if (blocks.some((q) => q.r >= ROWS)) { over = true; phase = 'end'; ctx.fail(free ? '方塊碰到底線了。' : `方塊碰到底線了，還差 ${goal - turn + 2} 排。`); return; }
      phase = 'aim';
    },
    draw(g) {
      backdrop(g, '#26345C', 'rgba(255,255,255,.05)');
      g.fillStyle = '#1B2546'; g.fillRect(X0 - 6, 0, N * S + 12, 720);
      g.strokeStyle = '#E8533F'; g.lineWidth = 4; g.setLineDash([12, 9]); g.beginPath(); g.moveTo(X0, Y0 + ROWS * S); g.lineTo(X1, Y0 + ROWS * S); g.stroke(); g.setLineDash([]);
      for (const b of blocks) {
        const [x, y] = [X0 + b.c * S, Y0 + (b.r - drop) * S];
        if (b.plus) { g.strokeStyle = '#8FE06B'; g.lineWidth = 5; g.beginPath(); g.arc(x + S / 2, y + S / 2, 20 + Math.sin(clock * 5) * 2, 0, TAU); g.stroke(); text(g, '+', x + S / 2, y + S / 2, { size: 32, fill: '#8FE06B' }); continue; }
        const k = clamp(b.hp / Math.max(8, turn * 1.4));
        const z = 3 + b.hit * 4;
        tile(g, x + z, y + z, S - z * 2, S - z * 2, b.hit > 0.5 ? '#fff' : `hsl(${48 - k * 62 + (k > 0.77 ? 360 : 0)} 85% ${64 - k * 12}%)`, { r: 12, line: 4 });
        text(g, `${b.hp}`, x + S / 2, y + S / 2 + 3, { size: b.hp > 99 ? 28 : 36 });
      }
      if (start !== null) { g.fillStyle = 'rgba(255,255,255,.75)'; trace(start).forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, Math.max(2, 6 - i * 0.08), 0, TAU); g.fill(); }); }
      for (const b of balls) disc(g, b.x, b.y, R, '#fff', { line: 0, shine: false });
      if (phase === 'aim' || waiting) { disc(g, home, FLOOR - R, R + 2, '#FFCF33', { line: 3 }); text(g, `×${phase === 'aim' ? count : waiting}`, home + (home > 780 ? -40 : 40), FLOOR - 12, { size: 26 }); }
      if (nextHome !== null && phase === 'fly') disc(g, nextHome, FLOOR - R, R, 'rgba(255,207,51,.6)', { line: 0, shine: false });
      plate(g, 10, 14, 132, 46, free ? `${turn - 1} 排` : `${turn - 1} / ${goal}`, { size: 24 });
      plate(g, 818, 14, 132, 46, `${count} 顆`, { size: 24, fill: '#FFCF33' });
    },
  };
}
