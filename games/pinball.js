import { backdrop, disc, INK } from '../js/core/kit.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { clamp, ramp, W } from '../js/core/util.js';

const [L, R, TOP] = [230, 730, 24];
const [BR, LEN, FR] = [12, 104, 11]; // 球、擋板長、擋板粗
const FLIP = [{ x: 350, y: 612, d: 1 }, { x: 610, y: 612, d: -1 }];
const [REST, UP] = [0.46, -0.5];
export const needs = () => ({});

export default function pinball(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : Math.round(ramp(lv, 3000, 10000) / 500) * 500;
  const floats = new Floats();
  // 三種檯面輪流
  const [bumps, pegs] = [
    [[[480, 210, 38], [380, 300, 34], [580, 300, 34]], [[300, 420], [660, 420]]],
    [[[370, 220, 36], [590, 220, 36], [480, 340, 40]], [[300, 330], [660, 330], [480, 150]]],
    [[[480, 180, 34], [340, 270, 32], [620, 270, 32], [480, 370, 34]], [[400, 440], [560, 440]]],
  ][free ? 0 : lv % 3];
  const bump = bumps.map(([x, y, z]) => ({ x, y, r: z, k: 0 }));
  const drops = [0, 1, 2].flatMap((k) => [{ x: L + 5, y: 220 + k * 52, d: 1 }, { x: R - 5, y: 220 + k * 52, d: -1 }]).map((q) => ({ ...q, down: false }));
  const lines = [
    [L, 500, FLIP[0].x - 4, 600], [R, 500, FLIP[1].x + 4, 600], // 兩邊的斜坡
    [L, 110, L + 90, TOP], [R, 110, R - 90, TOP], // 上面的圓角
  ];
  const wing = [REST, REST]; // 擋板角度
  const spin = [0, 0];
  let hold = null;
  let ball = null;
  let balls = 3;
  let score = 0;
  let mult = 1;
  let wait = 0.6;
  let over = false;
  let still = 0;
  let save = 0;
  let clock = 0;
  let edge = [0, 0];
  const G = () => ramp(free ? Math.min(9, score / 6000) : lv, 820, 1150);
  ctx.say(`按左右兩邊拍動擋板，把鋼珠打上去撞分數。${free ? '' : `三顆球內拿到 ${goal} 分。`}`);
  function add(v, x, y, c = '#FFCF33') { score += v * mult; floats.add(`+${v * mult}`, x, y - 20, c, 26); if (free) ctx.score(score); ctx.setProgress(score / goal); }
  const on = (i) => ctx.keys.has(i ? 'ArrowRight' : 'ArrowLeft') || hold === i;
  function bounce(nx, ny, e, sx = 0, sy = 0) { const v = (ball.vx - sx) * nx + (ball.vy - sy) * ny; if (v >= 0) return 0; ball.vx -= (1 + e) * v * nx; ball.vy -= (1 + e) * v * ny; return -v; }
  function seg(x0, y0, x1, y1, z, e, w = 0, px = 0, py = 0) {
    const [dx, dy] = [x1 - x0, y1 - y0];
    const t = clamp(((ball.x - x0) * dx + (ball.y - y0) * dy) / (dx * dx + dy * dy));
    const [cx, cy] = [x0 + dx * t, y0 + dy * t];
    const d = Math.hypot(ball.x - cx, ball.y - cy);
    if (d > BR + z) return 0;
    const [nx, ny] = d ? [(ball.x - cx) / d, (ball.y - cy) / d] : [0, -1];
    ball.x = cx + nx * (BR + z); ball.y = cy + ny * (BR + z);
    return bounce(nx, ny, e, -w * (cy - py), w * (cx - px)) || 0.01;
  }
  const tipOf = (i) => { const f = FLIP[i]; return [f.x + Math.cos(wing[i]) * LEN * f.d, f.y + Math.sin(wing[i]) * LEN]; };
  function step(dt) {
    for (const i of [0, 1]) { const to = on(i) ? UP : REST; const v = clamp((to - wing[i]) / dt, -19, 12); spin[i] = v; wing[i] += v * dt; }
    if (!ball) return;
    ball.vy += G() * dt;
    const v = Math.hypot(ball.vx, ball.vy);
    if (v > 1350) { ball.vx *= 1350 / v; ball.vy *= 1350 / v; }
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (ball.y < 602) { if (ball.x < L + BR) { ball.x = L + BR; bounce(1, 0, 0.55); } if (ball.x > R - BR) { ball.x = R - BR; bounce(-1, 0, 0.55); } }
    if (ball.y < TOP + BR) { ball.y = TOP + BR; bounce(0, 1, 0.55); }
    for (const l of lines) seg(...l, 4, 0.3);
    for (const [x, y] of pegs) seg(x, y, x + 0.1, y, 9, 0.7);
    for (const b of bump) {
      const d = Math.hypot(ball.x - b.x, ball.y - b.y);
      if (d > b.r + BR) continue;
      const [nx, ny] = [(ball.x - b.x) / d, (ball.y - b.y) / d];
      ball.x = b.x + nx * (b.r + BR); ball.y = b.y + ny * (b.r + BR);
      bounce(nx, ny, 0.6);
      const out = ball.vx * nx + ball.vy * ny;
      if (out < 460) { ball.vx += nx * (460 - out); ball.vy += ny * (460 - out); }
      b.k = 1; add(100, b.x, b.y); ctx.audio.tone({ f: 520 + r.int(0, 4) * 90, t: 0.09, type: 'square', gain: 0.12 }); ctx.audio.pop();
    }
    for (const q of drops) if (!q.down && Math.abs(ball.x - q.x) < BR + 12 && Math.abs(ball.y - q.y) < 30) {
      q.down = true; ball.vx = Math.abs(ball.vx) * 0.7 * q.d + q.d * 90; add(250, q.x + q.d * 40, q.y); ctx.audio.coin(4);
      if (drops.every((o) => o.down)) { mult = Math.min(5, mult + 1); add(1000, 480, 260); floats.add(`全倒！分數 ×${mult}`, 480, 320, '#8FE06B', 40); ctx.audio.step(); for (const o of drops) o.down = false; }
    }
    for (const i of [0, 1]) { const f = FLIP[i]; const hit = seg(f.x, f.y, ...tipOf(i), FR, 0.35, spin[i] * f.d, f.x, f.y); if (hit > 200) ctx.audio.thud(); }
  }
  return {
    timed: true,
    css: 'pointer',
    keys: ['ArrowLeft', 'ArrowRight'],
    down(p) { hold = p.x < W / 2 ? 0 : 1; ctx.audio.click(); },
    move(p) { if (p.down && hold !== null) hold = p.x < W / 2 ? 0 : 1; },
    up() { hold = null; },
    key() { ctx.audio.click(); },
    bot() {
      if (!ball) return { hold: [] };
      const out = [];
      for (const i of [0, 1]) {
        const f = FLIP[i];
        const x = (ball.x + ball.vx * 0.05 - f.x) * f.d; // 沿著擋板多遠
        const y = ball.y + ball.vy * 0.05 - (f.y + Math.tan(REST) * x);
        if (edge[i] > 0) { edge[i]--; out.push(i); } else if (edge[i] < 0) edge[i]++;
        else if (x > 34 && x < 125 && y > -42 && y < 30 && ball.vy > -60) { edge[i] = 9; out.push(i); }
      }
      return { hold: out.map((i) => (i ? 'ArrowRight' : 'ArrowLeft')) };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const b of bump) b.k = Math.max(0, b.k - dt * 6);
      if (over) return;
      save -= dt;
      if (!ball) { wait -= dt; if (wait <= 0) { ball = { x: r.range(420, 540), y: 60, vx: r.pick([-1, 1]) * r.range(120, 260), vy: 80 }; save = 7; ctx.audio.whoosh(); } }
      for (let k = 0; k < 10; k++) step(dt / 10);
      if (!ball) return;
      still = Math.hypot(ball.vx, ball.vy) < 26 ? still + dt : 0;
      if (still > 1.2) { ball.vx += r.pick([-1, 1]) * 260; ball.vy -= 320; still = 0; }
      if (!free && score >= goal) { over = true; ctx.finish(balls === 3 ? '第一顆球就達標！' : `拿到 ${score} 分，檯子都在發光。`); return; }
      if (ball.y < 740) return;
      ball = null; wait = 0.8;
      if (save > 0) { floats.add('再給你一次', 480, 520, '#8FE06B', 36); save = -1; ctx.audio.good(); return; } // 剛發球就掉下去，不算
      balls--; mult = 1; ctx.audio.fail?.();
      if (!balls) { over = true; ctx.fail(free ? '三顆球都用完了。' : `三顆球都用完了，還差 ${goal - score} 分。`); }
    },
    draw(g) {
      backdrop(g, '#3B2A5E', 'rgba(255,255,255,.05)');
      g.fillStyle = '#1E2A56'; g.strokeStyle = '#FFCF33'; g.lineWidth = 10; g.lineJoin = g.lineCap = 'round';
      g.beginPath(); g.moveTo(L - 4, 740); g.lineTo(L - 4, 106); g.lineTo(L + 88, TOP - 5); g.lineTo(R - 88, TOP - 5); g.lineTo(R + 4, 106); g.lineTo(R + 4, 740); g.fill(); g.stroke();
      g.fillStyle = '#5B4A94';
      for (const [x, k] of [[L, 1], [R, -1]]) { g.beginPath(); g.moveTo(x, 500); g.lineTo(x + k * 118, 602); g.lineTo(x + k * 118, 740); g.lineTo(x, 740); g.fill(); }
      g.strokeStyle = '#9A86D8'; g.lineWidth = 8; for (const l of lines.slice(0, 2)) { g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(l[2], l[3]); g.stroke(); }
      text(g, `×${mult}`, 480, 520, { size: 54, fill: 'rgba(255,255,255,.25)', line: 0 });
      for (const q of drops) { g.fillStyle = q.down ? 'rgba(255,255,255,.14)' : '#8FE06B'; g.fillRect(q.x - 7, q.y - 21, 14, 42); if (!q.down) { g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(q.x - 7, q.y - 21, 14, 42); } }
      for (const [x, y] of pegs) disc(g, x, y, 9, '#C9D4E0', { line: 3 });
      bump.forEach((b, i) => { disc(g, b.x, b.y, b.r + b.k * 6, ['#E8533F', '#2FA8D8', '#FF9F4A', '#8E6BD8'][i], { line: 5 }); disc(g, b.x, b.y, b.r * 0.62, b.k > 0.2 ? '#FFF3A8' : '#fff', { line: 3, shine: false }); text(g, '100', b.x, b.y, { size: 17, fill: INK, line: 0 }); });
      for (const i of [0, 1]) { const f = FLIP[i]; const t = tipOf(i); for (const [c, w] of [[INK, FR * 2 + 8], ['#E8533F', FR * 2]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(...t); g.stroke(); } disc(g, f.x, f.y, 7, '#fff', { line: 3, shine: false }); }
      if (ball) disc(g, ball.x, ball.y, BR, '#DCE4EC', { line: 3 });
      plate(g, 22, 20, 180, 52, `${score}`, { size: 28 });
      if (!free) plate(g, 22, 82, 180, 42, `目標 ${goal}`, { size: 21, fill: '#FFCF33' });
      for (let k = 0; k < balls; k++) disc(g, 790 + k * 36, 46, 13, '#DCE4EC', { line: 3 });
      text(g, '◀', 110, 640, { size: 56, fill: on(0) ? '#FFCF33' : 'rgba(255,255,255,.4)', line: 0 }); text(g, '▶', 850, 640, { size: 56, fill: on(1) ? '#FFCF33' : 'rgba(255,255,255,.4)', line: 0 });
      floats.draw(g);
    },
  };
}
