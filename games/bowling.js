import { pic } from '../js/core/kit.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

const FRAMES = 5;
const HALF = 170; // 球道半寬
const FAR = 1500;
const RP = 17;
const RB = 32;
export const needs = () => ({ assets: ['bowling/pin.svg', 'bowling/ball.svg'] });
// 球道座標（u 左右、z 遠近）換成畫面
const eye = (z) => 900 / (900 + z);
const see = (u, z) => { const s = eye(z); return [480 + u * s * 1.75, 120 + 540 * s, s * 1.75]; };
const rack = () => { const out = []; for (let k = 0; k < 4; k++) for (let i = 0; i <= k; i++) out.push({ u: (i - k / 2) * 74, z: 1230 + k * 64, vu: 0, vz: 0, down: 0, a: 0 }); return out; };

export default function bowling(ctx) {
  const lv = ctx.level;
  const need = rampInt(lv, 28, 66);
  const pace = ramp(lv, 1.6, 3.1);
  let pins = rack();
  let ball = { u: 0, z: 0, vu: 0, vz: 0, roll: false };
  let hold = null; // 按住多久：箭頭開始擺
  let frame = 1;
  let turn = 1;
  let first = 0;
  let sum = 0;
  let calm = 0;
  let strikes = 0;
  let over = false;
  let sweep = 0;
  const floats = new Floats();
  const angle = () => Math.sin((hold || 0) * pace) * 0.16;
  ctx.say(`左右移動選位置，按住箭頭會左右擺，放開就丟出去。五局拿 ${need} 分，全倒加 10 分、補中加 5 分。`);
  const up = () => pins.filter((q) => !q.down).length;
  function settle() {
    const knocked = pins.filter((q) => q.down).length;
    const now = knocked - (turn === 1 ? 0 : first);
    sum += now;
    let words = now ? `${now} 瓶` : '洗溝了';
    let next = turn === 2;
    if (turn === 1 && knocked === 10) { sum += 10; words = '全倒！！'; next = true; strikes++; if (strikes === 3) ctx.event('turkey'); ctx.audio.coin(12); } else if (turn === 2 && knocked === 10) { sum += 5; words = '補中！'; strikes = 0; ctx.audio.coin(8); } else if (turn === 2) strikes = 0;
    floats.add(words, 480, 250, now ? '#FFCF33' : '#fff', 64);
    ctx.setProgress(sum / need);
    if (sum >= need) { over = true; ctx.finish(`${frame} 局拿了 ${sum} 分。`); return; }
    if (next) { frame++; turn = 1; first = 0; if (frame > FRAMES) { over = true; ctx.fail(`${sum} 分，還差 ${need - sum} 分。`); return; } } else { turn = 2; first = knocked; }
    sweep = 0.8;
    fresh = next;
  }
  let fresh = false;
  function hit(a, b, ma, mb) { // 兩個圓撞在一起，a 推 b
    const [du, dz] = [b.u - a.u, b.z - a.z];
    const d = Math.hypot(du, dz) || 1;
    const far = (a === ball ? RB : RP) + RP;
    if (d >= far) return;
    const [nu, nz] = [du / d, dz / d];
    const v = (a.vu - b.vu) * nu + (a.vz - b.vz) * nz;
    b.u = a.u + nu * far;
    b.z = a.z + nz * far;
    if (v <= 0) return;
    const j = (1.75 * v) / (1 / ma + 1 / mb);
    a.vu -= (j / ma) * nu;
    a.vz -= (j / ma) * nz;
    b.vu += (j / mb) * nu;
    b.vz += (j / mb) * nz;
    if (!b.down && v > 25) { b.down = 0.001; b.spin = Math.sign(nu) || 1; ctx.audio.hit({ f: 900 + Math.random() * 500, q: 3, t: 0.12, gain: 0.45 }); const [x, y] = see(b.u, b.z); ctx.fx.spray(x, y - 30, 3, { color: '#fff', speed: 160 }); }
  }
  return {
    timed: true,
    css: 'ew-resize',
    down() { if (!ball.roll && !over && !sweep) hold = 0; },
    move(p) { if (!ball.roll && !over && hold === null) ball.u = clamp((p.x - 480) / see(0, 0)[2], -HALF + RB, HALF - RB); },
    up() { if (hold === null || over) return; const a = angle(); hold = null; Object.assign(ball, { roll: true, vu: Math.sin(a) * 900, vz: Math.cos(a) * 900 }); ctx.audio.whoosh(); },
    bot() {
      if (over || ball.roll || sweep) return null;
      // 第一球打中間偏一點的口袋，第二球對準剩下最前面的
      const left = pins.filter((q) => !q.down).sort((a, b) => a.z - b.z);
      const goal = turn === 1 ? { u: 17, z: 1230 } : { u: left.reduce((s, q) => s + q.u, 0) / left.length * 0.5 + left[0].u * 0.5, z: left[0].z };
      const u = turn === 1 ? -70 : clamp(goal.u, -120, 120);
      if (hold === null) return Math.abs(ball.u - u) > 2 ? { move: [480 + u * see(0, 0)[2], 640] } : { press: [480 + u * see(0, 0)[2], 640] };
      const want = Math.atan2(goal.u - ball.u, goal.z);
      return Math.abs(angle() - want) < 0.006 ? { release: [480, 640] } : null;
    },
    update(dt, p) {
      floats.update(dt);
      for (const q of pins) if (q.down) { q.down += dt; q.a = Math.min(1.5, q.a + dt * 7); }
      if (sweep) { sweep = Math.max(0, sweep - dt); if (!sweep) { pins = fresh ? rack() : pins.filter((q) => !q.down); if (!fresh) while (pins.length < 10) pins.push({ u: 0, z: 9999, vu: 0, vz: 0, down: 9, a: 0 }); Object.assign(ball, { u: 0, z: 0, vu: 0, vz: 0, roll: false }); calm = 0; } return; }
      if (hold !== null) { if (p.down) hold += dt; else hold = null; }
      if (!ball.roll || over) return;
      const n = 6;
      for (let i = 0; i < n; i++) {
        const h = dt / n;
        for (const q of [ball, ...pins]) { q.u += q.vu * h; q.z += q.vz * h; }
        if (!ball.gutter) for (const q of pins) if (!q.down || q.down < 0.7) hit(ball, q, 6, 1);
        for (const a of pins) if (a.down && a.down < 0.8) for (const b of pins) if (a !== b && (!b.down || b.down < 0.7)) hit(a, b, 1, 1);
      }
      for (const q of pins) { const f = Math.exp(-dt * 2.6); q.vu *= f; q.vz *= f; }
      if (!ball.gutter && Math.abs(ball.u) > HALF - 6 && ball.z < 1480) { ball.gutter = true; ball.u = Math.sign(ball.u) * (HALF + 24); ball.vu = 0; ctx.audio.thud(); }
      if (ball.z > FAR + 100) { calm += dt; if (calm > 0.9) { ball.gutter = false; ball.roll = false; settle(); } }
    },
    draw(g) {
      g.fillStyle = '#4B3A66';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#5C4A7A';
      for (let x = 0; x < W; x += 80) g.fillRect(x, 0, 40, 250);
      const quad = (a, b, c) => { const [x0, y0] = see(a, -60); const [x1] = see(b, -60); const [x2, y2] = see(a, FAR); const [x3] = see(b, FAR); g.fillStyle = c; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x3, y2); g.lineTo(x2, y2); g.fill(); };
      quad(-520, 520, '#7A5A48');
      quad(-HALF - 50, HALF + 50, '#33454E');
      quad(-HALF, HALF, '#E8BE83');
      for (let k = -3; k < 4; k += 2) quad(k * 42 - 21, k * 42 + 21, '#DDAE70');
      g.strokeStyle = '#12343B';
      g.lineWidth = 5;
      for (const u of [-HALF, HALF]) { g.beginPath(); g.moveTo(...see(u, -60).slice(0, 2)); g.lineTo(...see(u, FAR).slice(0, 2)); g.stroke(); }
      g.fillStyle = '#A9553A';
      for (let k = -2; k <= 2; k++) { const [x, y, s] = see(k * 55, 420 + (2 - Math.abs(k)) * 60); g.beginPath(); g.moveTo(x, y - 14 * s); g.lineTo(x + 7 * s, y + 10 * s); g.lineTo(x - 7 * s, y + 10 * s); g.fill(); }
      const [, by] = see(0, FAR);
      g.fillStyle = '#231B33';
      g.fillRect(200, by - 130, 560, 130);
      if (hold !== null || (!ball.roll && !over && !sweep)) {
        const a = hold === null ? 0 : angle();
        g.strokeStyle = hold === null ? 'rgba(255,255,255,.5)' : '#FFCF33';
        g.lineWidth = 8;
        g.setLineDash([18, 14]);
        g.beginPath();
        g.moveTo(...see(ball.u, 60).slice(0, 2));
        g.lineTo(...see(ball.u + Math.tan(a) * 620, 680).slice(0, 2));
        g.stroke();
        g.setLineDash([]);
      }
      const all = [...pins.filter((q) => q.z < 9000).map((q) => ({ q, z: q.z })), { ball: true, z: ball.z }].sort((a, b) => b.z - a.z);
      for (const o of all) {
        if (o.ball) { if (ball.z > FAR + 60) continue; const [x, y, s] = see(ball.u, ball.z); pic(g, ctx.img('bowling/ball.svg'), x, y - RB * s, RB * 2 * s, { a: ball.z / 60 }); continue; }
        const { q } = o;
        if (q.down > 1.4) continue;
        const [x, y, s] = see(q.u, q.z);
        g.save();
        g.globalAlpha = q.down ? clamp((1.4 - q.down) * 2) : 1;
        g.translate(x, y);
        g.rotate(q.a * (q.spin || 1));
        g.drawImage(ctx.img('bowling/pin.svg'), -26 * s, -112 * s, 52 * s, 113 * s);
        g.restore();
      }
      plate(g, 16, 12, 190, 48, `${sum} / ${need} 分`, { size: 25, fill: '#FFCF33' });
      plate(g, 740, 12, 204, 48, `第 ${Math.min(frame, FRAMES)} 局 第 ${turn} 球`, { size: 22 });
      text(g, over ? '' : `${up()} 瓶`, 480, 34, { size: 30 });
      floats.draw(g);
    },
  };
}
