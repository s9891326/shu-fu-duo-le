import { pic } from '../js/core/kit.js';
import { Floats, plate, shadow } from '../js/core/hud.js';
import { clamp, ramp, TAU, W, H } from '../js/core/util.js';

// [踢幾球, 要進幾球]
const LEVELS = [[6, 4], [7, 4], [7, 5], [7, 5], [8, 5], [8, 5], [8, 6], [8, 6], [9, 6], [10, 7]];
const SPOT = [480, 642];
const [GX0, GX1, GY0, GY1] = [212, 748, 164, 420];
const FLY = 0.56;
export const needs = () => ({ assets: ['bg', 'keeper', 'dive', 'ball'].map((q) => `penalty/${q}.svg`) });

export default function penalty(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const [kicks, need] = LEVELS[lv];
  const quick = ramp(lv, 330, 560);
  const late = ramp(lv, 0.17, 0.1);
  const keeper = { x: 480, lean: 0, dive: 0 };
  let clock = 0;
  let ball = null; // { tx, ty, t }
  let used = 0;
  let got = 0;
  let row = 0;
  let wait = 0;
  let over = false;
  const marks = [];
  const floats = new Floats();
  ctx.say(`點球門裡的位置就會射過去。看守門員走到哪邊，踢 ${kicks} 球要進 ${need} 球。`);
  const sway = (t) => 480 + Math.sin(t * ramp(lv, 1.5, 2.3)) * 105 + Math.sin(t * 3.7) * 26;
  function judge() {
    const inside = ball.tx > GX0 && ball.tx < GX1 && ball.ty > GY0 && ball.ty < GY1;
    const high = 1 - clamp((ball.ty - GY0) / (GY1 - GY0));
    const saved = inside && Math.abs(keeper.x - ball.tx) < 66 - high * 18;
    used++;
    ball.done = inside && !saved ? 'in' : saved ? 'saved' : 'out';
    if (ball.done === 'in') {
      got++;
      row++;
      ctx.audio.coin(got * 2);
      ctx.fx.spray(ball.tx, ball.ty, 20, { color: ['#FFCF33', '#fff', '#F2789F'], speed: 300 });
      floats.add('進球！', 480, 300, '#FFCF33', 70);
      if (row === 5) ctx.event('striker');
      ctx.setProgress(got / need);
    } else { row = 0; ctx.audio.thud(); floats.add(saved ? '被擋住了' : '踢歪了', 480, 300, '#fff', 56); }
    marks.push(ball.done === 'in');
    wait = 1.1;
    if (got >= need) { over = true; ctx.finish(`${used} 球進了 ${got} 球。`); } else if (kicks - used < need - got) { over = true; ctx.fail(`進了 ${got} 球，還差 ${need - got} 球。`); }
  }
  return {
    timed: true,
    css: 'crosshair',
    down(p) {
      if (ball || over || p.y > 560) return;
      const loose = ramp(lv, 8, 24); // 愈後面愈容易踢偏一點
      ball = { tx: p.x + r.range(-loose, loose), ty: Math.min(406, p.y + r.range(-loose, loose)), t: 0, spin: r.range(-9, 9) };
      ctx.audio.thud();
      ctx.audio.whoosh();
    },
    bot() { if (over || ball) return null; const side = keeper.x < 480 ? 1 : -1; return Math.abs(keeper.x - 480) > 85 ? { tap: [480 + side * 222, 205] } : null; },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (!ball) { keeper.x = sway(clock); keeper.dive = 0; return; }
      if (ball.done) {
        if (ball.done === 'saved') { ball.tx += (keeper.dive || 0.3) * 60 * dt; ball.ty = Math.min(430, ball.ty + 170 * dt); } else if (ball.done === 'in') ball.ty = Math.min(414, ball.ty + 260 * dt);
        if (over) return;
        wait -= dt;
        if (wait <= 0) ball = null;
        return;
      }
      ball.t = Math.min(1, ball.t + dt / FLY);
      if (ball.t * FLY > late) {
        const d = clamp(ball.tx, GX0 + 40, GX1 - 40) - keeper.x;
        const m = quick * dt;
        keeper.x += clamp(d, -m, m);
        if (Math.abs(d) > 30 && !keeper.dive) keeper.dive = Math.sign(d);
        keeper.lean = ball.ty;
      }
      if (ball.t >= 1) judge();
    },
    draw(g) {
      g.drawImage(ctx.img('penalty/bg.svg'), 0, 0, W, H);
      const y = 338 + (keeper.dive ? clamp((keeper.lean - 330) * 0.6, -80, 20) : Math.abs(Math.sin(clock * 6)) * -4);
      if (keeper.dive) pic(g, ctx.img('penalty/dive.svg'), keeper.x, y, 210, { flip: keeper.dive }); else pic(g, ctx.img('penalty/keeper.svg'), keeper.x, y, 150);
      if (ball) {
        const t = ball.t;
        const x = SPOT[0] + (ball.tx - SPOT[0]) * t;
        const b = SPOT[1] + (ball.ty - SPOT[1]) * t - Math.sin(t * Math.PI) * 40;
        pic(g, ctx.img('penalty/ball.svg'), x, b, 74 * (1 - t * 0.5), { a: ball.spin * t });
      } else { shadow(g, SPOT[0], SPOT[1] + 26, 34); pic(g, ctx.img('penalty/ball.svg'), SPOT[0], SPOT[1] - 8, 74); }
      for (let i = 0; i < kicks; i++) { g.beginPath(); g.arc(40 + i * 34, 34, 13, 0, TAU); g.fillStyle = marks[i] === undefined ? '#fff' : marks[i] ? '#6CBF4B' : '#E8533F'; g.fill(); g.strokeStyle = '#12343B'; g.lineWidth = 4; g.stroke(); }
      plate(g, 770, 12, 174, 46, `進 ${got} / ${need} 球`, { size: 25, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
