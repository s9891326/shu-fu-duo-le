import { Scene } from '../js/core/scene.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { clamp, W, H } from '../js/core/util.js';

// goal：要合出第幾種水果；wide：罐子多寬
const LEVELS = [
  { goal: 7, wide: 430 }, { goal: 7, wide: 350 }, { goal: 8, wide: 430 }, { goal: 8, wide: 350 }, { goal: 9, wide: 420 },
  { goal: 9, wide: 380 }, { goal: 10, wide: 520 }, { goal: 10, wide: 490 }, { goal: 10, wide: 470 }, { goal: 10, wide: 450 },
];
// 西瓜之後的只有無限模式合得到
const RAD = [0, 17, 23, 30, 38, 47, 57, 67, 78, 90, 104, 118, 132];
const NAMES = ['', '藍莓', '櫻桃', '草莓', '葡萄', '橘子', '蘋果', '水蜜桃', '鳳梨', '哈密瓜', '西瓜', '榴槤', '波羅蜜'];
const TOP_KIND = RAD.length - 1;
const FLOOR = 684;
const LINE = 176; // 堆超過這條線太久就輸
const TOP = 104;
const G = 1900;
const STEP = 1 / 120;

export const needs = (lv, free) => ({ assets: ['merge/bg.svg', ...Array.from({ length: free ? TOP_KIND : 10 }, (_, i) => `merge/m-${i + 1}.svg`)] });

