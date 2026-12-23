import { pic, tile } from '../js/core/kit.js';
import { blink } from '../js/core/arcade.js';
import { hearts, plate } from '../js/core/hud.js';
import { ramp, W, H } from '../js/core/util.js';

const GOALS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25];
const X = 240;
const PIPE = 92;
export const needs = () => ({ assets: ['flappy/bird.svg', 'flappy/bg.svg'] });

export default function flappy(ctx) {
  const r = ctx.rand;
  const goal = GOALS[ctx.level];
  const gap = ramp(ctx.level, 240, 172);
  const speed = ramp(ctx.level, 210, 290);
  const far = ramp(ctx.level, 340, 300);
  const sway = Math.max(0, ctx.level - 4) * 11; // 後面的水管會上下動
  let last = 330;
  const pipes = Array.from({ length: goal }, (_, i) => { last = Math.min(530, Math.max(190, last + r.range(-190, 190))); return { x: 760 + i * far, y: last, k: r() * 7, got: false }; });
  const me = { y: 330, v: -200, safe: 0 };
  let lives = 3;
  let clock = 0;
  let got = 0;
  let over = false;
  const mid = (q) => q.y + Math.sin(clock * 1.8 + q.k) * sway;
  ctx.say('點一下就拍一次翅膀，穿過水管中間。');
  const flap = () => { if (over) return; me.v = -430; ctx.audio.tone({ f: 380, to: 640, t: 0.1, type: 'triangle', gain: 0.2 }); };
  return {
    timed: true,
    css: 'pointer',
    keys: ['Space', 'ArrowUp'],
    key: flap,
    down: flap,
    bot() { if (over) return null; const q = pipes.find((o) => o.x + PIPE / 2 + 34 > X); const to = q ? mid(q) + gap * 0.24 : 330; return me.y + me.v * 0.03 > to && me.v > -120 ? { key: 'Space' } : null; },
    update(dt) {
      clock += dt;
      if (over) return;
      me.v = Math.min(620, me.v + 1350 * dt);
      me.y += me.v * dt;
      me.safe = Math.max(0, me.safe - dt);
      let hit = false;
      if (me.y > 660) { hit = true; me.y = 660; me.v = -560; }
      if (me.y < 20) { me.y = 20; me.v = 0; }
      for (const q of pipes) {
        q.x -= speed * dt;
        if (Math.abs(q.x - X) < PIPE / 2 + 24 && Math.abs(me.y - mid(q)) > gap / 2 - 22) hit = true;
        if (!q.got && q.x < X - 40) { q.got = true; got++; ctx.audio.coin(got % 12); ctx.setProgress(got / goal); }
      }
      if (hit && !me.safe) {
        lives--;
        me.safe = 1.6;
        ctx.audio.hurt();
        ctx.fx.spray(X, me.y, 14, { color: ['#FFCF33', '#fff'], speed: 240 });
        if (!lives) { over = true; ctx.fail(`撞到水管了，穿過 ${got} 根，還差 ${goal - got} 根。`); return; }
      }
      if (got >= goal) { over = true; ctx.finish(`穿過 ${goal} 根水管。`); }
    },
    draw(g) {
      const bg = ctx.img('flappy/bg.svg');
      const x = (clock * 40) % W;
      g.drawImage(bg, -x, 0, W, H);
      g.drawImage(bg, W - x - 1, 0, W, H);
      for (const q of pipes) {
        if (q.x > W + 80 || q.x < -80) continue;
        const [a, b] = [mid(q) - gap / 2, mid(q) + gap / 2];
        tile(g, q.x - PIPE / 2 + 6, -30, PIPE - 12, a + 10, '#6CBF4B', { r: 0, shine: false });
        tile(g, q.x - PIPE / 2 + 6, b + 10, PIPE - 12, H - b + 20, '#6CBF4B', { r: 0, shine: false });
        g.fillStyle = 'rgba(255,255,255,.35)';
        g.fillRect(q.x - PIPE / 2 + 18, 0, 10, a - 30);
        g.fillRect(q.x - PIPE / 2 + 18, b + 34, 10, H);
        tile(g, q.x - PIPE / 2, a - 34, PIPE, 34, '#7FD05C', { r: 8 });
        tile(g, q.x - PIPE / 2, b, PIPE, 34, '#7FD05C', { r: 8 });
      }
      if (!blink(me.safe, clock) || over) pic(g, ctx.img('flappy/bird.svg'), X, me.y, 74, { a: Math.max(-0.4, Math.min(0.9, me.v / 700)) });
      hearts(g, 40, 30, lives, 3);
      plate(g, 800, 8, 144, 42, `${got} / ${goal} 根`, { size: 23 });
    },
  };
}
