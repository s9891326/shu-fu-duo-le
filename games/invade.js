import { pic } from '../js/core/kit.js';
import { blink, safest } from '../js/core/arcade.js';
import { Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, ramp, W, H } from '../js/core/util.js';

// [幾欄, 幾排]
const LEVELS = [[8, 3], [8, 4], [9, 4], [9, 4], [10, 4], [10, 4], [10, 5], [10, 5], [11, 5], [11, 5]];
export const needs = () => ({ assets: ['rocks/bg.svg', 'invade/ship.svg', 'invade/ufo.svg', 'invade/alien-1.svg', 'invade/alien-2.svg', 'invade/alien-3.svg'] });

export default function invade(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  let wave = 0;
  const hard = () => (free ? Math.min(9, wave) : ctx.level); // 無限模式一波比一波兇
  let [cols, rows] = LEVELS[hard()];
  const line = () => Array.from({ length: cols * rows }, (_, i) => ({ c: i % cols, r: Math.floor(i / cols), kind: 1 + (Math.floor(i / cols) % 3), dead: false }));
  let aliens = line();
  let total = aliens.length;
  let kills = 0;
  const pack = { x: 480 - (cols - 1) * 33, y: 100, dir: 1 };
  const me = { x: 480, y: 664, safe: 0 };
  let shots = [];
  let bombs = [];
  let ufo = null;
  let ufoWait = 9;
  let cool = 0;
  let lives = 3;
  let clock = 0;
  let over = false;
  let hop = 0;
  const floats = new Floats();
  // 四座掩體，一小塊一小塊打掉
  const walls = [];
  const buildWalls = () => { walls.length = 0; for (let k = 0; k < 4; k++) for (let y = 0; y < 3; y++) for (let x = 0; x < 6; x++) if (!(y === 2 && x > 1 && x < 4)) walls.push({ x: 150 + k * 220 - 40 + x * 16, y: 560 + y * 16 }); };
  buildWalls();
  const at = (q) => [pack.x + q.c * 66, pack.y + q.r * 54];
  const alive = () => aliens.filter((q) => !q.dead);
  const speed = () => (ramp(hard(), 28, 62) + (free ? Math.max(0, wave - 9) * 5 : 0)) * (1 + (1 - alive().length / total) * 2.4);
  ctx.say('左右移動，砲會自己發射。在外星人走到地面之前全部打下來。' + (free ? '打完一波還有下一波。' : ''));
  const crumble = (b) => { const i = walls.findIndex((q) => Math.abs(q.x + 8 - b.x) < 11 && Math.abs(q.y + 8 - b.y) < 13); if (i < 0) return false; ctx.fx.spray(walls[i].x + 8, walls[i].y + 8, 3, { color: '#7FD6B0', speed: 100 }); walls.splice(i, 1); return true; };
  return {
    timed: true,
    css: 'ew-resize',
    keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'],
    bot() {
      const list = alive();
      if (over || !list.length) return null;
      const v = speed() * pack.dir;
      const low = list.map((q) => at(q)).sort((a, b) => b[1] - a[1] || Math.abs(a[0] - me.x) - Math.abs(b[0] - me.x))[0];
      const lead = low[0] + (v * (me.y - low[1])) / 620;
      const near = bombs.filter((b) => b.y > 380).map((b) => ({ x: b.x, y: b.y, vy: b.v, r: 8 }));
      const spots = Array.from({ length: 37 }, (_, i) => ({ x: 50 + i * 24, y: me.y }));
      return { move: [safest(me, spots, near, { speed: 480, r: 34, span: 0.8, room: 14, prefer: (q) => -Math.abs(q.x - lead) * 0.2 }).x, 640] };
    },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      const left = ctx.keys.has('ArrowLeft') || ctx.keys.has('KeyA');
      const right = ctx.keys.has('ArrowRight') || ctx.keys.has('KeyD');
      if (left || right) me.x += (right - left) * 480 * dt; else if (p.touch ? p.down : p.inside) me.x += clamp(p.x - me.x, -560 * dt, 560 * dt);
      me.x = clamp(me.x, 44, W - 44);
      me.safe = Math.max(0, me.safe - dt);
      cool -= dt;
      if (cool <= 0) { cool = 0.42; shots.push({ x: me.x, y: me.y - 34 }); ctx.audio.tone({ f: 900, to: 300, t: 0.1, type: 'square', gain: 0.07 }); }
      const list = alive();
      const xs = list.map((q) => at(q)[0]);
      pack.x += pack.dir * speed() * dt;
      if ((pack.dir > 0 && Math.max(...xs) > W - 50) || (pack.dir < 0 && Math.min(...xs) < 50)) { pack.dir = -pack.dir; pack.y += 20; }
      hop += dt * speed() * 0.05;
      if (list.some((q) => at(q)[1] > 600)) { over = true; ctx.fail(free ? `外星人登陸了，守到第 ${wave + 1} 波。` : `外星人登陸了，還剩 ${list.length} 隻。`); return; }
      if (r() < dt * ramp(hard(), 0.5, 1.7)) { const q = r.pick(list); if (bombs.length < 6) { const [x, y] = at(q); bombs.push({ x, y: y + 24, v: ramp(hard(), 210, 330) }); } }
      ufoWait -= dt;
      if (ufoWait <= 0 && !ufo) { ufo = { x: -80, v: 150 }; ufoWait = r.range(14, 22); }
      if (ufo) { ufo.x += ufo.v * dt; if (ufo.x > W + 80) ufo = null; }
      shots = shots.filter((s) => {
        s.y -= 620 * dt;
        if (s.y < 20 || crumble(s)) return false;
        if (ufo && Math.abs(ufo.x - s.x) < 52 && Math.abs(48 - s.y) < 26) { ctx.event('ufo'); floats.add('打中飛碟，多一條命！', 480, 90, '#FFCF33', 34); lives = Math.min(4, lives + 1); ctx.audio.coin(8); ctx.fx.spray(ufo.x, 48, 20, { color: ['#F2789F', '#FFCF33'], speed: 300 }); ufo = null; return false; }
        const hit = list.find((q) => { const [x, y] = at(q); return !q.dead && Math.abs(x - s.x) < 30 && Math.abs(y - s.y) < 24; });
        if (!hit) return true;
        hit.dead = true;
        kills++;
        if (free) ctx.score(kills);
        const [x, y] = at(hit);
        ctx.audio.pop();
        ctx.fx.spray(x, y, 12, { color: [['#6CBF4B', '#B497D6', '#FF9F4A'][hit.kind - 1], '#fff'], speed: 240 });
        ctx.setProgress(aliens.filter((q) => q.dead).length / total);
        return false;
      });
      if (!alive().length && free) {
        wave++;
        [cols, rows] = LEVELS[hard()];
        aliens = line();
        total = aliens.length;
        Object.assign(pack, { x: 480 - (cols - 1) * 33, y: 100 + Math.min(60, Math.max(0, wave - 5) * 10), dir: 1 });
        bombs = [];
        if (wave % 3 === 0) buildWalls();
        ctx.audio.step();
        floats.add(`第 ${wave + 1} 波`, 480, 380, '#FFCF33', 60);
        return;
      }
      if (!alive().length) { over = true; ctx.finish('外星人全部打跑了。'); return; }
      bombs = bombs.filter((b) => {
        b.y += b.v * dt;
        if (b.y > 710 || crumble(b)) return false;
        if (me.safe || Math.abs(b.x - me.x) > 36 || Math.abs(b.y - me.y) > 24) return true;
        lives--;
        me.safe = 1.8;
        ctx.audio.hurt();
        ctx.fx.spray(me.x, me.y, 20, { color: ['#FFCF33', '#E8533F'], speed: 280 });
        if (lives <= 0) { over = true; ctx.fail(free ? `砲台被打壞了，守到第 ${wave + 1} 波。` : `砲台被打壞了，還剩 ${alive().length} 隻。`); }
        return false;
      });
    },
    draw(g) {
      g.drawImage(ctx.img('rocks/bg.svg'), 0, 0, W, H);
      g.fillStyle = '#3E8E5A';
      g.fillRect(0, 694, W, 26);
      g.fillStyle = '#12343B';
      g.fillRect(0, 690, W, 5);
      g.fillStyle = '#7FD6B0';
      for (const q of walls) g.fillRect(q.x, q.y, 16.5, 16.5);
      for (const q of aliens) if (!q.dead) { const [x, y] = at(q); pic(g, ctx.img(`invade/alien-${q.kind}.svg`), x, y + (Math.floor(hop + q.c * 0.5) % 2 ? 4 : 0), 58, { a: Math.sin(hop * 3 + q.c) * 0.06 }); }
      if (ufo) pic(g, ctx.img('invade/ufo.svg'), ufo.x, 48 + Math.sin(clock * 5) * 4, 104);
      g.lineCap = 'round';
      g.lineWidth = 7;
      g.strokeStyle = '#FFCF33';
      for (const s of shots) { g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x, s.y + 16); g.stroke(); }
      g.strokeStyle = '#FF7A6B';
      for (const b of bombs) { g.beginPath(); for (let k = 0; k < 4; k++) g.lineTo(b.x + (k % 2 ? 6 : -6), b.y - k * 8); g.stroke(); }
      if (!blink(me.safe, clock) && lives > 0) pic(g, ctx.img('invade/ship.svg'), me.x, me.y, 80);
      hearts(g, 40, 30, lives, Math.max(3, lives));
      plate(g, 800, 8, 144, 42, free ? `${kills} 隻` : `剩 ${alive().length} 隻`, { size: 23 });
      floats.draw(g);
    },
  };
}
