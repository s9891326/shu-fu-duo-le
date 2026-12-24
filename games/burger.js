import { INK, tile } from '../js/core/kit.js';
import { Floats, plate, shadow, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

const STUFF = [['patty', '肉排'], ['cheese', '起司'], ['lettuce', '生菜'], ['tomato', '番茄'], ['onion', '洋蔥'], ['egg', '荷包蛋'], ['bacon', '培根'], ['pickle', '酸黃瓜']];
const FROM_HIDE = 3; // 第 4 關起單子看一下就收起來
export const needs = () => ({ assets: ['bg', 'top', 'bottom', ...STUFF.map((q) => q[0])].map((q) => `burger/${q}.svg`) });
const BASE = 590;
const CX = 400;
const BW = 250;
const TH = 33;

export default function burger(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const many = rampInt(lv, 2, 5);
  const floats = new Floats();
  const swingW = ramp(lv, 90, 190);
  const pace = ramp(lv, 1.7, 3.1);
  const room = ramp(lv, 74, 46);
  let done = 0;
  let order;
  let stack;
  let held = null; // { k, t } 吊著晃
  let fall = null;
  let lost = [];
  let peek = 0;
  let serve = 0;
  let clock = 0;
  let tip = false;
  let over = false;
  function next() {
    const n = rampInt(lv, 3, 9);
    order = [];
    while (order.length < n) { const k = r.int(0, 7); if (order.at(-1) !== k) order.push(k); }
    stack = [{ k: 'bottom', x: CX }];
    peek = lv < FROM_HIDE ? Infinity : 1.6 + n * 0.75;
  }
  next();
  ctx.say(lv < FROM_HIDE ? '照單子由下往上疊。先選材料，晃到中間再點一下放下去。' : '單子看一下就會收起來，記好再疊。忘記了按提示可以再看。');
  const bin = (i) => [12 + i * 117, 626, 113, 88];
  const topY = () => BASE - stack.length * TH;
  const hang = () => CX + Math.sin(held.t * pace) * swingW;
  const seen = () => peek > 0;
  const want = () => order[stack.length - 1];
  function release() {
    fall = { k: held.k, x: hang(), y: 120, vy: 0 };
    held = null;
    ctx.audio.whoosh();
  }
  return {
    css: 'pointer',
    down(p) {
      if (over || serve || fall) return;
      if (p.y > 610) {
        const i = clamp(Math.floor((p.x - 12) / 117), 0, 7);
        tip = false;
        if (i !== want()) { ctx.audio.thud(); ctx.say(`單子上這一層不是${STUFF[i][1]}。`); floats.add('不是這個', p.x, 590, '#FF9A8A', 28); return; }
        held = { k: i, t: r.range(0, 6) };
        ctx.audio.pluck();
      } else if (held) release();
    },
    hint() { if (over) return; if (peek < 3) peek = 3; tip = true; ctx.say(`下一層是${STUFF[want()]?.[1] || '麵包'}。`); },
    bot() {
      if (over || serve || fall) return null;
      if (!held) { const [x, y, w] = bin(want()); return { tap: [x + w / 2, y + 40] }; }
      return Math.abs(hang() - stack.at(-1).x) < 16 ? { tap: [CX, 300] } : null;
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      peek = Math.max(0, peek - dt);
      if (held) held.t += dt;
      for (const q of lost) { q.vy += 1500 * dt; q.y += q.vy * dt; q.x += q.vx * dt; q.a += q.va * dt; }
      lost = lost.filter((q) => q.y < 800);
      if (fall) {
        fall.vy += 2400 * dt; fall.y += fall.vy * dt;
        if (fall.y >= topY()) {
          const under = stack.at(-1);
          const off = fall.x - under.x;
          if (Math.abs(off) > room || Math.abs(fall.x - CX) > 100) { lost.push({ k: fall.k, x: fall.x, y: fall.y, vx: Math.sign(off) * 220, vy: -240, a: 0, va: Math.sign(off) * 4 }); ctx.audio.hurt(); ctx.say('滑下去了，再拿一片。'); } else {
            stack.push({ k: fall.k, x: fall.x });
            ctx.audio.thud(); ctx.audio.tone({ f: 330 + stack.length * 40, t: 0.12, type: 'triangle', gain: 0.25 });
            if (Math.abs(off) < 12) { floats.add('剛剛好', CX, topY() - 40, '#FFCF33', 30); ctx.fx.sparkle(CX, topY(), 4, 80); }
            ctx.setProgress((done + (stack.length - 1) / order.length) / many);
            if (stack.length > order.length) { serve = 1.9; ctx.audio.step(); }
          }
          fall = null;
        }
      }
      if (serve) {
        serve -= dt;
        if (serve <= 0) { serve = 0; done++; if (done >= many) { over = true; ctx.finish(`${many} 份漢堡全部出餐。`); serve = 0.9; } else { next(); ctx.say('下一份來了。'); } }
        if (over) serve = 0.9;
      }
    },
    draw(g) {
      g.drawImage(ctx.img('burger/bg.svg'), 0, 0, W, H);
      const art = (k, x, y, w = BW) => { const im = ctx.img(`burger/${typeof k === 'string' ? k : STUFF[k][0]}.svg`); const h = (w * im.h) / im.w; g.drawImage(im, x - w / 2, y - h, w, h); };
      const slide = serve && serve < 0.7 && !over ? (0.7 - serve) ** 2 * 1700 : 0;
      g.save(); g.translate(-slide, 0);
      shadow(g, CX, BASE + 4, 150, 16);
      tile(g, CX - 160, BASE - 8, 320, 18, '#F4FAFA', { r: 9, shine: false });
      stack.forEach((q, i) => art(q.k, q.x, BASE - i * TH + 2));
      if (serve) art('top', stack.at(-1).x, BASE - stack.length * TH + 8 - clamp((serve - 1.5) * 2.5) * 300);
      g.restore();
      if (held) { const x = hang(); g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(CX, 0); g.lineTo(x, 84); g.stroke(); art(held.k, x, 140); g.setLineDash([6, 10]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.moveTo(x, 150); g.lineTo(x, topY() - 14); g.stroke(); g.setLineDash([]); }
      if (fall) art(fall.k, fall.x, fall.y);
      for (const q of lost) { g.save(); g.translate(q.x, q.y); g.rotate(q.a); art(q.k, 0, 20); g.restore(); }
      // 單子
      const n = order.length;
      tile(g, 690, 24, 250, 70 + n * 46, '#FFFDF2', { r: 10, shine: false });
      text(g, '單子', 815, 52, { size: 26, fill: INK, line: null });
      for (let i = 0; i < n; i++) {
        const y = 82 + (n - 1 - i) * 46;
        const ok = i < stack.length - 1;
        if (ok || seen()) { g.globalAlpha = ok ? 0.45 : 1; art(order[i], 762, y + 34, 118); text(g, STUFF[order[i]][1], 830, y + 18, { size: 22, align: 'left', fill: INK, line: null }); g.globalAlpha = 1; } else text(g, '？', 790, y + 18, { size: 28, fill: '#8FA3A8', line: null });
        if (ok) text(g, '✓', 922, y + 18, { size: 24, fill: '#2F9A4A', line: null });
      }
      STUFF.forEach((q, i) => { const [x, y, w, h] = bin(i); tile(g, x, y, w, h, tip && i === want() ? (Math.sin(clock * 9) > 0 ? '#FFCF33' : '#FFE9A0') : held?.k === i ? '#FFE27A' : '#fff', { r: 14, shine: false }); art(i, x + w / 2, y + 48, 98); text(g, q[1], x + w / 2, y + 68, { size: 20, fill: INK, line: null }); });
      plate(g, 12, 12, 150, 44, `第 ${Math.min(many, done + 1)} / ${many} 份`, { size: 22 });
      floats.draw(g);
    },
  };
}
