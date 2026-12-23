import { pic, tile } from '../js/core/kit.js';
import { Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const G = 1500;
const JUMP = 900;
export const needs = () => ({ assets: ['frog/frog.svg', 'frog/jump.svg'] });

export default function jumper(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  const many = free ? Infinity : rampInt(lv, 24, 54);
  // 高度往上是正的；第 0 片是地面
  let pads = [{ x: 480, h: 0, w: W * 1.2 }];
  let i = 1;
  let h = 0;
  const grow = (to) => { for (; i <= many && h < to; i++) {
    const lv = free ? Math.min(9, 1 + i / 12) : ctx.level; // 無限模式愈高愈難
    const wide = ramp(lv, 150, 96);
    h += r.range(ramp(lv, 95, 135), ramp(lv, 130, 185));
    const near = pads.at(-1);
    const x = i === 1 ? 480 : clamp(near.x + r.range(-280, 280), 90, W - 90);
    const kind = i === many ? 'end' : r() < lv * 0.045 ? 'move' : r() < lv * 0.04 ? 'weak' : r() < 0.08 ? 'spring' : '';
    pads.push({ x, x0: x, h, w: i === many ? 240 : wide, kind, k: r() * 7, t: 0 });
  } };
  grow(free ? 2000 : Infinity);
  const top = free ? Infinity : pads.at(-1).h;
  const me = { x: 480, h: 0, v: JUMP, dir: 1, best: 0 };
  let cam = 0;
  let lives = 3;
  let clock = 0;
  let over = false;
  const floats = new Floats();
  const px = (q, t = clock) => (q.kind === 'move' ? clamp(q.x0 + Math.sin(t * 1.6 + q.k) * 130, q.w / 2, W - q.w / 2) : q.x);
  ctx.say('青蛙會自己跳，你左右移動讓他踩到上面的荷葉，一路跳到最高。' + (free ? '上面沒有盡頭。' : ''));
  return {
    timed: true,
    css: 'ew-resize',
    keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'],
    bot() {
      if (over) return null;
      const list = pads.filter((q) => !q.gone).map((q) => { const s = me.v ** 2 + 2 * G * (me.h - q.h); if (s < 0) return null; const t = (me.v + Math.sqrt(s)) / G; const x = px(q, clock + t); return { q, x, ok: Math.abs(x - me.x) < 480 * t * 0.85 + q.w * 0.3 }; }).filter((o) => o?.ok).sort((a, b) => b.q.h - a.q.h);
      return { move: [list[0]?.x ?? 480, 400] };
    },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      const k = (c) => (ctx.keys.has(c) ? 1 : 0);
      const dir = Math.max(k('ArrowRight'), k('KeyD')) - Math.max(k('ArrowLeft'), k('KeyA'));
      const from = me.x;
      if (dir) me.x += dir * 480 * dt; else if (p.touch ? p.down : p.inside) me.x += clamp(p.x - me.x, -560 * dt, 560 * dt);
      me.x = clamp(me.x, 24, W - 24);
      if (Math.abs(me.x - from) > 0.5) me.dir = Math.sign(me.x - from);
      const old = me.h;
      me.v -= G * dt;
      me.h += me.v * dt;
      for (const q of pads) if (q.gone) q.t += dt;
      if (me.v < 0) {
        const q = pads.find((o) => !o.gone && old >= o.h && me.h <= o.h && Math.abs(px(o) - me.x) < o.w / 2 + 16);
        if (q) {
          me.h = q.h;
          if (q.kind === 'end') { over = true; ctx.setProgress(1); ctx.audio.coin(10); ctx.finish('跳到最高的地方了。'); return; }
          me.v = q.kind === 'spring' ? 1420 : JUMP;
          if (q.kind === 'spring') { ctx.audio.whoosh(); floats.add('彈！', me.x, H - 260 - (me.h - cam), '#FFCF33', 40); } else ctx.audio.tone({ f: 260, to: 520, t: 0.1, gain: 0.22, type: 'triangle' });
          if (q.kind === 'weak') { q.gone = true; ctx.audio.crumble(); }
        }
      }
      if (me.h > me.best) { me.best = me.h; ctx.setProgress(me.best / top); if (free) ctx.score(Math.floor(me.best / 50)); }
      cam = Math.max(cam, me.h - 260);
      if (free) { grow(cam + 2000); pads = pads.filter((q) => q.h > cam - 400); }
      if (me.h - cam < -190) {
        lives--;
        ctx.audio.hurt();
        if (!lives) { over = true; ctx.fail(free ? '掉下去了。' : `掉下去了，跳了 ${Math.round(me.best / 50)} 公尺，還差 ${Math.round((top - me.best) / 50)} 公尺。`); return; }
        // 從下面噴上來，讓他有機會再踩到
        me.v = 1300;
        const save = pads.filter((q) => !q.gone && q.h > cam && q.h < cam + 330).sort((a, b) => a.h - b.h)[0];
        if (save) me.x = clamp(px(save), 40, W - 40);
        floats.add('救你一次', 480, 420, '#fff', 44);
      }
    },
    draw(g) {
      const k = clamp(cam / Math.max(1, free ? 15000 : top - 400));
      const mix = (a, b) => a.map((v, i) => Math.round(v + (b[i] - v) * k)).join();
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, `rgb(${mix([120, 205, 235], [35, 40, 95])})`);
      sky.addColorStop(1, `rgb(${mix([214, 243, 230], [120, 110, 180])})`);
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      const y = (h) => H - 190 - (h - cam);
      g.fillStyle = 'rgba(255,255,255,.5)';
      for (let i = 0; i < 14; i++) { const cy = (((i * 137 + cam * 0.3) % 860) + 860) % 860 - 70; const cx = (i * 263) % 960; g.beginPath(); if (k > 0.55) g.arc(cx, cy, 3 + (i % 3), 0, TAU); else { g.ellipse(cx, cy, 70, 18, 0, 0, TAU); g.ellipse(cx - 14, cy - 14, 30, 20, 0, 0, TAU); } g.fill(); }
      for (const q of pads) {
        const at = y(q.h) + (q.gone ? q.t * q.t * 900 : 0);
        if (at > H + 60 || at < -60) continue;
        if (!q.h) { g.fillStyle = '#6CBF4B'; g.fillRect(0, at, W, 400); g.fillStyle = '#12343B'; g.fillRect(0, at - 3, W, 6); continue; }
        const x = px(q);
        tile(g, x - q.w / 2, at, q.w, 24, { end: '#FFCF33', move: '#5CC3E8', weak: '#C99A6B', spring: '#6CBF4B' }[q.kind] || '#6CBF4B', { r: 12 });
        if (q.kind === 'weak') { g.strokeStyle = '#12343B'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 8, at); g.lineTo(x + 4, at + 10); g.lineTo(x - 4, at + 16); g.lineTo(x + 6, at + 24); g.stroke(); }
        if (q.kind === 'spring') { g.strokeStyle = '#E8533F'; g.lineWidth = 6; g.beginPath(); for (let i = 0; i < 5; i++) g.lineTo(x + (i % 2 ? 14 : -14), at - i * 5); g.stroke(); }
        if (q.kind === 'end') { g.fillStyle = '#12343B'; g.fillRect(x + 80, at - 90, 6, 90); g.fillStyle = '#E8533F'; g.beginPath(); g.moveTo(x + 86, at - 90); g.lineTo(x + 140, at - 68); g.lineTo(x + 86, at - 46); g.fill(); }
      }
      pic(g, ctx.img(me.v > 120 ? 'frog/jump.svg' : 'frog/frog.svg'), me.x, y(me.h) - 26, 64, { a: clamp(me.v / 3000, -0.1, 0.3) * me.dir * 0.6 });
      hearts(g, 40, 30, lives, 3);
      plate(g, 740, 8, 204, 42, free ? `${Math.floor(me.best / 50)} 公尺` : `${Math.round(me.best / 50)} / ${Math.round(top / 50)} 公尺`, { size: 23 });
      floats.draw(g);
    },
  };
}
