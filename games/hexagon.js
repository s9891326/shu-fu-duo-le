import { KEYS } from '../js/core/arcade.js';
import { hearts, plate, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const SIX = TAU / 6;
const ME = 92; // 離中心多遠
const TURN = 6.4;
export const needs = () => ({});

export default function hexagon(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 18, 50);
  let me = -Math.PI / 2;
  let rings = []; // { d 距離, open 開口的格子 }
  let t = 0;
  let lives = free ? 1 : 3;
  let safe = 0;
  let spin = 0;
  let turnV = 0.5;
  let flip = 3;
  let hold = 0;
  let over = false;
  let hue = r.range(0, 360);
  let beat = 0;
  let lastOpen = 0;
  const hard = () => (free ? 2 + t / 9 : lv);
  const speed = () => ramp(Math.min(9, hard()), 235, 380) + Math.max(0, hard() - 9) * 14;
  // 兩道牆的距離：一定來得及從上一個開口轉到下一個
  function add() {
    const far = rings.length ? rings.at(-1).d : 460;
    const h = Math.min(9, hard());
    const hop = r() < ramp(h, 0.35, 0.75) ? r.int(2, 3) * r.pick([1, -1]) : r.pick([1, -1]);
    const at = (((lastOpen + hop) % 6) + 6) % 6;
    const open = new Set([at]);
    const wide = r() < ramp(h, 0.75, 0.15);
    if (wide) open.add((at + r.pick([1, 5])) % 6);
    if (r() < ramp(h, 0.6, 0.12)) open.add(r.int(0, 5));
    const need = (Math.abs(hop) * SIX) / TURN;
    rings.push({ d: far + speed() * (need + ramp(h, 0.42, 0.2)) + 46, open, at });
    lastOpen = at;
  }
  ctx.say('按住左邊或右邊繞著六角形轉，從牆的缺口鑽過去。');
  const sector = (a) => ((Math.floor(a / SIX) % 6) + 6) % 6;
  return {
    timed: true,
    css: 'pointer',
    keys: KEYS,
    down(p) { hold = p.x < W / 2 ? -1 : 1; },
    move(p) { if (p.down && hold) hold = p.x < W / 2 ? -1 : 1; },
    up() { hold = 0; },
    bot() {
      if (over) return { hold: [] };
      const q = rings.find((o) => o.d + 34 > ME - 8);
      if (!q) return { hold: [] };
      let best = 99;
      for (const o of q.open) { const c = (o + 0.5) * SIX; const d = Math.atan2(Math.sin(c - me), Math.cos(c - me)); if (Math.abs(d) < Math.abs(best)) best = d; }
      return { hold: Math.abs(best) < 0.16 ? [] : [best < 0 ? 'ArrowLeft' : 'ArrowRight'] };
    },
    update(dt) {
      beat += dt;
      spin += turnV * dt * (over ? 0.3 : 1);
      if (over) return;
      t += dt;
      hue += dt * 14;
      safe = Math.max(0, safe - dt);
      flip -= dt;
      if (flip <= 0) { flip = r.range(2.2, 4.5); turnV = r.pick([1, -1]) * ramp(Math.min(9, hard()), 0.35, 1.5) * r.range(0.6, 1.1); }
      while (rings.length < 7) add();
      const d = ctx.keys.has('ArrowLeft') ? -1 : ctx.keys.has('ArrowRight') ? 1 : hold;
      const v = speed();
      for (const q of rings) q.d -= v * dt;
      const near = rings.find((q) => q.d < ME + 14 && q.d + 34 > ME - 6);
      const old = me;
      me += d * TURN * dt;
      if (near && !near.open.has(sector(me)) && !safe) {
        if (near.open.has(sector(old))) me = old; // 從旁邊擦到牆，擋住就好
        else {
          lives--;
          ctx.audio.boom();
          ctx.fx.spray(W / 2, H / 2, 26, { color: ['#fff', '#FFCF33'], speed: 420, g: 0 });
          if (lives <= 0) { over = true; ctx.fail(free ? '撞牆了。' : `撞牆了，還差 ${Math.ceil(goal - t)} 秒。`); return; }
          safe = 1.6;
          rings = rings.filter((q) => q.d > 420);
        }
      }
      const before = rings.length;
      rings = rings.filter((q) => q.d > 26);
      if (rings.length < before) ctx.audio.tone({ f: 260 + (Math.floor(t * 2) % 5) * 60, t: 0.07, type: 'square', gain: 0.08 });
      if (free) ctx.score(Math.floor(t));
      ctx.setProgress(t / goal);
      if (t >= goal) { over = true; rings = []; ctx.finish(`撐過 ${goal} 秒，頭還沒暈。`); }
    },
    draw(g) {
      const tone = (l, s = 62) => `hsl(${hue % 360} ${s}% ${l}%)`;
      const pump = 1 + Math.max(0, Math.sin(beat * 7)) * 0.035;
      g.save(); g.translate(W / 2, H / 2); g.scale(pump, pump); g.rotate(spin);
      for (let k = 0; k < 6; k++) { g.fillStyle = tone(k % 2 ? 24 : 30); g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(k * SIX) * 900, Math.sin(k * SIX) * 900); g.lineTo(Math.cos((k + 1) * SIX) * 900, Math.sin((k + 1) * SIX) * 900); g.fill(); }
      g.lineJoin = 'round';
      for (const q of rings) {
        if (q.d > 640) continue;
        const [a, b] = [Math.max(50, q.d), Math.max(50, q.d + 34)];
        g.fillStyle = tone(lerp(74, 58, clamp(q.d / 600)), 85);
        for (let k = 0; k < 6; k++) { if (q.open.has(k)) continue; const [c, s, c2, s2] = [Math.cos(k * SIX), Math.sin(k * SIX), Math.cos((k + 1) * SIX), Math.sin((k + 1) * SIX)]; g.beginPath(); g.moveTo(c * a, s * a); g.lineTo(c2 * a, s2 * a); g.lineTo(c2 * b, s2 * b); g.lineTo(c * b, s * b); g.closePath(); g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 1.5; g.stroke(); }
      }
      g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(Math.cos(k * SIX) * 56, Math.sin(k * SIX) * 56); g.closePath(); g.fillStyle = tone(18); g.fill(); g.strokeStyle = tone(74, 85); g.lineWidth = 7; g.stroke();
      if (!safe || Math.floor(beat * 12) % 2) { g.save(); g.rotate(me); g.fillStyle = '#fff'; g.strokeStyle = tone(14); g.lineWidth = 3; g.beginPath(); g.moveTo(ME + 13, 0); g.lineTo(ME - 9, -14); g.lineTo(ME - 9, 14); g.closePath(); g.fill(); g.stroke(); g.restore(); }
      g.restore();
      plate(g, 780, 14, 166, 46, free ? `${t.toFixed(1)} 秒` : `${t.toFixed(1)} / ${goal}`, { size: 24 });
      if (!free) hearts(g, 40, 36, lives, 3);
      if (t < 2.5) { text(g, '◀ 按這邊', 150, 640, { size: 30 }); text(g, '按這邊 ▶', 810, 640, { size: 30 }); }
    },
  };
}
