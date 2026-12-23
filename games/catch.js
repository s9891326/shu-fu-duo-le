import { pic } from '../js/core/kit.js';
import { Floats, hearts, plate, shadow } from '../js/core/hud.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

const HENS = [130, 305, 480, 655, 830];
const Y = 600;
export const needs = () => ({ assets: ['bg', 'hen', 'basket', 'egg', 'gold', 'poop'].map((q) => `catch/${q}.svg`) });

export default function catchEggs(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  const goal = free ? Infinity : rampInt(lv, 15, 50);
  const hard = () => (free ? Math.min(9, got / 12) : lv); // 無限模式愈接愈快
  const more = () => (free ? 1 + Math.min(0.45, Math.max(0, got - 108) / 400) : 1);
  const me = { x: 480, bump: 0 };
  let list = [];
  let splats = [];
  let wait = 0.4;
  let got = 0;
  let lives = 5;
  let row = 0;
  let clock = 0;
  let from = 2;
  let over = false;
  const floats = new Floats();
  const squat = HENS.map(() => 0);
  ctx.say('左右移動籃子接蛋，金蛋算三顆。掉下來的便便千萬別接。' + (free ? '一直接到掉五次為止。' : ''));
  const lose = (words, x) => { lives--; row = 0; ctx.audio.hurt(); floats.add(words, x, Y - 60, '#fff'); if (lives <= 0) { over = true; ctx.fail(free ? '籃子接不住了。' : `接到 ${got} 顆，還差 ${goal - got} 顆。`); } };
  return {
    timed: true,
    css: 'none',
    keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'],
    bot() {
      if (over) return null;
      const near = [...list].sort((a, b) => (Y - a.y) / a.v - (Y - b.y) / b.v);
      const egg = near.find((q) => q.kind !== 'poop' && Math.abs(q.x - me.x) - 50 < 900 * ((Y - q.y) / q.v));
      let x = egg ? egg.x : 480;
      const bad = near.find((q) => q.kind === 'poop' && (Y - q.y) / q.v < 0.3 && q.y < Y + 30);
      if (bad && Math.abs(bad.x - x) < 95) x = bad.x + (x >= bad.x ? 100 : -100);
      return { move: [x, 600] };
    },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      splats = splats.filter((q) => (q.t += dt) < 1.6);
      me.bump = Math.max(0, me.bump - dt * 5);
      for (let i = 0; i < 5; i++) squat[i] = Math.max(0, squat[i] - dt * 3);
      if (over) return;
      const k = (c) => (ctx.keys.has(c) ? 1 : 0);
      const dir = Math.max(k('ArrowRight'), k('KeyD')) - Math.max(k('ArrowLeft'), k('KeyA'));
      if (dir) me.x += dir * 640 * dt; else if (p.touch ? p.down : p.inside) me.x += clamp(p.x - me.x, -1000 * dt, 1000 * dt);
      me.x = clamp(me.x, 80, W - 80);
      wait -= dt;
      if (wait <= 0) {
        wait = (ramp(hard(), 1.05, 0.56) / more()) * r.range(0.8, 1.25);
        from = clamp(from + r.pick([-2, -1, 1, 2]), 0, 4);
        const k2 = r();
        const kind = k2 < ramp(hard(), 0.05, 0.22) ? 'poop' : k2 > 0.93 ? 'gold' : 'egg';
        squat[from] = 1;
        list.push({ kind, x: HENS[from] + r.range(-14, 14), y: 150, v: ramp(hard(), 210, 400) * more() * (kind === 'gold' ? 1.25 : r.range(0.92, 1.08)), a: r() * 7 });
        ctx.audio.pluck();
      }
      list = list.filter((q) => {
        q.y += q.v * dt;
        q.a += dt * 3;
        if (q.y > Y - 26 && q.y < Y + 24 && Math.abs(q.x - me.x) < 68) {
          me.bump = 1;
          if (q.kind === 'poop') { ctx.audio.fail?.(); lose('好臭！', q.x); return false; }
          const n = q.kind === 'gold' ? 3 : 1;
          got += n;
          row++;
          ctx.audio.coin(row % 14);
          floats.add(`+${n}`, q.x, Y - 60);
          if (n > 1) ctx.fx.sparkle(q.x, Y - 20, 6, 40);
          if (row === 30) ctx.event('basket');
          ctx.setProgress(got / goal);
          if (free) ctx.score(got);
          if (got >= goal) { over = true; ctx.finish(`接到 ${got} 顆蛋。`); }
          return false;
        }
        if (q.y < 664) return true;
        splats.push({ x: q.x, kind: q.kind, t: 0 });
        ctx.audio.crumble();
        if (q.kind !== 'poop' && !over) lose('破了', q.x);
        return false;
      });
    },
    draw(g) {
      g.drawImage(ctx.img('catch/bg.svg'), 0, 0, W, H);
      g.fillStyle = '#8A5A32';
      g.strokeStyle = '#12343B';
      g.lineWidth = 5;
      g.beginPath();
      g.roundRect(20, 126, W - 40, 16, 8);
      g.fill();
      g.stroke();
      HENS.forEach((x, i) => pic(g, ctx.img('catch/hen.svg'), x, 86 + squat[i] * 8 + Math.sin(clock * 3 + i) * 2, 110, { h: 100 - squat[i] * 14 }));
      for (const q of splats) { g.globalAlpha = clamp((1.6 - q.t) * 2); g.fillStyle = q.kind === 'poop' ? '#8A5A32' : '#FFF9E8'; g.beginPath(); g.ellipse(q.x, 672, 40, 12, 0, 0, 7); g.fill(); if (q.kind !== 'poop') { g.fillStyle = '#FFCF33'; g.beginPath(); g.ellipse(q.x, 670, 15, 7, 0, 0, 7); g.fill(); } g.globalAlpha = 1; }
      shadow(g, me.x, 672, 66);
      for (const q of list) pic(g, ctx.img(`catch/${q.kind}.svg`), q.x, q.y, q.kind === 'poop' ? 48 : 42, { a: Math.sin(q.a) * 0.25 });
      pic(g, ctx.img('catch/basket.svg'), me.x, Y + 14 + me.bump * 6, 150);
      hearts(g, 40, 30, lives, 5);
      plate(g, 800, 8, 144, 42, free ? `${got} 顆` : `${Math.min(got, goal)} / ${goal}`, { size: 25, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
