import { blink, safest } from '../js/core/arcade.js';
import { pic } from '../js/core/kit.js';
import { bar, Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

// 六種魚的大小（寬）；吃到夠大就能吃下一種
const SIZE = [46, 62, 92, 132, 184, 250];
export const needs = () => ({ assets: ['bigfish/bg.svg', ...[1, 2, 3, 4, 5, 6].map((k) => `bigfish/f-${k}.svg`)] });

export default function bigfish(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 24, 60);
  const floats = new Floats();
  const me = { x: 480, y: 360, vx: 0, vy: 0, w: 54, look: 1, safe: 1.5, bite: 0 };
  let to = [480, 360];
  let fish = [];
  let ate = 0;
  let lives = 3;
  let clock = 0;
  let next = 0;
  let combo = 0;
  let last = 0;
  let over = false;
  const hard = () => (free ? Math.min(14, ate / 14) : lv);
  // 長大得愈來愈慢
  const grow = () => 54 + 150 * (1 - Math.exp(-ate / (free ? 60 : goal * 0.75)));
  ctx.say('游到比你小的魚旁邊就吃掉，愈吃愈大。看到比你大的快閃開！');
  function spawn() {
    const small = fish.filter((f) => f.w < me.w * 0.92).length;
    const h = hard();
    const fit = SIZE.map((w, i) => i).filter((i) => (small < 5 ? SIZE[i] < me.w * 0.9 : SIZE[i] < me.w * ramp(Math.min(9, h), 2.2, 2.9)));
    const i = small < 5 ? r.pick(fit.slice(-2)) ?? 0 : r.pick(fit);
    const d = r.pick([1, -1]);
    const w = SIZE[i] * r.range(0.9, 1.1);
    fish.push({ i, w, d, x: d > 0 ? -w : W + w, y: r.range(60, 670), v: r.range(60, 120) * (1 + h * 0.035) * (i === 4 ? 1.8 : i > 2 ? 0.9 : 1), k: r.range(0, 6), amp: r.range(4, 26), chase: i > 2 && r() < h * 0.035 });
  }
  for (let k = 0; k < 7; k++) { spawn(); fish.at(-1).x = r.range(0, 1) < 0.5 ? r.range(40, 280) : r.range(680, 920); if (fish.at(-1).w > me.w) fish.pop(); }
  const hitR = (w) => w * 0.32;
  return {
    timed: true,
    css: 'none',
    down(p) { to = [p.x, p.y - (p.touch ? 50 : 0)]; },
    move(p) { to = [p.x, p.y - (p.touch ? 50 : 0)]; },
    bot() {
      if (over) return null;
      const spots = [];
      for (let k = 0; k < 16; k++) for (const d of [70, 170]) spots.push({ x: clamp(me.x + Math.cos(k * 0.3927) * d, 40, W - 40), y: clamp(me.y + Math.sin(k * 0.3927) * d, 40, H - 40) });
      spots.push({ x: me.x, y: me.y });
      const food = fish.filter((f) => f.w < me.w * 0.92 && f.x > 20 && f.x < W - 20);
      const q = safest(me, spots, fish.filter((f) => f.w >= me.w * 0.92).map((f) => ({ x: f.x, y: f.y, vx: f.v * f.d, vy: 0, r: hitR(f.w) * 1.25 })), { speed: 400, r: hitR(me.w), room: 46, prefer: (s) => -Math.min(...food.map((f) => Math.hypot(f.x + f.v * f.d * 0.3 - s.x, f.y - s.y)), 900) * 0.6 });
      return { move: [q.x, q.y] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      const top = 430;
      const [dx, dy] = [to[0] - me.x, to[1] - me.y];
      const d = Math.hypot(dx, dy);
      const v = Math.min(top, d * 7);
      if (!over) { me.vx += ((d ? (dx / d) * v : 0) - me.vx) * clamp(dt * 9); me.vy += ((d ? (dy / d) * v : 0) - me.vy) * clamp(dt * 9); }
      me.x = clamp(me.x + me.vx * dt, 20, W - 20); me.y = clamp(me.y + me.vy * dt, 30, H - 20);
      if (Math.abs(me.vx) > 30) me.look = Math.sign(me.vx);
      me.w += (grow() - me.w) * clamp(dt * 4);
      me.safe = Math.max(0, me.safe - dt); me.bite = Math.max(0, me.bite - dt * 5);
      next -= dt;
      if (next <= 0 && fish.length < 17) { spawn(); next = ramp(Math.min(9, hard()), 0.55, 0.36); }
      for (const f of fish) { if (f.chase && !over) f.y += clamp(me.y - f.y, -1, 1) * 42 * dt; f.x += f.v * f.d * dt; f.y += Math.cos(clock * 2 + f.k) * f.amp * dt; }
      fish = fish.filter((f) => (f.d > 0 ? f.x < W + f.w : f.x > -f.w) && !f.dead);
      if (over) return;
      for (const f of fish) {
        const [a, b] = [(f.x - me.x) / 1.25, f.y - me.y];
        if (Math.hypot(a, b) > hitR(f.w) + hitR(me.w)) continue;
        if (f.w < me.w * 0.92) {
          f.dead = true; ate++; me.bite = 1;
          combo = clock - last < 1.2 ? combo + 1 : 1; last = clock;
          ctx.audio.pop(); ctx.audio.tone({ f: 300 + combo * 60, t: 0.08, type: 'triangle', gain: 0.25 });
          ctx.fx.spray(f.x, f.y, 6, { color: ['#fff', '#A9D8EC'], speed: 130, g: -200, r: 6 });
          if (combo > 3) floats.add(`連吃 ${combo}`, me.x, me.y - 50, '#FFCF33', 28);
          if (free) ctx.score(ate);
          ctx.setProgress(ate / goal);
          if (ate >= goal) { over = true; ctx.finish(`吃了 ${goal} 條，海裡換你最大。`); return; }
        } else if (!me.safe) {
          lives--; me.safe = 2.2; me.vx = -me.vx; combo = 0;
          ctx.audio.hurt(); floats.add('好痛！', me.x, me.y - 50, '#FF9A8A', 36); ctx.fx.spray(me.x, me.y, 14, { color: ['#FF9F4A', '#fff'], speed: 260 });
          if (!lives) { over = true; ctx.fail(free ? '被大魚一口吞了。' : `被大魚一口吞了，還差 ${goal - ate} 條。`); return; }
        }
      }
    },
    draw(g) {
      g.drawImage(ctx.img('bigfish/bg.svg'), 0, 0, W, H);
      for (const f of [...fish].sort((a, b) => a.w - b.w)) pic(g, ctx.img(`bigfish/f-${f.i + 1 === 1 ? 2 : Math.max(2, f.i + 1)}.svg`), f.x, f.y, f.w, { flip: f.d, a: Math.sin(clock * 6 + f.k) * 0.05 });
      if (!(over && !lives) && !blink(me.safe, clock)) pic(g, ctx.img('bigfish/f-1.svg'), me.x, me.y, me.w * (1 + me.bite * 0.16), { flip: me.look, a: clamp(me.vy / 900, -0.4, 0.4) * me.look });
      hearts(g, 40, 36, lives, 3);
      if (!free) bar(g, 310, 18, 340, 24, ate / goal, '#FFCF33');
      plate(g, 790, 14, 156, 46, free ? `${ate} 條` : `${ate} / ${goal}`, { size: 24 });
      floats.draw(g);
    },
  };
}
