import { blink } from '../js/core/arcade.js';
import { disc, INK, pic } from '../js/core/kit.js';
import { bar, Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const [G, REACH, LOW] = [1500, 390, 648];
export const needs = () => ({ assets: ['swing/bg.svg', 'swing/me.svg'] });

export default function swing(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 140, 360);
  const floats = new Floats();
  let hooks = [{ x: 260, y: 130 }];
  let fruit = [];
  let me;
  let hold = false;
  let rope = null; // { h, len }
  let lives = 3;
  let far = 0;
  let clock = 0;
  let cam = 0;
  let over = false;
  let got = 0;
  let safe = 0;
  let ready = 0;
  const m = () => Math.max(0, Math.floor(far / 50));
  const hard = () => (free ? 1 + far / 3500 : lv);
  function more(x) {
    while (hooks.at(-1).x < x) {
      const a = hooks.at(-1);
      const k = hard();
      const b = { x: a.x + ramp(Math.min(9, k), 270, 400) * r.range(0.86, 1.12) + Math.max(0, k - 9) * 9, y: clamp(a.y + r.range(-1, 1) * ramp(Math.min(9, k), 40, 110), 70, 240) };
      hooks.push(b);
      if (r() < 0.55) fruit.push({ x: (a.x + b.x) / 2 + r.range(-40, 40), y: (a.y + b.y) / 2 + r.range(150, 300) });
      // 後面的關卡，藤蔓中間有蜂窩
      if (k > 3 && r() < ramp(Math.min(9, k), 0.12, 0.36)) fruit.push({ x: (a.x + b.x) / 2, y: r() < 0.5 ? 585 : 40, bee: true });
    }
  }
  more(1600);
  function begin(h) { // 抓著藤蔓開始盪
    rope = { h, len: 270 };
    const a = 2.35;
    me = { x: h.x + Math.cos(a) * 270, y: h.y + Math.sin(a) * 270, vx: 60, vy: 0, a: 0 };
    hold = true; ready = 1;
  }
  begin(hooks[0]);
  ctx.say('按住抓藤蔓，盪到前面高一點的時候放開，飛出去再抓下一條。');
  function target(q = me) { // 抓前面最順手的那條
    let best = [Infinity, null];
    for (const h of hooks) { const [dx, d] = [h.x - q.x, Math.hypot(h.x - q.x, h.y - q.y)]; if (d > REACH || h.y > q.y - 40) continue; const v = Math.abs(dx - 150) + (dx < -30 ? 400 : 0); if (v < best[0]) best = [v, h]; }
    return best[1];
  }
  const grab = (q = me) => { const h = target(q); return h && { h, len: clamp(Math.hypot(h.x - q.x, h.y - q.y), 110, 340) }; };
  function move(q, rp, dt) {
    q.vy += G * dt;
    if (rp) {
      const [nx, ny] = [(q.x - rp.h.x), (q.y - rp.h.y)];
      const d = Math.hypot(nx, ny) || 1;
      const [ux, uy] = [nx / d, ny / d];
      let t = q.vx * uy - q.vy * ux; // 往右的切線速度
      if (t > 0) t += 330 * dt; // 往前盪時幫忙推一把
      t = clamp(t, -900, 980);
      [q.vx, q.vy] = [t * uy, -t * ux];
      q.x += q.vx * dt; q.y += q.vy * dt;
      const [ex, ey] = [q.x - rp.h.x, q.y - rp.h.y];
      const e = Math.hypot(ex, ey) || 1;
      const len = d + (Math.min(rp.len, 300) - d) * clamp(dt * 5);
      q.x = rp.h.x + (ex / e) * len; q.y = rp.h.y + (ey / e) * len;
    } else { q.x += q.vx * dt; q.y += q.vy * dt; }
  }
  const press = () => { if (over) return; hold = true; if (!rope) { rope = grab(); if (rope) ctx.audio.pluck(); } };
  const drop = () => { hold = false; if (rope && !over) { rope = null; ctx.audio.whoosh(); } };
  // 自動玩家：試算放手之後抓不抓得到下一條，並盪得過去
  function future(q0, rp0, letGo) {
    const q = { ...q0 };
    let rp = rp0;
    let v = 0;
    for (let k = 0; k < 75; k++) {
      if (k === letGo) rp = null;
      if (k > letGo + 4 && !rp && q.vy > -60) { rp = grab(q); if (rp && rp.h === rp0?.h) rp = null; if (rp) v = 500; }
      move(q, rp, 1 / 45);
      if (q.y > LOW - 12) return -3000 + k * 10;
      if (fruit.some((f) => f.bee && Math.hypot(f.x - q.x, f.y - q.y) < 62)) v -= 400;
    }
    return v + (q.x - q0.x) + q.vx * 0.3 - Math.max(0, q.y - 480);
  }
  return {
    timed: true,
    css: 'pointer',
    keys: ['Space'],
    key: press,
    keyUp: drop,
    down: press,
    up: drop,
    bot() {
      if (over || ready > 0) return null;
      if (rope) {
        const now = future(me, rope, 0);
        for (const k of [2, 5, 9, 14, 20, 28, 40]) if (future(me, rope, k) > now + 4) return { hold: ['Space'] };
        return { hold: [] };
      }
      if (me.vy < -60) return { hold: [] };
      return { hold: grab() ? ['Space'] : [] };
    },
    update(dt) {
      clock += dt;
      ready -= dt;
      floats.update(dt);
      safe = Math.max(0, safe - dt);
      if (over) return;
      if (hold && !rope) { rope = grab(); if (rope) ctx.audio.pluck(); }
      for (let k = 0; k < 4; k++) move(me, rope, dt / 4);
      if (me.y < -120) { me.y = -120; me.vy = Math.max(0, me.vy); }
      me.a += ((rope ? Math.atan2(me.x - rope.h.x, me.y - rope.h.y) * -1 : clamp(me.vx / 1200, -0.7, 0.7)) - me.a) * clamp(dt * 12);
      far = Math.max(far, me.x - 260);
      cam += (Math.max(0, me.x - 330) - cam) * clamp(dt * 6);
      more(me.x + 1700);
      hooks = hooks.filter((h) => h.x > cam - 500);
      for (const f of fruit) {
        if (f.got || Math.hypot(f.x - me.x, f.y - me.y) > 58) continue;
        if (!f.bee) { f.got = true; got++; ctx.audio.coin(got % 12); ctx.fx.sparkle(f.x - cam, f.y, 5, 30); if (free) floats.add('+3', f.x - cam, f.y, '#FFCF33', 28); } else if (!safe) { lives--; safe = 1.6; f.got = true; ctx.audio.hurt(); floats.add('被蜜蜂叮！', me.x - cam, me.y - 60, '#FF9A8A', 32); }
      }
      fruit = fruit.filter((f) => !f.got && f.x > cam - 200);
      if (me.y > LOW && lives > 0) {
        lives--; ctx.audio.hurt(); ctx.audio.thud();
        ctx.fx.spray(me.x - cam, LOW, 16, { kind: 'chip', color: ['#4C9C39', '#8FE06B'], speed: 320 });
        if (lives) { const h = hooks.filter((q) => q.x < me.x + 60).at(-1) || hooks[0]; begin(h); safe = 1.6; }
      }
      if (free) ctx.score(m() + got * 3);
      ctx.setProgress(m() / goal);
      if (lives <= 0) { over = true; ctx.fail(free ? '掉到草叢裡了。' : `掉到草叢裡了，還差 ${goal - m()} 公尺。`); return; }
      if (m() >= goal) { over = true; ctx.finish(lives === 3 ? '腳一次都沒碰到地。' : `盪了 ${goal} 公尺，香蕉吃到飽。`); }
    },
    draw(g) {
      const off = (cam * 0.4) % W;
      for (const k of [0, 1]) g.drawImage(ctx.img('swing/bg.svg'), k * W - off, 0, W + 1, H);
      g.lineCap = 'round';
      const aim = rope?.h ?? target();
      for (const h of hooks) {
        const x = h.x - cam;
        if (x < -60 || x > W + 60) continue;
        g.strokeStyle = '#2E6E3A'; g.lineWidth = 8; g.beginPath(); g.moveTo(x, -5); g.lineTo(x, h.y); g.stroke();
        if (rope?.h !== h) { g.lineWidth = 6; g.beginPath(); g.moveTo(x, h.y); g.quadraticCurveTo(x + Math.sin(clock * 1.4 + h.x) * 8, h.y + 30, x + Math.sin(clock * 1.4 + h.x) * 14, h.y + 62); g.stroke(); }
        disc(g, x, h.y, h === aim ? 17 : 13, h === aim ? '#FFCF33' : '#6CBF4B', { line: 4 });
      }
      if (rope) for (const [c, w] of [[INK, 11], ['#5BAA45', 6]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(rope.h.x - cam, rope.h.y); g.lineTo(me.x - cam, me.y - 24); g.stroke(); }
      for (const f of fruit) {
        const x = f.x - cam;
        if (f.bee) { const y = f.y + Math.sin(clock * 3 + f.x) * 5; for (const [k, w] of [[-20, 22], [-4, 30], [13, 24]]) { g.beginPath(); g.ellipse(x, y + k, w, 12, 0, 0, TAU); g.fillStyle = '#F2A93B'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); } disc(g, x, y + 2, 7, INK, { line: 0, shine: false }); for (const k of [0, 2, 4]) disc(g, x + Math.cos(clock * 5 + k) * 44, y + Math.sin(clock * 7 + k) * 26, 6, '#FFCF33', { line: 2 }); continue; }
        g.save(); g.translate(x, f.y + Math.sin(clock * 3 + f.x) * 4); g.rotate(-0.4); for (const [c, w] of [[INK, 20], ['#FFD84D', 13]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, -16, 24, 0.5, 2.6); g.stroke(); } g.restore();
      }
      if (!(over && lives <= 0) && !blink(safe, clock)) pic(g, ctx.img('swing/me.svg'), me.x - cam, me.y, 92, { a: me.a });
      hearts(g, 40, 36, lives, 3);
      if (!free) bar(g, 310, 18, 340, 24, m() / goal, '#FFCF33');
      plate(g, 776, 14, 170, 46, free ? `${m() + got * 3} 分` : `${m()} / ${goal}`, { size: 24 });
      floats.draw(g);
    },
  };
}