export default function merge(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  const { goal, wide } = free ? { goal: Infinity, wide: 440 } : LEVELS[ctx.level];
  const last = free ? TOP_KIND : goal; // 上面那排畫到第幾種
  const L = 480 - wide / 2;
  const R = 480 + wide / 2;
  const balls = [];
  const floats = new Floats();
  let next = r.int(1, 3);
  let now = r.int(1, 3);
  let x = 480;
  let cool = 0;
  let danger = 0;
  let best = 1;
  let score = 0;
  let chain = 0;
  let since = 9;
  let over = false;
  let clock = 0;
  let left = 0;
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('merge/bg.svg'), 0, 0, W, H));
  ctx.say(free ? '沒有終點，看看最大能合到哪一種。西瓜後面還有更大的，連著合分數更高。' : `兩顆一樣的碰在一起會變大，合出${NAMES[goal]}就過關。別堆超過紅線。`);
  const fit = (v, k) => clamp(v, L + RAD[k] + 2, R - RAD[k] - 2);

  function drop() {
    if (over || cool > 0) return;
    const px = fit(x, now);
    balls.push({ k: now, x: px, y: TOP, px, py: TOP - 3, a: 0, age: 0, pop: 0 });
    now = next;
    next = r.int(1, clamp(best - 1, 3, 5));
    cool = 0.5;
    ctx.audio.hit({ f: 600, q: 0.8, t: 0.1, gain: 0.3 });
  }
  // 兩顆最大的碰在一起就一起消失，讓出位置繼續玩
  function vanish(a, b) {
    balls.splice(balls.indexOf(a), 1);
    balls.splice(balls.indexOf(b), 1);
    score += 500;
    ctx.score(score);
    ctx.audio.boom();
    ctx.fx.sparkle((a.x + b.x) / 2, (a.y + b.y) / 2, 16, 140);
    floats.add('波羅蜜爆炸 +500', 480, (a.y + b.y) / 2, '#FFCF33', 46);
  }
  function join(a, b) {
    const k = a.k + 1;
    balls.splice(balls.indexOf(b), 1);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    Object.assign(a, { k, x: mx, y: my, px: mx, py: my + 1.5, pop: 1 });
    chain = since < 0.9 ? chain + 1 : 1;
    since = 0;
    if (free) { score += ((k * (k + 1)) / 2) * chain; ctx.score(score); }
    ctx.audio.pop();
    ctx.audio.tone({ f: 300 + k * 60, to: 500 + k * 90, t: 0.13, gain: 0.22, type: 'triangle' });
    ctx.fx.spray(mx, my, 6 + k * 2, { color: ['#fff', '#FFCF33', '#F2789F'], speed: 160 + k * 24, r: 4 + k * 0.6 });
    ctx.fx.add({ x: mx, y: my, r: RAD[k], life: 0.35, kind: 'ring', color: '#fff' });
    if (chain > 1) floats.add(`連合 ${chain} 次`, clamp(mx, 330, 630), my - RAD[k] - 10, '#FFCF33', 28 + chain * 5);
    if (chain >= 4) ctx.event('chain');
    if (k > best) {
      best = k;
      ctx.setProgress((best - 1) / (goal - 1));
      if (k > 3) floats.add(`${NAMES[k]}！`, clamp(mx, 330, 630), my - 40, '#fff', 44);
    }
    if (k >= goal && !over) { over = true; ctx.fx.sparkle(mx, my, 12, 100); ctx.finish(`合出${NAMES[k]}了，好大一顆。`); }
  }

  function step() {
    for (const b of balls) {
      const vx = (b.x - b.px) * 0.995;
      const vy = (b.y - b.py) * 0.999;
      b.px = b.x;
      b.py = b.y;
      b.x += clamp(vx, -9, 9);
      b.y += clamp(vy, -9, 9) + G * STEP * STEP;
      b.a += vx / RAD[b.k];
    }
    for (let n = 0; n < 5; n++) {
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j];
          const need = RAD[a.k] + RAD[b.k];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (Math.abs(dx) > need || Math.abs(dy) > need) continue;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d >= need) continue;
          if (a.k === b.k && !over && a.k <= last) { if (a.k < TOP_KIND) join(a, b); else vanish(a, b); return; }
          const ma = RAD[a.k] ** 2;
          const mb = RAD[b.k] ** 2;
          const push = (need - d) * 0.8;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push * (mb / (ma + mb));
          a.y -= ny * push * (mb / (ma + mb));
          b.x += nx * push * (ma / (ma + mb));
          b.y += ny * push * (ma / (ma + mb));
          a.hit = b.hit = true;
        }
      }
      for (const b of balls) {
        const s = RAD[b.k];
        if (b.x < L + s) b.x = L + s;
        if (b.x > R - s) b.x = R - s;
        if (b.y > FLOOR - s) { b.y = FLOOR - s; b.hit = true; b.px += (b.x - b.px) * 0.06; }
      }
    }
  }

  return {
    get state() { return { balls, now, next, cool, over, L, R, RAD, FLOOR }; },
    css: 'pointer',
    keys: ['Space', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
    key(code) { if (code === 'Space' || code === 'ArrowDown') drop(); },
    move(p) { x = p.x; },
    down(p) { x = p.x; },
    up(p) { x = p.x; drop(); },
    update(dt) {
      clock += dt;
      since += dt;
      floats.update(dt);
      const go = Number(ctx.keys.has('ArrowRight')) - Number(ctx.keys.has('ArrowLeft'));
      x = clamp(x + go * dt * 420, L, R);
      cool = Math.max(0, cool - dt);
      left += dt;
      for (; left >= STEP; left -= STEP) step();
      let high = false;
      for (const b of balls) {
        b.age += dt;
        b.pop = Math.max(0, b.pop - dt * 4);
        if (b.age > 1.2 && b.y - RAD[b.k] < LINE) high = true;
      }
      if (over) return;
      const before = danger;
      danger = high ? danger + dt : Math.max(0, danger - dt * 2);
      if (danger && Math.floor(before * 3) !== Math.floor(danger * 3)) ctx.audio.hit({ f: 1800, q: 4, t: 0.05, gain: 0.35 });
      if (danger > 2.4) { over = true; ctx.fail(free ? `滿出來了，最大合到${NAMES[best]}。` : `滿出來了，最大合到${NAMES[best]}，目標是${NAMES[goal]}。`); }
    },
    draw(g) {
      scene.draw(g);
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.beginPath();
      g.roundRect(L - 6, LINE - 40, wide + 12, FLOOR - LINE + 46, 18);
      g.fill();
      g.strokeStyle = danger ? '#E8533F' : 'rgba(232,83,63,.55)';
      g.lineWidth = danger ? 6 + Math.sin(clock * 20) * 2 : 4;
      g.setLineDash([14, 10]);
      g.beginPath();
      g.moveTo(L, LINE);
      g.lineTo(R, LINE);
      g.stroke();
      g.setLineDash([]);
      if (!over) {
        const px = fit(x, now);
        g.strokeStyle = 'rgba(18,52,59,.25)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(px, TOP + RAD[now]);
        g.lineTo(px, FLOOR);
        g.stroke();
        if (cool < 0.25) fruit(g, now, px, TOP, 0, 1);
      }
      for (const b of balls) fruit(g, b.k, b.x, b.y, b.a, 1 + Math.sin(b.pop * Math.PI) * 0.12);
      // 玻璃罐
      g.strokeStyle = '#12343B';
      g.lineWidth = 7;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(L - 4, LINE - 40);
      g.lineTo(L - 4, FLOOR + 4);
      g.lineTo(R + 4, FLOOR + 4);
      g.lineTo(R + 4, LINE - 40);
      g.stroke();
      // 下一顆、目標
      plate(g, 60, 90, 130, 150, '', { fill: '#FFF3D1' });
      text(g, '下一顆', 125, 116, { size: 24, fill: '#12343B', line: null });
      fruit(g, next, 125, 184, 0, Math.min(1, 40 / RAD[next]));
      plate(g, 770, 90, 130, 170, '', { fill: '#FFF3D1' });
      text(g, free ? '最大' : '目標', 835, 116, { size: 24, fill: '#12343B', line: null });
      fruit(g, free ? best : goal, 835, 192, 0, 50 / RAD[free ? best : goal]);
      if (free) plate(g, 770, 276, 130, 48, `${score} 分`, { fill: '#FFCF33', size: 23 });
      // 合成順序
      for (let k = 1; k <= last; k++) {
        g.globalAlpha = k <= best ? 1 : 0.4;
        fruit(g, k, 266 + (k - 1) * (428 / (last - 1)), 34, 0, (free ? 17 : 20) / RAD[k]);
      }
      g.globalAlpha = 1;
      floats.draw(g);
    },
  };

  function fruit(g, k, px, py, a, s) {
    const d = RAD[k] * s * (140 / 66);
    g.save();
    g.translate(px, py);
    g.rotate(a);
    g.drawImage(ctx.img(`merge/m-${k}.svg`), -d / 2, -d / 2, d, d);
    g.restore();
  }
}
