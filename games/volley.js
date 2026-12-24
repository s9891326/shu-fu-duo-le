import { pic } from '../js/core/kit.js';
import { Floats, plate, shadow, text } from '../js/core/hud.js';
import { clamp, ramp, W, H } from '../js/core/util.js';

const [SAND, R, BR, NET, TOP] = [600, 84, 30, 480, 478]; // 沙地、史萊姆半徑、球半徑、球網、網子頂端
const [GB, GS, RUN, JUMP] = [980, 2100, 470, 800];
export const needs = () => ({ assets: ['volley/bg.svg', 'volley/me.svg', 'volley/foe.svg', 'volley/ball.svg'] });

export default function volley(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : lv < 5 ? 3 : 4;
  const floats = new Floats();
  const me = { x: 240, y: 0, vx: 0, vy: 0, lo: R, hi: NET - R - 8 };
  const foe = { x: 720, y: 0, vx: 0, vy: 0, lo: NET + R + 8, hi: W - R };
  const ball = { x: 240, y: 200, vx: 0, vy: 0, a: 0 };
  let score = [0, 0];
  let wait = 1;
  let over = false;
  let to = null; // 手指按住的位置
  let up = false;
  let rally = 0;
  let plan = { me: 0, foe: 0 };
  let think = 0;
  let clock = 0;
  const hard = () => (free ? Math.min(9, 2 + score[0] / 2) : lv);
  ctx.say(`${free ? '一直贏到輸三球為止。' : `先拿 ${goal} 分就贏。`}左右移動，往上跳把球頂過網，讓球落在對面沙地。`);
  function serve(who) { Object.assign(ball, { x: who > 0 ? 240 : 720, y: 190, vx: 0, vy: 0 }); me.x = 240; foe.x = 720; me.y = foe.y = me.vy = foe.vy = 0; wait = 0.9; rally = 0; }
  serve(1);
  // 球會落在哪裡（到史萊姆頭頂的高度）
  function land(level = SAND - R - 10) {
    const b = { ...ball };
    for (let k = 0; k < 260; k++) {
      b.vy += GB * 0.016; b.x += b.vx * 0.016; b.y += b.vy * 0.016;
      if (b.x < BR || b.x > W - BR) { b.vx *= -1; b.x = clamp(b.x, BR, W - BR); }
      if (Math.abs(b.x - NET) < BR + 6 && b.y > TOP) { b.vx *= -0.8; b.x = NET + Math.sign(b.x - NET || 1) * (BR + 7); }
      if (b.y > level && b.vy > 0) return [b.x, k * 0.016];
    }
    return [b.x, 4];
  }
  // 電腦和自動玩家共用：站到落點後面一點，球夠近就跳起來頂
  function brain(s, d, off, eager) {
    const [x, t] = land();
    const mine = d > 0 ? x < NET + 10 : x > NET - 10;
    if (!mine) return [d > 0 ? 210 : 750, false];
    const lean = 26 + off; // 站在球的外側，球就會往對面飛
    const goalX = clamp(x - d * lean, s.lo, s.hi);
    const [dx, dy] = [ball.x - s.x, SAND - s.y - ball.y];
    const leap = !s.y && t < 0.42 && dy < 285 && dy > 110 && Math.abs(dx) < 105 && dx * d > -14 && ball.vy > 0 && eager;
    return [goalX, leap];
  }
  function walk(s, want, leap, top, dt) {
    const v = clamp((want - s.x) * 14, -top, top);
    s.vx += (v - s.vx) * clamp(dt * 16);
    s.x = clamp(s.x + s.vx * dt, s.lo, s.hi);
    if (leap && !s.y) { s.vy = JUMP; s.y = 0.1; if (s === me) ctx.audio.whoosh(); }
    if (s.y > 0) { s.y += s.vy * dt; s.vy -= GS * dt; if (s.y <= 0) { s.y = 0; s.vy = 0; } }
  }
  function touch(s) {
    const [cx, cy] = [s.x, SAND - s.y];
    const [dx, dy] = [ball.x - cx, ball.y - cy];
    const d = Math.hypot(dx, dy) || 1;
    if (d > R + BR || dy > 12) return;
    const [nx, ny] = [dx / d, dy / d];
    ball.x = cx + nx * (R + BR + 0.5); ball.y = cy + ny * (R + BR + 0.5);
    const [rx, ry] = [ball.vx - s.vx, ball.vy + s.vy];
    const v = rx * nx + ry * ny;
    if (v > 0) return;
    ball.vx -= 2 * v * nx; ball.vy -= 2 * v * ny;
    const out = ball.vx * nx + ball.vy * ny;
    if (out < 640) { ball.vx += nx * (640 - out); ball.vy += ny * (640 - out); }
    const m = Math.hypot(ball.vx, ball.vy);
    const cap = 900 + rally * 14;
    if (m > cap) { ball.vx *= cap / m; ball.vy *= cap / m; }
    rally++;
    ctx.audio.thud(); ctx.audio.tone({ f: 260 + Math.min(12, rally) * 25, t: 0.08, type: 'triangle', gain: 0.25 });
    ctx.fx.spray(ball.x, ball.y, 4, { color: ['#fff', '#FFE27A'], speed: 120, r: 5 });
  }
  return {
    timed: true,
    css: 'pointer',
    keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'],
    down(p) { to = p.x; if (p.y < 400) up = true; },
    move(p) { if (!p.down) return; if (p.touch || to !== null) to = p.x; if (p.dy < -7 || p.y < 380) up = true; },
    up() { to = null; },
    bot() {
      if (over || wait > 0) return { hold: [] };
      if (think-- <= 0) { think = 3; plan.bot = brain(me, 1, plan.me, true); }
      const [x, leap] = plan.bot || [240, false];
      const out = [];
      if (Math.abs(x - me.x) > 9) out.push(x < me.x ? 'ArrowLeft' : 'ArrowRight');
      if (leap) out.push('ArrowUp');
      return { hold: out };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      const k = ctx.keys;
      const dir = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
      walk(me, dir ? me.x + dir * 200 : to !== null ? to : me.x, up || k.has('ArrowUp') || k.has('Space'), RUN, dt);
      up = false;
      const [x, leap] = brain(foe, -1, plan.foe, plan.eager);
      walk(foe, wait > 0 ? 720 : x, leap && wait <= 0, ramp(hard(), 170, 400), dt);
      if (wait > 0) { wait -= dt; return; }
      for (let q = 0; q < 4; q++) {
        const h = dt / 4;
        ball.vy += GB * (1 + Math.min(1, rally * 0.02)) * h;
        const was = ball.x;
        ball.x += ball.vx * h; ball.y += ball.vy * h; ball.a += (ball.vx * h) / 40;
        if (ball.x < BR || ball.x > W - BR) { ball.x = clamp(ball.x, BR, W - BR); ball.vx *= -0.9; ctx.audio.click(); }
        // 球網：上面是圓頭，兩邊是牆
        const [dx, dy] = [ball.x - NET, ball.y - TOP];
        if (dy < 0) { const d = Math.hypot(dx, dy); if (d < BR + 7) { const [nx, ny] = [dx / d, dy / d]; ball.x = NET + nx * (BR + 7); ball.y = TOP + ny * (BR + 7); const v = ball.vx * nx + ball.vy * ny; if (v < 0) { ball.vx -= 1.7 * v * nx; ball.vy -= 1.7 * v * ny; } if (Math.abs(ball.vx) < 30) ball.vx += r.pick([-1, 1]) * 60; } } else if (Math.abs(dx) < BR + 6) { ball.x = NET + Math.sign(was - NET || 1) * (BR + 6); ball.vx *= -0.75; }
        const t = rally;
        touch(me); touch(foe);
        if (rally !== t) { const e = ramp(hard(), 62, 26) + rally * ramp(hard(), 8, 5); plan = { me: r.range(-16, 34), foe: r.range(-e, e), eager: r() < ramp(hard(), 0.45, 0.98) }; }
        if (ball.y < SAND - BR) continue;
        const win = ball.x > NET;
        score[win ? 0 : 1]++;
        ctx.fx.spray(ball.x, SAND, 16, { kind: 'chip', color: ['#F5DFA8', '#E3C37E'], speed: 260 });
        ctx.audio.thud(); if (win) ctx.audio.good(); else ctx.audio.wrong();
        floats.add(win ? '得分！' : '對手得分', 480, 260, win ? '#FFCF33' : '#FF9A8A', 54);
        ctx.setProgress(score[0] / goal);
        if (free) ctx.score(score[0]);
        if (score[0] >= goal) { over = true; ctx.finish(`${score[0]} 比 ${score[1]}，沙灘是你的。`); } else if (score[1] >= (free ? 3 : goal)) { over = true; ctx.fail(free ? '被得了三分。' : `${score[0]} 比 ${score[1]}，再來一場。`); } else serve(win ? 1 : -1);
        return;
      }
    },
    draw(g) {
      g.drawImage(ctx.img('volley/bg.svg'), 0, 0, W, H);
      shadow(g, ball.x, SAND + 14, clamp(ball.y / 14, 10, 40)); shadow(g, me.x, SAND + 8, 84); shadow(g, foe.x, SAND + 8, 84);
      g.strokeStyle = '#12343B'; g.lineCap = 'round';
      for (const [c, w] of [['#12343B', 20], ['#FFF3D1', 11]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(NET, TOP); g.lineTo(NET, SAND + 12); g.stroke(); }
      g.strokeStyle = '#E8533F'; g.lineWidth = 11; g.beginPath(); g.moveTo(NET, TOP); g.lineTo(NET, TOP + 24); g.stroke();
      // 圖的底緣在 y 97
      for (const [s, f] of [[me, 'me'], [foe, 'foe']]) { const q = 1 - clamp(s.vy / 5000, -0.08, 0.08); g.save(); g.translate(s.x, SAND - s.y); g.scale(q, 2 - q); g.drawImage(ctx.img(`volley/${f}.svg`), -90, -97, 180, 100); g.restore(); }
      if (ball.y > -BR) pic(g, ctx.img('volley/ball.svg'), ball.x, ball.y, 66, { a: ball.a }); else { g.fillStyle = '#E8533F'; g.beginPath(); g.moveTo(ball.x, 8); g.lineTo(ball.x - 14, 32); g.lineTo(ball.x + 14, 32); g.fill(); }
      plate(g, 380, 14, 200, 62, `${score[0]} : ${score[1]}`, { size: 40 });
      if (!free) text(g, `先拿 ${goal} 分`, 480, 98, { size: 20 });
      if (clock < 4) text(g, '按住左右移動，往上滑就跳', 480, 670, { size: 24 });
      floats.draw(g);
    },
  };
}
