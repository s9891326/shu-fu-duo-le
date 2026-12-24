import { disc, INK, pic } from '../js/core/kit.js';
import { Floats, hearts, plate, shadow } from '../js/core/hud.js';
import { ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const [CX, CY, R] = [480, 262, 138];
const NEAR = 0.17; // 兩把刀至少要差多少角度
export const needs = () => ({ assets: ['knife/bg.svg', 'knife/knife.svg'] });

export default function knife(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const stages = free ? Infinity : rampInt(lv, 4, 8);
  const floats = new Floats();
  let stage = 0;
  let a = 0;
  let clock = 0;
  let plan; // 轉法
  let left;
  let stuck; // 刀在木盤上的角度
  let fruit;
  let fly = null;
  let loose = [];
  let lives = 3;
  let score = 0;
  let broken = 0;
  let shake = 0;
  let over = false;
  let quiet = 0;
  const hard = () => (free ? Math.min(12, stage * 0.8) : lv);
  const gap = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
  function next() {
    const h = hard();
    left = Math.min(9, Math.round(5 + h * 0.36 + r.range(0, 1.6)));
    const v = ramp(Math.min(9, h), 2, 3.1) + Math.max(0, h - 9) * 0.2;
    plan = { v: v * r.pick([1, -1]), wave: h > 1 ? r.range(0.2, Math.min(1.1, h * 0.14)) : 0, f: r.range(0.7, 1.5), flip: h > 4 && r() < 0.55, k: r.range(0, 6) };
    stuck = [];
    const pre = Math.min(3, Math.round(r.range(0, h * 0.36)));
    while (stuck.length < pre) { const q = r.range(0, TAU); if (stuck.every((o) => gap(o, q) > 0.5)) stuck.push(q); }
    fruit = [];
    for (let i = 0; i < 2; i++) { const q = r.range(0, TAU); if (stuck.every((o) => gap(o, q) > 0.35) && fruit.every((o) => gap(o, q) > 0.5)) fruit.push(q); }
  }
  next();
  // 轉速：忽快忽慢，後面的關卡還會反轉
  const spin = (t) => plan.v * (1 + plan.wave * Math.sin(t * plan.f * 2 + plan.k)) * (plan.flip ? Math.sign(Math.sin(t * 0.9 + plan.k)) * Math.min(1, Math.abs(Math.sin(t * 0.9 + plan.k)) * 3) : 1);
  ctx.say(`點一下丟一把飛刀，插滿木盤就換下一塊。不要丟到別的刀！${free ? '' : `一共 ${stages} 塊。`}`);
  function toss() { if (over || fly || broken || !left) return; fly = { y: 640 }; left--; ctx.audio.whoosh(); }
  return {
    timed: true,
    css: 'pointer',
    keys: ['Space'],
    key: toss,
    down: toss,
    bot() {
      if (over || fly || broken || quiet-- > 0) return null;
      let [x, t] = [a, clock];
      for (let k = 0; k < 5; k++) { x += spin(t) / 60; t += 1 / 60; }
      const slack = free && stage > 16 ? -0.1 : 0.05;
      if (stuck.some((q) => gap(q + x, Math.PI / 2) < NEAR + slack)) return null;
      quiet = 5;
      return { key: 'Space' };
    },
    update(dt) {
      clock += dt;
      shake = Math.max(0, shake - dt * 6);
      floats.update(dt);
      for (const q of loose) { q.t += dt; q.vy += 1600 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt; }
      loose = loose.filter((q) => q.t < 1.4);
      if (over) return;
      a += spin(clock) * dt;
      if (broken) { broken -= dt; if (broken <= 0) { broken = 0; next(); } return; }
      if (!fly) return;
      fly.y -= 3000 * dt;
      if (fly.y > CY + R + 44) return;
      const at = Math.PI / 2 - a; // 木盤正下方
      fly = null;
      if (stuck.some((q) => gap(q, at) < NEAR)) {
        lives--; left++;
        loose.push({ x: CX, y: CY + R + 60, vx: r.range(-200, 200), vy: -260, a: 0, va: 14, t: 0, k: 'knife' });
        ctx.audio.hit({ f: 3800, q: 8, t: 0.18, gain: 0.9 }); ctx.audio.hurt(); floats.add('鏘！', CX, 480, '#FF9A8A', 44);
        if (!lives) { over = true; ctx.fail(free ? '刀子撞刀子了。' : `刀子撞刀子了，還有 ${stages - stage} 塊木盤。`); }
        return;
      }
      stuck.push(at); shake = 1; score++;
      ctx.audio.hit({ f: 380, q: 1.4, t: 0.09, gain: 0.9 }); ctx.audio.thud();
      ctx.fx.spray(CX, CY + R, 5, { kind: 'chip', color: ['#C98B4E', '#FFE3B0'], speed: 200 });
      const f = fruit.findIndex((q) => gap(q, at) < 0.19);
      if (f >= 0) { fruit.splice(f, 1); score += 2; ctx.audio.coin(7); floats.add(free ? '+2' : '切到蘋果', CX, CY + R + 60, '#FFCF33', 34); for (const k of [-1, 1]) loose.push({ x: CX, y: CY + R + 10, vx: k * 190, vy: -300, a: 0, va: k * 6, t: 0, k: 'fruit', s: k }); }
      if (free) ctx.score(score);
      if (left) return;
      stage++; broken = 0.9;
      ctx.audio.boom(); ctx.audio.step(); ctx.setProgress(stage / stages);
      for (const q of stuck) loose.push({ x: CX + Math.cos(q + a) * R, y: CY + Math.sin(q + a) * R, vx: Math.cos(q + a) * 330, vy: Math.sin(q + a) * 330 - 200, a: q + a - Math.PI / 2, va: r.range(-9, 9), t: 0, k: 'knife' });
      for (let k = 0; k < 5; k++) loose.push({ x: CX, y: CY, vx: Math.cos(k * 1.26 + a) * 260, vy: Math.sin(k * 1.26 + a) * 260 - 160, a: k * 1.26 + a, va: r.range(-5, 5), t: 0, k: 'wood' });
      if (stage >= stages) { over = true; ctx.finish(lives === 3 ? '每一刀都穩，一次都沒撞。' : '木盤全部劈開了。'); }
    },
    draw(g) {
      g.drawImage(ctx.img('knife/bg.svg'), 0, 0, W, H);
      const im = ctx.img('knife/knife.svg');
      if (!broken && !(over && stage >= stages)) {
        shadow(g, CX, CY + R + 150, 130, 18);
        g.save(); g.translate(CX, CY - shake * 7); g.rotate(a);
        for (const q of stuck) { g.save(); g.rotate(q - Math.PI / 2); g.drawImage(im, -15, R - 34, 30, 112); g.restore(); }
        for (const q of fruit) { g.save(); g.rotate(q); disc(g, R + 17, 0, 19, '#E8533F'); g.strokeStyle = '#4C9C39'; g.lineWidth = 5; g.beginPath(); g.moveTo(R + 34, 0); g.lineTo(R + 46, -5); g.stroke(); g.restore(); }
        disc(g, 0, 0, R, '#A9714B', { line: 6, shine: false });
        for (const [z, c] of [[0.86, '#E9BE86'], [0.62, '#D9A768'], [0.4, '#E9BE86'], [0.17, '#C98B4E']]) disc(g, 0, 0, R * z, c, { line: 0, shine: false });
        g.strokeStyle = 'rgba(18,52,59,.25)'; g.lineWidth = 4; for (const k of [0.4, 2.3, 4.1]) { g.beginPath(); g.moveTo(Math.cos(k) * 40, Math.sin(k) * 40); g.lineTo(Math.cos(k) * R * 0.84, Math.sin(k) * R * 0.84); g.stroke(); }
        g.restore();
      }
      for (const q of loose) {
        g.save(); g.translate(q.x, q.y); g.rotate(q.a);
        if (q.k === 'knife') g.drawImage(im, -15, -56, 30, 112); else { g.beginPath(); if (q.k === 'fruit') g.arc(0, 0, 19, q.s > 0 ? -Math.PI / 2 : Math.PI / 2, q.s > 0 ? Math.PI / 2 : Math.PI * 1.5); else { g.moveTo(0, 0); g.arc(0, 0, R * 0.8, -0.6, 0.6); } g.closePath(); g.fillStyle = q.k === 'fruit' ? '#FFF3D1' : '#D9A768'; g.fill(); g.strokeStyle = q.k === 'fruit' ? '#E8533F' : INK; g.lineWidth = 5; g.stroke(); }
        g.restore();
      }
      if (fly) pic(g, im, CX, fly.y, 32); else if (left && !over) pic(g, im, CX, 630, 34);
      for (let k = 0; k < left; k++) pic(g, im, 40 + (k % 6) * 24, 610 + Math.floor(k / 6) * 62, 14);
      hearts(g, 40, 36, lives, 3);
      plate(g, 770, 14, 176, 46, free ? `${score} 分` : `第 ${Math.min(stages, stage + 1)} / ${stages} 塊`, { size: 23 });
      floats.draw(g);
    },
  };
}
