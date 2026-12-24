import { INK, pic } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, shadow, text } from '../js/core/hud.js';
import { blink } from '../js/core/arcade.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

const LIVES = 3;
const GROUND = 668;
const ME = 250;
const [TOP, LOW] = [150, 412]; // 傘能舉多高、多低
const PX = 34; // 幾個像素算一公尺
const TALL = [288, 412, 412, 178]; // 四種行人的傘在哪個高度
export const needs = () => ({ assets: ['bg', 'me', 'p-1', 'p-2', 'p-3', 'p-4', 'u-1', 'u-2', 'u-3', 'u-4', 'u-5', 'sign', 'scooter'].map((q) => `umbrella/${q}.svg`) });

export default function umbrella(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 26, 66) * 5;
  const floats = new Floats();
  const me = { y: LOW, v: 0, safe: 1, flip: 0 };
  let aim = LOW;
  let things = [];
  let run = 0;
  let lives = LIVES;
  let wet = 0;
  let wait = 1.5;
  let gust = 0;
  let windy = 6;
  let row = 0;
  let clock = 0;
  let last = '';
  let over = false;
  const rain = Array.from({ length: 70 }, () => [r() * W, r() * H, r.range(0.7, 1.3)]);
  const meters = () => Math.floor(run / PX);
  const hard = () => (free ? Math.min(20, meters() / 32) : lv);
  const h9 = () => Math.min(9, hard());
  const speed = () => ramp(h9(), 235, 330) + Math.max(0, hard() - 9) * 13;
  ctx.say('上下移動控制傘的高度，從別人的傘上面或下面過去。舉太高會淋濕，機車來了要壓低擋水。');

  function spawn() {
    const h = h9();
    const x = W + 150;
    const list = ['walk', 'walk', 'walk', ...(h >= 1 ? ['sign'] : []), ...(h >= 3 ? ['scooter'] : [])];
    let kind = r.pick(list);
    if (kind === last && kind !== 'walk') kind = 'walk';
    last = kind;
    if (kind === 'sign') things.push({ kind, x, y: r.range(ramp(h, 200, 245), ramp(h, 235, 292)), vx: 0 });
    else if (kind === 'scooter') { things.push({ kind, x: x + 420, vx: 240, y: 0 }); ctx.audio.tone({ f: 420, t: 0.2, type: 'square', gain: 0.08 }); ctx.audio.tone({ f: 420, t: 0.2, type: 'square', gain: 0.08, delay: 0.28 }); } else {
      const who = r.int(1, 4);
      things.push({ kind, who, u: r.int(2, 5), x, y: TALL[who - 1] + r.range(-14, 14), vx: r.range(20, 60), bob: h >= 5 && r() < 0.5 ? r.range(22, 46) : 0, id: r() * 9 });
    }
  }
  const highOf = (q, t = 0) => q.y + (q.bob ? Math.sin((clock + t) * 2.6 + q.id) * q.bob : 0);
  // 撞到了沒：傘對傘、傘對招牌。已經走到身後的判定寬鬆一點，提早收傘不算撞
  function bump(q, x, y, my, t = 0) {
    if (q.kind === 'walk') return x - ME < 172 && x - ME > -128 && Math.abs(highOf(q, t) - my) < 56 * Math.sqrt(Math.max(0, 1 - ((x - ME) / 196) ** 2)) + 8;
    if (q.kind === 'sign') return x - ME < 160 && x - ME > -128 && my - 62 < y;
    return false;
  }
  function hurt(words) {
    lives--;
    row = 0;
    me.safe = 1.5;
    me.flip = 1;
    ctx.audio.hurt(); ctx.audio.whoosh();
    ctx.fx.spray(ME, me.y, 16, { color: ['#BFE6F5', '#fff'], speed: 320, r: 6 });
    floats.add(words, 480, 330, '#FF9A8A', 44);
    if (!lives) { over = true; ctx.fail(free ? '傘開花了，淋成落湯狗。' : `走了 ${meters()} 公尺，離考場還有 ${goal - meters()} 公尺。`); }
  }
  return {
    timed: true,
    css: 'ns-resize',
    keys: ['ArrowUp', 'ArrowDown'],
    down(p) { aim = clamp(p.y, TOP, LOW); },
    move(p) { aim = clamp(p.y, TOP, LOW); },
    bot() {
      if (over) return null;
      let best = [Infinity, LOW];
      for (let to = TOP; to <= LOW; to += 12) {
        let bad = (LOW - to) * (0.05 + wet * 0.25) + Math.abs(to - me.y) * 0.03;
        let y = me.y;
        for (let t = 0; t < 1.9; t += 0.04) {
          y += clamp((to - y) * 13, -820, 820) * 0.04;
          for (const q of things) {
            if (q.done) continue;
            const x = q.x - (speed() + q.vx) * t;
            const pad = q.kind === 'sign' ? 14 : 10;
            if (q.kind === 'scooter' ? Math.abs(x - ME) < 170 && y < 372 : bump(q, x, q.y, y - pad, t) || bump(q, x, q.y, y + (q.kind === 'walk' ? 10 : 0), t)) bad += (q.kind === 'scooter' ? 60 : 200) * Math.exp(-3.5 * t);
          }
        }
        if (bad < best[0]) best = [bad, to];
      }
      return { move: [ME, best[1]] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      me.flip = Math.max(0, me.flip - dt);
      if (over) return;
      me.safe = Math.max(0, me.safe - dt);
      if (ctx.keys.has('ArrowUp')) aim = clamp(aim - 560 * dt, TOP, LOW); else if (ctx.keys.has('ArrowDown')) aim = clamp(aim + 560 * dt, TOP, LOW);
      // 第 5 關起有陣風，傘會被往上吹
      if (h9() >= 4) { windy -= dt; if (windy <= 0) { gust = 1.1; windy = r.range(5, 9); ctx.audio.whoosh(); } }
      gust = Math.max(0, gust - dt);
      const to = clamp(aim - (gust > 0 ? Math.sin((gust / 1.1) * Math.PI) * ramp(h9(), 30, 66) : 0), TOP - 10, LOW);
      const from = me.y;
      me.y += clamp((to - me.y) * 13, -820, 820) * dt;
      me.v = (me.y - from) / dt;
      const v = speed();
      run += v * dt;
      ctx.audio.loop('foam', 0.1 + wet * 0.12);
      const high = (LOW - me.y) / (LOW - TOP);
      wet = clamp(wet + (high > 0.22 ? high * ramp(h9(), 0.2, 0.27) : -0.13) * dt);
      if (wet >= 1) { wet = 0.35; hurt('全身濕透了！'); if (over) return; }
      wait -= dt;
      if (wait <= 0) { spawn(); // 招牌後面和機車後面多留一點空，不然會同時要舉高又要壓低
        wait = (last === 'walk' ? 0 : 0.55) + Math.max(0.82, ramp(h9(), 1.9, 1.42) - Math.max(0, hard() - 9) * 0.035) * r.range(0.9, 1.25); }
      for (const q of things) {
        q.x -= (v + q.vx) * dt;
        if (q.done) continue;
        if (q.kind === 'scooter') {
          if (!q.wave && q.x < ME + 250) { q.wave = true; ctx.fx.spray(q.x - 60, GROUND - 30, 40, { color: ['#BFE6F5', '#5CC3E8', '#fff'], speed: 460, up: 260, r: 9, life: 0.7 }); ctx.audio.hit({ f: 700, q: 0.5, t: 0.4, gain: 0.7 }); }
          if (q.x < ME + 130) { q.done = true; if (me.y < 366) { wet = Math.min(0.99, wet + 0.45); floats.add('被潑到了！', ME + 60, 300, '#BFE6F5', 38); ctx.audio.thud(); row = 0; } else { row++; floats.add('擋住了！', ME + 60, 300, '#FFCF33', 36); ctx.audio.coin(Math.min(12, row)); } }
          continue;
        }
        if (!me.safe && bump(q, q.x, q.y, me.y)) { q.done = q.hit = true; hurt(q.kind === 'sign' ? '勾到招牌了！' : '傘打架了！'); if (over) return; continue; }
        if (q.x < ME - 200) { q.done = true; if (!q.hit) { row++; ctx.audio.coin(Math.min(12, row)); if (row % 5 === 0) floats.add(`連過 ${row} 個`, ME + 60, 250, '#FFCF33', 34); if (row === 15) ctx.event('license'); } }
      }
      things = things.filter((q) => q.x > -260);
      if (free) ctx.score(meters()); else ctx.setProgress(meters() / goal);
      if (meters() >= goal) { over = true; ctx.finish(lives === LIVES ? '一次都沒碰到，雨傘駕照滿分發給你。' : '到考場了，雨傘駕照及格。'); }
    },
    draw(g) {
      const off = run % W;
      const bg = ctx.img('umbrella/bg.svg');
      g.drawImage(bg, -off, 0, W + 1, H);
      g.drawImage(bg, W - off, 0, W + 1, H);
      const step = Math.abs(Math.sin(clock * 9));
      const pole = (x, y, hx, hy) => { for (const [c, w] of [[INK, 11], ['#C98B4E', 5]]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(hx, hy + 14); g.stroke(); } };
      for (const q of things) {
        if (q.kind === 'sign') { pic(g, ctx.img('umbrella/sign.svg'), q.x, q.y - 112, 170); if (q.y > 224) { g.fillStyle = INK; g.fillRect(q.x - 44, -4, 8, q.y - 220); g.fillRect(q.x + 36, -4, 8, q.y - 220); } } else if (q.kind === 'scooter') {
          shadow(g, q.x, GROUND, 110, 14);
          pic(g, ctx.img('umbrella/scooter.svg'), q.x, GROUND - 92 + Math.sin(clock * 40) * 1.5, 240);
          if (q.x > W - 40) { text(g, '機車！壓低', 850, 470, { size: 32, fill: '#FFCF33' }); }
        } else {
          const y = highOf(q);
          const s = q.who === 4 ? 1.16 : q.who === 1 ? 1 : 0.8;
          shadow(g, q.x, GROUND, 52, 10);
          pole(q.x - 19 * s, y, q.x - 19 * s, GROUND - 230 * s + 70 * s);
          pic(g, ctx.img(`umbrella/p-${q.who}.svg`), q.x, GROUND - 113 * s - Math.abs(Math.sin(clock * 8 + q.id)) * 5, 130 * s);
          pic(g, ctx.img(`umbrella/u-${q.u}.svg`), q.x - 19 * s, y - 42, 214, { a: q.hit ? 0.5 : 0 });
        }
      }
      shadow(g, ME, GROUND, 54, 11);
      const [hx, hy] = [ME + 19, GROUND - 160 - step * 5];
      if (!blink(me.safe, clock) || over) {
        pole(ME + 14, me.y, hx, hy);
        pic(g, ctx.img('umbrella/me.svg'), ME, GROUND - 113 - step * 5, 130);
        g.save();
        g.translate(ME + 14, me.y); if (me.flip > 0) g.scale(1, -0.8);
        g.rotate(clamp(me.v / 5000, -0.16, 0.16));
        g.drawImage(ctx.img('umbrella/u-1.svg'), -112, -92, 224, 97);
        g.restore();
      }
      // 雨
      g.strokeStyle = 'rgba(225,243,250,.55)'; g.lineWidth = 3; g.beginPath();
      for (const [a, b, s] of rain) { const x = (((a - run * 0.5 * s) % W) + W) % W; const y = (b + clock * 900 * s) % H; g.moveTo(x, y); g.lineTo(x - 7, y + 24 * s); }
      g.stroke();
      if (gust > 0) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 5; for (let i = 0; i < 5; i++) { const x = ((1.1 - gust) * 1100 + i * 170) % W; g.beginPath(); g.moveTo(x, 180 + i * 60); g.quadraticCurveTo(x + 60, 150 + i * 60, x + 120, 176 + i * 60); g.stroke(); } text(g, '起風了，抓穩！', 480, 120, { size: 32 }); }
      hearts(g, 40, 34, lives, LIVES);
      bar(g, 230, 22, 220, 26, wet, wet > 0.65 ? '#E8533F' : '#5CC3E8');
      text(g, '淋濕', 190, 36, { size: 25 });
      plate(g, 734, 12, 206, 48, free ? `${meters()} 公尺` : `${meters()} / ${goal}`, { size: 27, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
