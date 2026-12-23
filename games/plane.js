import { disc, pic } from '../js/core/kit.js';
import { blink, KEYS, safest } from '../js/core/arcade.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, rampInt, ramp, W, H } from '../js/core/util.js';

export const needs = () => ({ assets: ['plane/bg.svg', 'plane/me.svg', 'plane/foe-1.svg', 'plane/foe-2.svg', 'plane/foe-3.svg', 'plane/boss.svg'] });
const KIND = [null, { hp: 1, v: 190, r: 30 }, { hp: 2, v: 250, r: 30 }, { hp: 7, v: 90, r: 36 }];

export default function plane(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  let goal = free ? 20 : rampInt(lv, 14, 46); // 打下幾架之後魔王出現
  const hard = () => (free ? Math.min(2.1, 0.85 + kills / 190) : ramp(lv, 0.8, 1.3));
  let bosses = 0;
  const me = { x: 480, y: 600, safe: 0, power: 1 };
  let shots = [];
  let bombs = [];
  let foes = [];
  let gifts = [];
  let boss = null;
  let kills = 0;
  let lives = 3;
  let cool = 0;
  let wait = 0.5;
  let clock = 0;
  let over = false;
  const floats = new Floats();
  ctx.say(free ? '飛機跟著你走，會自己開火。敵機愈來愈兇，每隔一陣子就有大魔王。' : lv > 1 ? `飛機跟著你走，會自己開火。打下 ${goal} 架，大魔王就會出現。` : `飛機跟著你走，會自己開火。打下 ${goal} 架敵機。`);
  const aim = (q, v) => { const a = Math.atan2(me.y - q.y, me.x - q.x); return { x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 9 }; };
  function win(words) { over = true; bombs = []; ctx.finish(words); }
  function hurt() {
    if (me.safe || over) return;
    lives--;
    me.safe = 2;
    me.power = Math.max(1, me.power - 1);
    ctx.audio.hurt();
    ctx.fx.spray(me.x, me.y, 22, { color: ['#FFCF33', '#E8533F', '#fff'], speed: 300 });
    if (!lives) { over = true; ctx.fail(free ? `被打下來了，打倒 ${bosses} 隻大魔王。` : boss ? '大魔王還剩一口氣。' : `被打下來了，還差 ${goal - kills} 架。`); }
  }
  return {
    timed: true,
    css: 'none',
    keys: KEYS,
    bot() {
      if (over) return null;
      const threats = [...bombs, ...foes.map((q) => ({ x: q.x, y: q.y, vx: 0, vy: q.v, r: q.r }))];
      if (boss) threats.push({ x: boss.x, y: boss.y, r: 110 });
      const mark = boss || foes.filter((q) => q.y < me.y - 60 && q.y > 0).sort((a, b) => b.y - a.y)[0] || gifts[0];
      const spots = [];
      for (let x = 60; x <= 900; x += 60) for (const y of [470, 560, 650]) spots.push({ x, y });
      const q = safest(me, spots, threats, { speed: 600, r: 24, span: 0.8, prefer: (s) => (mark ? -Math.abs(s.x - mark.x) * 0.25 : 0) - Math.abs(s.y - 600) * 0.05 });
      return { move: [q.x, q.y] };
    },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      const k = (c) => (ctx.keys.has(c) ? 1 : 0);
      const [kx, ky] = [k('ArrowRight') - k('ArrowLeft'), k('ArrowDown') - k('ArrowUp')];
      if (kx || ky) { me.x += kx * 460 * dt; me.y += ky * 460 * dt; } else if (p.touch ? p.down : p.inside) {
        const [dx, dy] = [p.x - me.x, p.y - (p.touch ? 70 : 0) - me.y]; // 手指不要擋住飛機
        const d = Math.hypot(dx, dy);
        const m = Math.min(1, (760 * dt) / (d || 1));
        me.x += dx * m;
        me.y += dy * m;
      }
      me.x = clamp(me.x, 40, W - 40);
      me.y = clamp(me.y, 80, H - 44);
      me.safe = Math.max(0, me.safe - dt);
      cool -= dt;
      if (cool <= 0) { cool = 0.17; for (let i = 0; i < me.power; i++) { const o = i - (me.power - 1) / 2; shots.push({ x: me.x + o * 24, y: me.y - 40, vx: o * 60 }); } ctx.audio.tone({ f: 1100, to: 500, t: 0.05, type: 'square', gain: 0.035 }); }
      wait -= dt;
      if (wait <= 0 && !boss && kills < goal) {
        wait = r.range(0.5, 1) / hard();
        const t = r() < 0.12 + lv * 0.01 ? 3 : r() < 0.25 + lv * 0.03 ? 2 : 1;
        foes.push({ t, ...KIND[t], v: KIND[t].v * hard(), x: r.range(60, 900), y: -50, x0: r.range(0, 7), cool: r.range(0.6, 1.6) });
      }
      for (const q of foes) {
        q.y += q.v * dt;
        if (q.t === 2) q.x = clamp(q.x + Math.sin(clock * 3 + q.x0) * 180 * dt, 40, 920);
        q.cool -= dt;
        if (q.cool <= 0 && q.y > 0 && q.y < 440 && (q.t === 3 || (q.t === 2 && lv > 1))) { q.cool = (q.t === 3 ? 1.5 : 2.2) / hard(); bombs.push(aim(q, 230 * hard())); }
        if (Math.hypot(q.x - me.x, q.y - me.y) < q.r + 22) { hurt(); if (me.safe > 1.9) q.hp = 0; }
      }
      if (boss) {
        boss.t += dt;
        boss.y += (150 - boss.y) * dt * 2;
        boss.x = 480 + Math.sin(boss.t * 0.8) * 300;
        boss.cool -= dt;
        if (boss.cool <= 0) {
          boss.turn = (boss.turn + 1) % 3;
          boss.cool = 1.3 / hard();
          if (boss.turn === 2) for (let i = 0; i < 9; i++) { const a = 0.3 + (i / 8) * 2.54; bombs.push({ x: boss.x, y: boss.y + 60, vx: Math.cos(a) * 210 * hard(), vy: Math.sin(a) * 210 * hard(), r: 9 }); } else for (const o of [-80, 80]) bombs.push(aim({ x: boss.x + o, y: boss.y + 30 }, 270 * hard()));
        }
        if (Math.hypot((boss.x - me.x) / 1.4, boss.y - me.y) < 85) hurt();
      }
      shots = shots.filter((s) => {
        s.y -= 900 * dt;
        s.x += s.vx * dt;
        if (s.y < -20) return false;
        if (boss && Math.abs(s.x - boss.x) < 110 && Math.abs(s.y - boss.y) < 60) {
          boss.hp--;
          ctx.fx.spray(s.x, s.y, 2, { color: '#FFCF33', speed: 120 });
          ctx.setProgress(0.6 + 0.4 * (1 - boss.hp / boss.full));
          if (boss.hp <= 0) { ctx.audio.boom(); for (let i = 0; i < 6; i++) ctx.fx.spray(boss.x + r.range(-90, 90), boss.y + r.range(-50, 50), 14, { color: ['#FFCF33', '#E8533F', '#fff'], speed: 340 }); boss = null; if (free) { bosses++; kills += 10; goal = kills + 25; bombs = []; ctx.score(kills); floats.add('打倒大魔王 +10', 480, 300, '#FFCF33', 50); gifts.push({ x: 480, y: 120 }); } else win('大魔王被打下來了。'); }
          return false;
        }
        const q = foes.find((o) => Math.abs(o.x - s.x) < o.r + 6 && Math.abs(o.y - s.y) < o.r + 8);
        if (!q) return true;
        q.hp--;
        q.flash = 0.08;
        ctx.audio.click();
        return false;
      });
      for (const q of foes) {
        if (q.flash) q.flash = Math.max(0, q.flash - dt);
        if (q.hp > 0 || q.gone) continue;
        q.gone = true;
        kills++;
        if (free) ctx.score(kills);
        ctx.audio.pop();
        ctx.fx.spray(q.x, q.y, 14, { color: ['#FFCF33', '#FF9F4A', '#fff'], speed: 260 });
        if (q.t === 3 || r() < 0.06) gifts.push({ x: q.x, y: q.y });
        ctx.setProgress((kills / goal) * (lv > 1 ? 0.6 : 1));
      }
      foes = foes.filter((q) => !q.gone && q.y < H + 60);
      if (kills >= goal && !boss) { if (lv < 2) { win('天空乾淨了。'); return; } if (!foes.length) { const full = free ? 80 + bosses * 45 : rampInt(lv, 60, 190); boss = { x: 480, y: -120, t: 0, hp: full, full, cool: 2, turn: 0 }; floats.add('大魔王來了！', 480, 300, '#FF7A6B', 54); ctx.audio.boom(); } }
      bombs = bombs.filter((b) => { b.x += b.vx * dt; b.y += b.vy * dt; if (Math.hypot(b.x - me.x, b.y - me.y) < 24) { if (!me.safe) { hurt(); return false; } } return b.x > -20 && b.x < W + 20 && b.y < H + 20 && b.y > -140; });
      gifts = gifts.filter((q) => { q.y += 130 * dt; if (Math.hypot(q.x - me.x, q.y - me.y) > 52) return q.y < H + 30; if (me.power < 4) { me.power++; floats.add('火力加強', me.x, me.y - 50); } else if (lives < 3) { lives++; floats.add('補一條命', me.x, me.y - 50); } else floats.add('好棒', me.x, me.y - 50); ctx.audio.coin(6); return false; });
    },
    draw(g) {
      const y = (clock * 70) % H;
      const bg = ctx.img('plane/bg.svg');
      // 上下翻轉接在一起就看不出接縫
      const odd = Math.floor((clock * 70) / H) % 2;
      for (const [k, top] of [[0, y], [1, y - H]]) { g.save(); g.translate(0, top + ((k + odd) % 2 ? H : 0)); g.scale(1, (k + odd) % 2 ? -1 : 1); g.drawImage(bg, 0, 0, W, H); g.restore(); }
      for (const q of gifts) { disc(g, q.x, q.y, 22, '#FFCF33'); text(g, '火', q.x, q.y + 2, { size: 24, fill: '#E8533F', line: null }); }
      g.fillStyle = '#FFF3A8';
      for (const s of shots) { g.beginPath(); g.roundRect(s.x - 4, s.y - 12, 8, 22, 4); g.fill(); }
      for (const q of foes) pic(g, ctx.img(`plane/foe-${q.t}.svg`), q.x, q.y + (q.flash ? -4 : 0), q.t === 3 ? 96 : 78);
      if (boss) { pic(g, ctx.img('plane/boss.svg'), boss.x, boss.y, 260); bar(g, 280, 14, 400, 22, boss.hp / boss.full, '#E8533F'); }
      for (const b of bombs) disc(g, b.x, b.y, 10, '#FF7A6B', { line: 3, shine: false });
      if (!blink(me.safe, clock) && lives) pic(g, ctx.img('plane/me.svg'), me.x, me.y, 84);
      hearts(g, 40, 30, lives, 3);
      if (!boss) plate(g, 790, 8, 154, 42, free ? `${kills} 架` : `${Math.min(kills, goal)} / ${goal} 架`, { size: 23 });
      floats.draw(g);
    },
  };
}
