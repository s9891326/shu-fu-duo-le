import { INK, pic, tile } from '../js/core/kit.js';
import { clock as timeBar, plate, shadow, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LOG = 104;
const BOTTOM = 636;
export const needs = () => ({ assets: ['timber/bg.svg', 'timber/me.svg'] });

export default function timber(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  const goal = free ? Infinity : rampInt(ctx.level, 35, 170);
  let cut = 0;
  let side = -1;
  let swing = 0;
  let drop = 0;
  let left = 1; // 時間條
  let chips = [];
  let dead = false;
  let over = false;
  let quiet = 0;
  // 每一節樹幹：-1 左邊有樹枝、1 右邊有、0 沒有。換邊一定留一節空檔
  const logs = [0, 0];
  const many = () => (free ? Math.min(0.86, 0.5 + cut / 400) : ramp(ctx.level, 0.5, 0.88));
  function grow() { while (logs.length < 9) { const last = logs.at(-1); logs.push(last ? (r() < 0.42 ? last : 0) : r() < many() ? r.pick([-1, 1]) : 0); } }
  grow();
  const drain = () => (free ? Math.min(0.52, 0.16 + cut * 0.0011) : ramp(ctx.level, 0.15, 0.36) + cut * 0.0004);
  ctx.say(`點左邊或右邊砍樹，樹枝掉到頭上就完了。${free ? '愈砍愈快。' : `砍 ${goal} 下。`}`);
  function chop(d) {
    if (over) return;
    side = d;
    swing = 1;
    if (logs[0] === d) return die(); // 站到樹枝底下
    logs.shift();
    grow();
    cut++;
    drop = 1;
    left = clamp(left + (free ? 0.05 : 0.055));
    chips.push({ x: 480, y: BOTTOM - LOG / 2, vx: -d * r.range(600, 800), vy: -260, a: 0, t: 0, b: 0 });
    ctx.audio.hit({ f: 700 + r.range(0, 300), q: 1.5, t: 0.08, gain: 0.8 }); ctx.audio.thud();
    ctx.fx.spray(480 + d * 60, BOTTOM - 50, 6, { kind: 'chip', color: ['#E0B27A', '#A9714B'], speed: 320, r: 7 });
    if (free) ctx.score(cut);
    ctx.setProgress(cut / goal);
    if (cut >= goal) { over = true; ctx.finish(`砍了 ${goal} 下，柴夠燒一個冬天。`); return undefined; }
    if (logs[0] === d) return die();
    return undefined;
  }
  function die() { dead = true; over = true; ctx.audio.boom(); ctx.fx.spray(480 + side * 170, 520, 16, { color: ['#FFCF33', '#fff'], speed: 300 }); ctx.fail(free ? '被樹枝打到頭了。' : `被樹枝打到頭了，砍了 ${cut} 下，還差 ${goal - cut} 下。`); }
  return {
    timed: true,
    css: 'pointer',
    keys: ['ArrowLeft', 'ArrowRight'],
    key: (c) => chop(c === 'ArrowLeft' ? -1 : 1),
    down: (p) => chop(p.x < W / 2 ? -1 : 1),
    bot() { if (over || quiet-- > 0) return null; quiet = free ? 7 : 5; const bad = logs[1] || logs[0]; const d = logs[0] ? -logs[0] : bad ? -bad : side; return { key: d < 0 ? 'ArrowLeft' : 'ArrowRight' }; },
    update(dt) {
      swing = Math.max(0, swing - dt * 7);
      drop = Math.max(0, drop - dt * 12);
      for (const c of chips) { c.t += dt; c.vy += 1500 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += dt * 9 * Math.sign(c.vx); }
      chips = chips.filter((c) => c.t < 1);
      if (over) return;
      left -= drain() * dt;
      if (left <= 0) { over = true; ctx.fail(free ? '手停太久，天黑了。' : `太慢了，天黑了。還差 ${goal - cut} 下。`); }
    },
    draw(g) {
      g.drawImage(ctx.img('timber/bg.svg'), 0, 0, W, H);
      shadow(g, 480, BOTTOM + 8, 120, 20);
      const log = (x, y, a = 0) => { g.save(); g.translate(x, y); g.rotate(a); tile(g, -62, -LOG / 2, 124, LOG, '#A9714B', { r: 6, line: 5, shine: false }); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(-50, -LOG / 2 + 4, 16, LOG - 8); g.strokeStyle = 'rgba(18,52,59,.35)'; g.lineWidth = 4; g.beginPath(); g.moveTo(10, -30); g.lineTo(10, 6); g.moveTo(34, -8); g.lineTo(34, 30); g.moveTo(-14, 14); g.lineTo(-14, 34); g.stroke(); g.restore(); };
      tile(g, 408, BOTTOM - 4, 144, 34, '#8A5A3A', { r: 8, line: 5, shine: false });
      logs.forEach((b, i) => {
        const y = BOTTOM - LOG / 2 - i * LOG - drop * LOG * 0.7;
        if (y < -LOG) return;
        if (b) {
          g.save(); g.translate(480 + b * 58, y); g.scale(b, 1);
          tile(g, -6, -17, 210, 34, '#8A5A3A', { r: 14, line: 5, shine: false });
          g.fillStyle = '#4C9C39'; g.strokeStyle = INK; g.lineWidth = 5;
          for (const [x, q, z] of [[150, -8, 40], [205, 4, 44], [178, 18, 32]]) { g.beginPath(); g.arc(x, q, z, 0, TAU); g.stroke(); }
          for (const [x, q, z] of [[150, -8, 40], [205, 4, 44], [178, 18, 32]]) { g.beginPath(); g.arc(x, q, z, 0, TAU); g.fill(); }
          g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(192, -14, 13, 0, TAU); g.fill();
          g.restore();
        }
        log(480, y);
      });
      for (const c of chips) log(c.x, c.y, c.a);
      const x = 480 + side * (188 - swing * 26);
      shadow(g, x, BOTTOM + 10, 66, 13);
      pic(g, ctx.img('timber/me.svg'), x, dead ? BOTTOM - 40 : BOTTOM - 92, 180, { flip: side < 0 ? 1 : -1, a: dead ? -side * 1.5 : -side * swing * 0.28 });
      timeBar(g, 300, 18, 360, left, 1);
      text(g, `${cut}`, 480, 92, { size: 72 });
      if (!free) plate(g, 420, 134, 120, 36, `目標 ${goal}`, { size: 20 });
      if (cut < 3) { text(g, '← 砍左邊', 170, 300, { size: 32 }); text(g, '砍右邊 →', 790, 300, { size: 32 }); }
    },
  };
}
