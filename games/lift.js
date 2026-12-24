import { INK, near, pic, tile } from '../js/core/kit.js';
import { Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, W, H } from '../js/core/util.js';

const LIVES = 4;
const [L, R, T, B] = [180, 780, 90, 610]; // 電梯門口
const SHUT = 0.32; // 門開關要多久
const PASS = 0.45; // 門縫比這個大就進得來
export const needs = () => ({ assets: ['hall', 'door', 'frame', 'h-1', 'h-2', 'h-3', 'h-4', 'h-5', 'm-1', 'm-2', 'm-3', 'm-4'].map((q) => `lift/${q}.svg`) });

export default function lift(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const floors = free ? Infinity : rampInt(lv, 3, 7);
  const floats = new Floats();
  let lives = LIVES;
  let floor = 0;
  let door = 0; // 0 關、1 開
  let open = false;
  let mode = 'ride';
  let t = 1.4;
  let line = [];
  let saved = 0;
  let riders = [];
  let clock = 0;
  let over = false;
  let shake = 0;
  let held = 0;
  const hard = () => (free ? Math.min(24, floor * 0.9) : lv);
  ctx.say('點一下開門或關門。讓居民跑進來，別讓怪物擠進來。怪物在門口等不到，自己會走。');

  // 排一層樓的人：怪物後面還有人的話，留時間讓怪物走掉
  function crowd() {
    const h = hard();
    const n = Math.round(ramp(Math.min(9, h), 5, 11));
    const gap = ramp(Math.min(9, h), 1.2, 0.62) * (h > 9 ? 1 - (h - 9) * 0.04 : 1);
    const run = ramp(Math.min(9, h), 3.1, 2);
    let at = run + 0.5;
    let bad = 0;
    line = [];
    for (let i = 0; i < n; i++) {
      const was = line.at(-1);
      let mon = i > 0 && r() < 0.42 && bad < 2;
      if (i === 1 && floor === 0) mon = true;
      if (i === n - 1) mon = true;
      const blocked = was && !was.mon && line.at(-2)?.mon; // 怪物、人，又來怪物：中間要開得了門
      at += i ? gap * r.range(0.85, 1.3) + (mon && blocked ? 1.75 : 0) : 0;
      const art = mon ? r.int(1, h >= 2 ? 4 : 3) : r.int(1, 5);
      line.push({ mon, art, at, run: run * r.range(0.85, 1.15), lane: r.range(-0.75, 0.75), z: 1, wait: 0, state: 'far', dash: h >= 4 && r() < 0.35 ? r.range(0.35, 0.6) : 0, id: r() * 9 });
      bad = mon ? bad + 1 : 0;
    }
  }
  function lose(words) {
    lives--;
    shake = 14;
    ctx.audio.hurt();
    floats.add(words, 480, 250, '#FF9A8A', 44);
    if (!lives) { over = true; ctx.fail(free ? '電梯塞滿怪物，大家一起尖叫。' : `救了 ${saved} 個人。先看清楚跑來的是誰，再按門。`); }
  }
  function toggle() {
    if (over || mode !== 'stop') return;
    open = !open;
    ctx.audio.tone({ f: open ? 880 : 660, t: 0.12, gain: 0.2 });
    ctx.audio.whoosh();
  }
  // 還有多久到門口
  const eta = (q) => q.at - t;
  function enter(q) {
    q.state = 'in';
    if (q.mon) { ctx.audio.boom(); lose(q.art === 4 ? '那不是上班族！' : '怪物擠進來了！'); return; }
    saved++;
    riders.push({ art: q.art, t: 0 });
    if (riders.length > 9) riders.shift();
    ctx.audio.coin(saved % 12);
    floats.add('得救了', 480 + q.lane * 200, 400, '#fff', 30);
    if (free) ctx.score(saved);
  }
  return {
    timed: true,
    keys: ['Space'],
    key: toggle,
    down: toggle,
    bot() {
      if (over || mode !== 'stop') return null;
      held--;
      if (held > 0) return null;
      const live = line.filter((q) => ['far', 'wait'].includes(q.state));
      const danger = live.some((q) => q.mon && (q.state === 'wait' || eta(q) < 0.3));
      const want = !danger && live.some((q) => !q.mon && (q.state === 'wait' || eta(q) < 0.5));
      if (want === open || (!danger && !want)) return null;
      held = 3;
      return { key: 'Space' };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      shake = Math.max(0, shake - dt * 30);
      for (const q of riders) q.t += dt;
      door = near(door, open ? 1 : 0, dt / SHUT);
      if (over) return;
      if (mode === 'ride') {
        t -= dt;
        if (Math.random() < dt * 8) ctx.audio.chip();
        if (t <= 0) { mode = 'stop'; t = 0; open = true; crowd(); ctx.audio.step(); }
        return;
      }
      t += dt;
      const h = hard();
      for (const q of line) {
        if (q.state === 'far') {
          // 有的人會先慢後快，到門口的時間不變
          const k = clamp(1 - eta(q) / q.run);
          q.z = 1 - (q.dash ? k ** (1 + q.dash * 2) : k);
          if (eta(q) <= 0) { if (door > PASS) enter(q); else { q.state = 'wait'; ctx.audio.thud(); } }
        } else if (q.state === 'wait') {
          q.wait += dt;
          if (door > PASS && open) enter(q);
          else if (q.wait > (q.mon ? 1.15 + Math.max(0, h - 9) * 0.06 : ramp(Math.min(9, h), 3.6, 2.7) - Math.max(0, h - 9) * 0.07)) { q.state = 'leave'; if (!q.mon) lose('有人來不及上來'); else floats.add('走掉了', 480 + q.lane * 200, 300, '#fff', 26); }
        } else if (q.state === 'leave') { q.z = Math.min(1, q.z + dt * 1.2); if (q.z >= 1) q.state = 'gone'; }
        if (over) return;
      }
      if (!free) ctx.setProgress((floor + line.filter((q) => ['in', 'leave', 'gone'].includes(q.state)).length / line.length) / floors);
      if (line.every((q) => ['in', 'gone', 'leave'].includes(q.state))) {
        floor++;
        open = false;
        mode = 'ride';
        t = 1.7;
        if (lives === LIVES && floor === 5) ctx.event('doorman');
        if (floor >= floors) { over = true; ctx.finish(`平安到一樓！一共救了 ${saved} 個人。`); }
      }
    },
    draw(g) {
      g.save();
      if (shake) g.translate(Math.sin(clock * 80) * shake, 0);
      g.save();
      g.beginPath();
      g.rect(L, T, R - L, B - T);
      g.clip();
      g.drawImage(ctx.img('lift/hall.svg'), L, T, R - L, B - T);
      const h = hard();
      for (const q of [...line].sort((a, b) => b.z - a.z)) {
        if (!['far', 'wait', 'leave'].includes(q.state) || (q.state === 'far' && eta(q) > q.run)) continue;
        const s = 1 / (1 + q.z * 6.2);
        const x = 480 + q.lane * 240 * s;
        const y = 280 + 318 * s;
        const size = 1.62 * s;
        const up = Math.abs(Math.sin((clock + q.id) * (q.state === 'wait' ? 16 : 10))) * 16 * s;
        g.save();
        g.translate(x, y - up);
        if (q.state === 'leave') g.scale(-1, 1);
        g.rotate(Math.sin((clock + q.id) * 10) * 0.05);
        // 後面的關卡走廊很暗，要跑近才看得清楚
        const dark = h >= 5 ? clamp((q.z - 0.28) * 3) : 0;
        if (dark) g.filter = `brightness(${1 - dark * 0.8})`;
        g.drawImage(ctx.img(`lift/${q.mon ? 'm' : 'h'}-${q.art}.svg`), -60 * size, -194 * size, 120 * size, 200 * size);
        g.restore();
      }
      const gap = 300 * door;
      const d = ctx.img('lift/door.svg');
      g.drawImage(d, L - gap, T, 300, B - T);
      g.save();
      g.translate(R + gap, T);
      g.scale(-1, 1);
      g.drawImage(d, 0, 0, 300, B - T);
      g.restore();
      // 門關著時，從敲門聲看得出外面是誰
      const knock = line.filter((q) => q.state === 'wait');
      if (door < 0.4) knock.forEach((q, i) => {
        const x = 480 + (i - (knock.length - 1) / 2) * 130;
        tile(g, x - 54, 200 + Math.sin(clock * 24) * 4, 108, 118, q.mon ? '#D9C6F2' : '#FFF3D1', { r: 18, line: 5, shine: false });
        g.drawImage(ctx.img(`lift/${q.mon ? 'm' : 'h'}-${q.art}.svg`), 0, 0, ctx.img('lift/h-1.svg').width, ctx.img('lift/h-1.svg').height * 0.5, x - 46, 208 + Math.sin(clock * 24) * 4, 92, 77);
        text(g, q.mon ? '咚咚' : '等我！', x, 300 + Math.sin(clock * 24) * 4, { size: 22, fill: INK, line: null });
      });
      g.restore();
      g.drawImage(ctx.img('lift/frame.svg'), 0, 0, W, H);
      riders.forEach((q, i) => { const k = clamp(q.t * 3); g.drawImage(ctx.img(`lift/h-${q.art}.svg`), 60 + i * 96, lerp(760, 604, k) + Math.abs(Math.sin(clock * 3 + i)) * 3, 96, 160); });
      g.restore();
      text(g, mode === 'ride' ? '▼' : `${(free ? 99 : floors * 6 + 1) - floor * 6} 樓`, 480, 46, { size: 36, fill: '#FF9F4A' });
      tile(g, 812, 300, 118, 118, open ? '#E8533F' : '#6CBF4B', { r: 26, line: 6 });
      text(g, open ? '關門' : '開門', 871, 362, { size: 38 });
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 740, 14, 190, 46, free ? `救了 ${saved} 人` : `第 ${Math.min(floors, floor + 1)} / ${floors} 站`, { size: 25, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
