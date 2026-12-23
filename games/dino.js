import { pic } from '../js/core/kit.js';
import { blink } from '../js/core/arcade.js';
import { bar, hearts, plate, shadow } from '../js/core/hud.js';
import { ramp, TAU, W, H } from '../js/core/util.js';

const GROUND = 580;
const X = 170;
export const needs = () => ({ assets: ['dino/run-1.svg', 'dino/run-2.svg', 'dino/duck.svg', 'dino/cactus.svg', 'dino/bird.svg'] });

export default function dino(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  const speed0 = ramp(lv, 380, 560);
  const goal = free ? Infinity : ramp(lv, 12000, 24000);
  const fast = (x) => (free ? Math.min(860, 430 + x / 110) : speed0); // 無限模式愈跑愈快
  let list = [];
  let next = 1100;
  const grow = (to) => { while (next < to) {
    const bird = lv > 1 && r() < 0.18 + lv * 0.02;
    // 低的鳥要跳過去，高的鳥要蹲下
    if (bird) list.push({ x: next, bird: r() < 0.5 ? 'low' : 'high', w: 76 }); else { const n = r.int(1, lv < 2 ? 2 : 3); list.push({ x: next, n, w: n * 46 }); }
    next += fast(next) * r.range(ramp(lv, 1.35, 1.05), 2);
  } };
  grow(free ? 4000 : goal - 500);
  const me = { y: 0, v: 0, safe: 0, low: false };
  let run = 0;
  let lives = 3;
  let clock = 0;
  let over = false;
  let press = false;
  let queued = 0;
  const speed = () => fast(run) * (1 + (run / goal) * 0.18);
  ctx.say(lv > 1 ? '點上半部跳起來，按住下半部蹲下。鍵盤用上下鍵，空白鍵也能跳。' : '點一下就跳，跳過仙人掌。');
  const jump = () => { if (me.y >= 0 && !over) { me.v = -930; me.y = -0.1; ctx.audio.tone({ f: 300, to: 620, t: 0.12, type: 'triangle', gain: 0.22 }); } else queued = 0.14; };
  return {
    timed: true,
    css: 'pointer',
    keys: ['Space', 'ArrowUp', 'ArrowDown'],
    key(code) { if (code !== 'ArrowDown') jump(); },
    down(p) { if (p.y > 430 && lv > 1) press = true; else jump(); },
    up() { press = false; },
    bot() {
      if (over) return null;
      const q = list.find((o) => o.x + o.w / 2 > run + X - 30);
      if (!q) return { hold: [] };
      const d = q.x - q.w / 2 - run - X;
      if (q.bird === 'high') return { hold: d < 160 ? ['ArrowDown'] : [] };
      return d < speed() * 0.17 && d > -20 && me.y >= 0 ? { hold: [], key: 'ArrowUp' } : { hold: [] };
    },
    update(dt) {
      clock += dt;
      if (over) return;
      run += speed() * dt;
      if (free) { list = list.filter((q) => q.x > run - 300); grow(run + 4000); ctx.score(Math.floor(run / 50)); }
      queued = Math.max(0, queued - dt);
      const low = press || ctx.keys.has('ArrowDown');
      me.v += (low && me.y < 0 ? 5200 : 2600) * dt;
      me.y = Math.min(0, me.y + me.v * dt);
      if (me.y >= 0) { me.v = 0; if (queued) { queued = 0; jump(); } }
      me.low = low && me.y >= 0;
      me.safe = Math.max(0, me.safe - dt);
      ctx.setProgress(run / goal);
      if (run >= goal) { over = true; ctx.finish(`跑了 ${Math.round(goal / 50)} 公尺。`); return; }
      if (me.safe) return;
      const [top, bottom] = [GROUND + me.y - (me.low ? 44 : 82), GROUND + me.y - 8];
      const half = me.low ? 44 : 24;
      const hit = list.find((q) => { if (Math.abs(q.x - run - X) > half + q.w / 2 - 10) return false; const [a, b] = q.bird ? (q.bird === 'low' ? [GROUND - 50, GROUND - 16] : [GROUND - 100, GROUND - 56]) : [GROUND - 62, GROUND]; return bottom > a && top < b; });
      if (!hit) return;
      lives--;
      me.safe = 1.6;
      ctx.audio.hurt();
      ctx.fx.spray(X, GROUND - 50 + me.y, 14, { color: ['#4FC4A0', '#fff'], speed: 240 });
      if (!lives) { over = true; ctx.fail(free ? '撞太多次，跑不動了。' : `跑了 ${Math.round(run / 50)} 公尺，終點在 ${Math.round(goal / 50)} 公尺。`); }
    },
    draw(g) {
      const night = (Math.sin(run / 3500 - 1.2) + 1) / 2;
      g.fillStyle = '#FFE3B3';
      g.fillRect(0, 0, W, H);
      g.fillStyle = `rgba(60,70,130,${(night * 0.55).toFixed(3)})`;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#FFCF33';
      g.beginPath();
      g.arc(760, 170 + night * 120, 60, 0, TAU);
      g.fill();
      for (const [k, h, c] of [[0.15, 150, '#E9B384'], [0.35, 90, '#D9965F']]) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(0, GROUND);
        for (let x = -((run * k) % 320) - 320; x < W + 320; x += 320) { g.lineTo(x, GROUND); g.lineTo(x + 100, GROUND - h); g.lineTo(x + 190, GROUND - h); g.lineTo(x + 290, GROUND); }
        g.lineTo(W, GROUND);
        g.fill();
      }
      g.fillStyle = '#F2C57C';
      g.fillRect(0, GROUND, W, H);
      g.fillStyle = '#12343B';
      g.fillRect(0, GROUND - 3, W, 6);
      g.fillStyle = 'rgba(18,52,59,.25)';
      for (let x = -(run % 170); x < W; x += 170) { g.fillRect(x, GROUND + 30, 46, 5); g.fillRect(x + 80, GROUND + 74, 30, 5); }
      for (const q of list) {
        const x = q.x - run;
        if (x < -120 || x > W + 120) continue;
        if (q.bird) pic(g, ctx.img('dino/bird.svg'), x, GROUND - (q.bird === 'low' ? 34 : 80) + Math.sin(clock * 10) * 3, 84, { a: Math.sin(clock * 12) * 0.08 }); else for (let i = 0; i < q.n; i++) pic(g, ctx.img('dino/cactus.svg'), x + (i - (q.n - 1) / 2) * 46, GROUND - 37, 52 - (i % 2) * 6);
      }
      const flag = goal - run + X;
      if (flag < W + 50) { g.fillStyle = '#12343B'; g.fillRect(flag, GROUND - 150, 7, 150); g.fillStyle = '#E8533F'; g.beginPath(); g.moveTo(flag + 7, GROUND - 150); g.lineTo(flag + 80, GROUND - 122); g.lineTo(flag + 7, GROUND - 94); g.fill(); }
      shadow(g, X, GROUND + 4, 40 + me.y * 0.08);
      if (!blink(me.safe, clock) || over) { if (me.low) pic(g, ctx.img('dino/duck.svg'), X + 8, GROUND - 28, 112); else pic(g, ctx.img(`dino/run-${me.y < 0 || Math.floor(clock * 10) % 2 ? 1 : 2}.svg`), X, GROUND - 46 + me.y, 98); }
      hearts(g, 40, 30, lives, 3);
      if (free) plate(g, 760, 8, 184, 44, `${Math.floor(run / 50)} 公尺`, { size: 25 }); else bar(g, 300, 18, 600, 24, run / goal, '#6CBF4B');
    },
  };
}
