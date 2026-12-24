import { INK, near, pic } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const [X0, X1, Y0, Y1] = [90, 870, 190, 560]; // 冰淇淋能去的範圍
const GRAB = 50; // 手掌離冰淇淋多近算抓到
const TEASE = 128; // 差一點點抓到的距離
const SLEEVE = ['#5CC3E8', '#F2789F', '#4A5A78', '#6CBF4B'];
const VENDOR = [480, 104];
const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
export const needs = () => ({ assets: ['bg', 'cone', 'rod', 'vendor', 'kid-1', 'kid-2', ...[1, 2, 3, 4].map((i) => `hand-${i}`)].map((q) => `icecream/${q}.svg`) });

export default function icecream(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 10, 56);
  const floats = new Floats();
  let score = 0;
  let lives = LIVES;
  let mood = 0.8; // 客人的耐心
  let clock = 0;
  let over = false;
  let safe = 0;
  let row = 0;
  let quiet = 0;
  const hard = () => (free ? Math.min(13, score / 6) : lv);
  const many = () => Math.min(4, 1 + Math.floor((hard() + 1) / 3));
  const cone = { x: 480, y: 380, tx: 480, ty: 380, vx: 0, vy: 0 };
  const hands = [];
  ctx.say('把冰淇淋移到客人面前逗他，手伸過來的時候再閃開。差一點點才最好笑。');

  function hire() {
    const i = hands.length;
    hands.push({ i, base: 480, x: 480, y: 800, mode: 'idle', t: r.range(0.5, 1.2) + i * 0.4, near: 999 });
    hands.forEach((h, k) => { h.base = (W * (k + 1)) / (hands.length + 1); });
  }
  const rest = (h) => [h.base + clamp(cone.x - h.base, -150, 150) * 0.5, 610 + Math.sin(clock * 3 + h.i * 2) * 10];
  function lose(words) {
    lives--;
    row = 0;
    safe = 1.6;
    mood = 0.7;
    ctx.audio.hurt();
    floats.add(words, 480, 330, '#FF9A8A', 46);
    if (!lives) { over = true; ctx.fail(free ? '冰淇淋全被拿走了，收攤。' : '冰淇淋全被拿走了。看到手發抖，就準備閃。'); }
  }
  // 離手一路伸過去的線有多近
  const gapTo = (h, x, y) => { const [dx, dy] = [h.to[0] - h.from[0], h.to[1] - h.from[1]]; const k = clamp(((x - h.from[0]) * dx + (y - h.from[1]) * dy) / (dx * dx + dy * dy)); return Math.hypot(h.from[0] + dx * k - x, h.from[1] + dy * k - y); };
  return {
    timed: true,
    css: 'none',
    keys: Object.keys(KEYS),
    down(p) { cone.tx = p.x; cone.ty = p.y; },
    move(p) { cone.tx = p.x; cone.ty = p.y; },
    bot() {
      if (over) return null;
      const risky = hands.filter((h) => h.mode === 'aim' || h.mode === 'go');
      const go = risky.filter((h) => h.mode === 'go' && !h.fake);
      if (!go.length) return { move: [480 + Math.sin(clock * 0.7) * 60, risky.length ? 400 : 430] };
      let best = [-1e9, cone.x, cone.y];
      for (let a = 0; a < 24; a++) for (const d of [0, 60, 105, 150]) {
        const [x, y] = [clamp(cone.x + Math.cos((a / 24) * TAU) * d, X0, X1), clamp(cone.y + Math.sin((a / 24) * TAU) * d, Y0, Y1)];
        const g = Math.min(...go.map((h) => gapTo(h, x, y)));
        const v = Math.min(g, 92) * 10 - d;
        if (v > best[0]) best = [v, x, y];
      }
      return { move: [best[1], best[2]] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      safe = Math.max(0, safe - dt);
      while (hands.length < many()) hire();
      const h = hard();
      for (const [c, [x, y]] of Object.entries(KEYS)) if (ctx.keys.has(c)) { cone.tx = clamp(cone.x + x * 60, X0, X1); cone.ty = clamp(cone.y + y * 60, Y0, Y1); }
      const [tx, ty] = [clamp(cone.tx, X0, X1), clamp(cone.ty, Y0, Y1)];
      const d = Math.hypot(tx - cone.x, ty - cone.y);
      const go = Math.min(d, Math.min(1050, d * 16) * dt);
      const [ox, oy] = [cone.x, cone.y];
      if (d > 0.5) { cone.x += ((tx - cone.x) / d) * go; cone.y += ((ty - cone.y) / d) * go; }
      cone.vx = lerp(cone.vx, (cone.x - ox) / dt, 0.3);
      cone.vy = lerp(cone.vy, (cone.y - oy) / dt, 0.3);
      quiet = cone.y < 285 ? quiet + dt : 0;
      mood -= dt * ramp(Math.min(9, h), 0.045, 0.085) * (quiet > 0.6 ? 2.6 : 1);
      if (mood <= 0) { lose('客人等到不耐煩了'); if (over) return; }
      for (const q of hands) {
        q.t -= dt;
        const [rx, ry] = rest(q);
        if (q.mode === 'idle') {
          q.x = near(q.x, rx, 420 * dt);
          q.y = near(q.y, ry, 520 * dt);
          if (q.t <= 0 && !safe && Math.abs(q.y - ry) < 30 && hands.filter((k) => k.mode === 'aim').length < (h > 7 ? 2 : 1)) { q.mode = 'aim'; q.t = q.wait = ramp(Math.min(9, h), 0.72, 0.36) * r.range(0.8, 1.2); }
        } else if (q.mode === 'aim') {
          q.x = near(q.x, rx, 120 * dt);
          if (q.t <= 0) {
            q.mode = 'go';
            q.k = 0;
            q.near = 999;
            q.fake = h >= 4 && r() < 0.2;
            q.from = [q.x, q.y];
            const lead = ramp(Math.min(9, h), 0.02, 0.11);
            q.to = [clamp(cone.x + cone.vx * lead, 60, 900), clamp(cone.y + cone.vy * lead, 170, 590)];
            q.long = Math.max(0.17, Math.hypot(q.to[0] - q.x, q.to[1] - q.y) / ramp(Math.min(9, h), 820, 1450));
            ctx.audio.whoosh();
          }
        } else if (q.mode === 'go') {
          q.k += dt / q.long;
          const end = q.fake ? 0.45 : 1;
          const k = Math.min(end, q.k);
          q.x = lerp(q.from[0], q.to[0], k);
          q.y = lerp(q.from[1], q.to[1], k);
          const gap = Math.hypot(q.x - cone.x, q.y - cone.y);
          q.near = Math.min(q.near, gap);
          if (gap < GRAB && !safe) {
            q.mode = 'back';
            q.t = 1.2;
            q.got = true;
            lose('被拿走了！');
            if (over) return;
          } else if (q.k >= end + 0.25) {
            q.mode = q.fake ? 'aim' : 'back';
            if (q.fake) { q.t = q.wait = 0.24; q.x = q.to[0] * 0.45 + q.from[0] * 0.55; } else {
              q.t = r.range(0.4, 1) / (1 + h * 0.06);
              if (q.near < TEASE) {
                const great = q.near < 82;
                const n = great ? 2 : 1;
                score += n;
                row++;
                mood = Math.min(1, mood + 0.16 * n);
                if (row === 10) ctx.event('teaser');
                ctx.audio.coin(Math.min(12, row));
                floats.add(great ? '差一點點！+2' : '逗到了 +1', cone.x, cone.y - 110, great ? '#FFCF33' : '#fff', great ? 42 : 34);
                ctx.fx.sparkle(q.x, q.y, great ? 6 : 2, 50);
                if (free) ctx.score(score);
                else ctx.setProgress(score / goal);
                if (score >= goal) { over = true; ctx.finish('全場笑翻，客人說明天還要來被騙。'); return; }
              } else floats.add('太遠了', q.x, q.y - 60, '#fff', 26);
            }
          }
        } else {
          q.x = near(q.x, rx, 700 * dt);
          q.y = near(q.y, ry, 700 * dt);
          if (q.t <= 0 && Math.abs(q.y - ry) < 40) { q.mode = 'idle'; q.got = false; q.t = r.range(0.25, 1.1) / (1 + h * 0.09); }
        }
      }
    },
    draw(g) {
      g.drawImage(ctx.img('icecream/bg.svg'), 0, 0, W, H);
      pic(g, ctx.img('icecream/vendor.svg'), VENDOR[0], VENDOR[1] + Math.sin(clock * 6) * 3, 190);
      // 長棒：從老闆手上接到甜筒
      const [vx, vy] = [VENDOR[0] + 70, VENDOR[1] + 60];
      const a = Math.atan2(cone.y + 40 - vy, cone.x - vx);
      const len = Math.hypot(cone.x - vx, cone.y + 40 - vy);
      g.save();
      g.translate(vx, vy);
      g.rotate(a - Math.PI / 2);
      g.scale(1, -1);
      g.drawImage(ctx.img('icecream/rod.svg'), -20, -len, 40, len + 30);
      g.restore();
      const lean = clamp(cone.vx / 1600, -0.5, 0.5);
      if (!hands.some((h) => h.got) || safe < 0.5) pic(g, ctx.img('icecream/cone.svg'), cone.x + lean * 20, cone.y + 32, 100, { a: lean });
      for (const h of hands) hand(g, h);
      hearts(g, 40, 34, lives, LIVES);
      pic(g, ctx.img(`icecream/kid-${mood > 0.35 ? 1 : 2}.svg`), 66, 664, 96);
      bar(g, 122, 660, 220, 26, mood, mood < 0.35 ? '#E8533F' : '#6CBF4B');
      text(g, '客人的耐心', 232, 640, { size: 22 });
      plate(g, 740, 14, 190, 46, free ? `逗到 ${score} 次` : `${score} / ${goal}`, { size: 26, fill: '#FFCF33' });
      if (quiet > 0.9) text(g, '離太遠了，靠近一點', 480, 300, { size: 30 });
      floats.draw(g);
    },
  };
  function hand(g, h) {
    const shake = h.mode === 'aim' ? Math.sin(clock * 60) * 5 : 0;
    const [bx, by] = [h.base, 900];
    const a = Math.atan2(h.y - by, h.x - bx) + Math.PI / 2;
    g.save();
    g.translate(h.x + shake, h.y);
    g.rotate(a);
    // 袖子接到畫面外
    g.fillStyle = SLEEVE[h.i];
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.beginPath();
    g.rect(-38, 330, 76, 500);
    g.fill();
    g.stroke();
    g.drawImage(ctx.img(`icecream/hand-${h.i + 1}.svg`), -65, -70, 130, 420);
    if (h.got && !over) g.drawImage(ctx.img('icecream/cone.svg'), -40, -120, 80, 136);
    g.restore();
    if (h.mode === 'aim') text(g, '！', h.x, h.y - 98, { size: 46 + (1 - h.t / h.wait) * 24, fill: '#FFCF33' });
  }
}
