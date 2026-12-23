import { pic } from '../js/core/kit.js';
import { blink, turn } from '../js/core/arcade.js';
import { Floats, hearts, plate } from '../js/core/hud.js';
import { ramp, rampInt, TAU, W, H } from '../js/core/util.js';

export const needs = () => ({ assets: ['rocks/bg.svg', 'rocks/ship.svg', 'rocks/rock-1.svg', 'rocks/rock-2.svg', 'rocks/rock-3.svg'] });
const SIZE = [0, 20, 34, 54];

export default function rocks(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  let wave = 1;
  const many = free ? 3 : rampInt(ctx.level, 3, 9);
  const fast = () => (free ? Math.min(150, 55 + wave * 7) : ramp(ctx.level, 55, 110));
  const make = (x, y, size) => { const a = r() * TAU; const v = fast() * r.range(0.7, 1.2) * [0, 1.7, 1.3, 1][size]; return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size, r: SIZE[size], a: r() * TAU, spin: r.range(-1, 1), kind: r.int(1, 3) }; };
  const send = (n) => Array.from({ length: n }, () => { const a = r() * TAU; return make(480 + Math.cos(a) * 420, 360 + Math.sin(a) * 300, 3); });
  let list = send(many);
  const floats = new Floats();
  const all = many * 7;
  let broken = 0;
  const me = { x: 480, y: 360, vx: 0, vy: 0, a: -Math.PI / 2, safe: 2 };
  let shots = [];
  let cool = 0;
  let lives = 3;
  let clock = 0;
  let over = false;
  let mouse = true;
  const wrap = (q, m = 0) => { q.x = ((q.x + m + W + m * 2) % (W + m * 2)) - m; q.y = ((q.y + m + H + m * 2) % (H + m * 2)) - m; };
  ctx.say('飛船會對著你指的方向開火，按住就往前飛。把隕石全部打碎。' + (free ? '碎完一波還有下一波。' : ''));
  return {
    timed: true,
    css: 'crosshair',
    keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp'],
    move() { mouse = true; },
    bot() {
      if (over) return null;
      // 對著最快撞上來的那顆開火，太近就躲
      const eta = (q) => { const [dx, dy] = [q.x - me.x, q.y - me.y]; const d = Math.hypot(dx, dy) - q.r; const v = -(dx * q.vx + dy * q.vy) / (Math.hypot(dx, dy) || 1); return d / (60 + Math.max(0, v)); };
      const q = [...list].sort((a, b) => eta(a) - eta(b))[0];
      const t = Math.hypot(q.x - me.x, q.y - me.y) / 640;
      return { move: [q.x + (q.vx - me.vx) * t, q.y + (q.vy - me.vy) * t] };
    },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      const k = (c) => ctx.keys.has(c);
      if (k('ArrowLeft') || k('ArrowRight') || k('ArrowUp')) mouse = false;
      if (mouse) me.a = turn(me.a, Math.atan2(p.y - me.y, p.x - me.x), 9 * dt); else me.a += ((k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0)) * 4.4 * dt;
      const push = mouse ? p.down && Math.hypot(p.x - me.x, p.y - me.y) > 40 : k('ArrowUp');
      if (push) { me.vx += Math.cos(me.a) * 420 * dt; me.vy += Math.sin(me.a) * 420 * dt; ctx.fx.add({ x: me.x - Math.cos(me.a) * 30, y: me.y - Math.sin(me.a) * 30, vx: -Math.cos(me.a) * 160, vy: -Math.sin(me.a) * 160, r: 6, life: 0.3, color: r() < 0.5 ? '#FFCF33' : '#FF9F4A' }); }
      const drag = Math.exp(-dt * 0.9);
      me.vx *= drag;
      me.vy *= drag;
      me.x += me.vx * dt;
      me.y += me.vy * dt;
      wrap(me);
      me.safe = Math.max(0, me.safe - dt);
      cool -= dt;
      if (cool <= 0) { cool = 0.26; shots.push({ x: me.x + Math.cos(me.a) * 30, y: me.y + Math.sin(me.a) * 30, vx: Math.cos(me.a) * 640 + me.vx, vy: Math.sin(me.a) * 640 + me.vy, t: 0.85 }); ctx.audio.tone({ f: 760, to: 260, t: 0.09, type: 'square', gain: 0.05 }); }
      for (const q of list) { q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.spin * dt; wrap(q, 40); }
      const born = [];
      shots = shots.filter((s) => {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.t -= dt;
        wrap(s);
        const q = list.find((o) => !o.dead && Math.hypot(o.x - s.x, o.y - s.y) < o.r + 5);
        if (!q) return s.t > 0;
        q.dead = true;
        broken++;
        ctx.audio.crumble();
        ctx.fx.spray(q.x, q.y, 6 + q.size * 4, { color: ['#A98B78', '#D8C2B0', '#fff'], speed: 200, kind: 'chip', r: 6, g: 0 });
        if (q.size > 1) born.push(make(q.x, q.y, q.size - 1), make(q.x, q.y, q.size - 1));
        ctx.setProgress(broken / all);
        if (free) ctx.score(broken);
        return false;
      });
      list = list.filter((q) => !q.dead).concat(born);
      if (!list.length && free) {
        wave++;
        list = send(Math.min(12, 2 + wave));
        me.safe = Math.max(me.safe, 2);
        if (wave % 2 && lives < 3) lives++;
        ctx.audio.step();
        floats.add(`第 ${wave} 波`, 480, 260, '#FFCF33', 60);
        return;
      }
      if (!list.length) { over = true; ctx.finish('隕石全部打碎了。'); return; }
      if (me.safe || !list.some((q) => Math.hypot(q.x - me.x, q.y - me.y) < q.r + 16)) return;
      lives--;
      ctx.audio.boom();
      ctx.fx.spray(me.x, me.y, 24, { color: ['#FFCF33', '#E8533F', '#fff'], speed: 320, g: 0 });
      if (!lives) { over = true; ctx.fail(free ? `飛船撞壞了，撐到第 ${wave} 波。` : `飛船撞壞了，還剩 ${list.length} 顆。`); return; }
      Object.assign(me, { x: 480, y: 360, vx: 0, vy: 0, safe: 2.5 });
    },
    draw(g) {
      g.drawImage(ctx.img('rocks/bg.svg'), 0, 0, W, H);
      for (const q of list) pic(g, ctx.img(`rocks/rock-${q.kind}.svg`), q.x, q.y, q.r * 2.25, { a: q.a });
      g.fillStyle = '#FFF3A8';
      for (const s of shots) { g.beginPath(); g.arc(s.x, s.y, 5, 0, TAU); g.fill(); }
      if (lives && !blink(me.safe, clock)) pic(g, ctx.img('rocks/ship.svg'), me.x, me.y, 62, { a: me.a + Math.PI / 2 });
      hearts(g, 40, 30, lives, 3);
      plate(g, 800, 8, 144, 42, free ? `${broken} 顆` : `剩 ${list.length} 顆`, { size: 23 });
      floats.draw(g);
    },
  };
}
