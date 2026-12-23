import { pic, tile } from '../js/core/kit.js';
import { KEYS } from '../js/core/arcade.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, W, H } from '../js/core/util.js';

const PADS = [1, 1, 1, 2, 2, 2, 2, 3, 3, 3];
const SAFE_V = 78;
const SAFE_X = 46;
export const needs = () => ({ assets: ['lander/ship.svg', 'lander/bg.svg'] });

export default function lander(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const n = PADS[lv];
  const wide = ramp(lv, 150, 92);
  const pull = ramp(lv, 62, 88);
  const wind = lv > 4 ? r.pick([-1, 1]) * ramp(lv, 4, 16) : 0;
  const pads = Array.from({ length: n }, (_, i) => { const s = 960 / n; return { x: s * (i + 0.5) + r.range(-1, 1) * (s / 2 - wide / 2 - 30), y: r.range(470, 650), w: wide, got: false }; });
  // 地形：平台之間高低起伏的山
  const land = [[0, r.range(420, 560)]];
  for (const q of pads) {
    const from = land.at(-1);
    const gap = q.x - q.w / 2 - from[0];
    for (let k = 1; k < Math.max(1, Math.round(gap / 60)); k++) land.push([from[0] + (gap * k) / Math.round(gap / 60), clamp(from[1] + (q.y - from[1]) * (k / Math.round(gap / 60)) + r.range(-90, 60), 380, 690)]);
    land.push([q.x - q.w / 2, q.y], [q.x + q.w / 2, q.y]);
  }
  const from = land.at(-1);
  const m = Math.max(2, Math.round((W - from[0]) / 60));
  for (let k = 1; k <= m; k++) land.push([from[0] + ((W - from[0]) * k) / m, clamp(from[1] + r.range(-110, 50) * (k < m ? 1 : 0.5), 380, 690)]);
  const ground = (x) => { for (let i = 1; i < land.length; i++) if (x <= land[i][0]) { const [a, b] = [land[i - 1], land[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); } return 700; };
  const birth = () => ({ x: r.range(120, 840), y: 80, vx: r.range(-30, 30), vy: 0, fuel: 1, up: 0, side: 0 });
  let me = birth();
  let lives = 3;
  let wait = 0;
  let over = false;
  let soft = true;
  const floats = new Floats();
  ctx.say(`按住畫面就往上噴，按在飛船左邊或右邊還會往那邊飄。輕輕降落在黃色平台${n > 1 ? `，${n} 座都要` : '上'}。`);
  function touch() {
    const q = pads.find((o) => Math.abs(o.x - me.x) < o.w / 2 - 12 && Math.abs(o.y - me.y - 36) < 14);
    const calm = me.vy < SAFE_V && Math.abs(me.vx) < SAFE_X;
    if (q && calm && !q.got) {
      if (me.vy > 26) soft = false;
      q.got = true;
      const k = pads.filter((o) => o.got).length;
      ctx.setProgress(k / n);
      ctx.audio.coin(6);
      ctx.fx.sparkle(me.x, me.y, 8, 50);
      floats.add(me.vy < 26 ? '超輕！' : '降落成功', me.x, me.y - 50);
      if (k === n) { over = true; me.vx = me.vy = 0; if (soft) ctx.event('softly'); ctx.finish('平安降落。'); return; }
      Object.assign(me, { y: q.y - 38, vy: -70, vx: 0, fuel: 1 });
      return;
    }
    if (q?.got && calm) { me.y = q.y - 38; me.vy = -70; return; }
    lives--;
    ctx.audio.boom();
    ctx.fx.spray(me.x, me.y, 30, { color: ['#FFCF33', '#E8533F', '#fff'], speed: 340, g: 120 });
    floats.add(q ? (me.vy >= SAFE_V ? '太快了' : '太歪了') : '撞山了', clamp(me.x, 120, 840), me.y - 60, '#FF7A6B', 40);
    if (!lives) { over = true; me.gone = true; ctx.fail(q ? '降落速度太快了，靠近時多噴幾下。' : '要降落在黃色平台上。'); return; }
    wait = 1.1;
    me.gone = true;
  }
  return {
    timed: true,
    css: 'pointer',
    keys: KEYS,
    bot() {
      if (over || wait > 0) return { hold: [] };
      const q = pads.filter((o) => !o.got).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      const dx = q.x - me.x;
      // 先飛過去再慢慢降；路上的山要比最高點還高
      const high = Math.min(...Array.from({ length: 13 }, (_, i) => ground(clamp(me.x - Math.sign(dx) * 30 + (dx * i) / 12, 0, 959))));
      const far = Math.abs(dx) > q.w / 2 - 28;
      const drop = far ? clamp((high - 130 - me.y) * 0.6, -70, 70) : clamp((q.y - 40 - me.y) * 0.5, 20, 70);
      const vx = clamp(dx * 0.6, -95, 95);
      const hold = [];
      if (me.vy > drop) hold.push('ArrowUp');
      if (vx - me.vx > 7) hold.push('ArrowRight'); else if (vx - me.vx < -7) hold.push('ArrowLeft');
      return { hold };
    },
    update(dt, p) {
      floats.update(dt);
      if (over) return;
      if (wait > 0) { wait -= dt; if (wait <= 0) me = birth(); return; }
      const k = (c) => (ctx.keys.has(c) ? 1 : 0);
      me.up = p.down || k('ArrowUp') ? 1 : 0;
      me.side = p.down && Math.abs(p.x - me.x) > 50 ? Math.sign(p.x - me.x) : k('ArrowRight') - k('ArrowLeft');
      if (me.fuel <= 0) me.up = me.side = 0;
      me.fuel = Math.max(0, me.fuel - dt * (me.up * 0.05 + Math.abs(me.side) * 0.018));
      me.vy += (pull - me.up * 190) * dt;
      me.vx += (me.side * 95 + wind) * dt;
      me.x = clamp(me.x + me.vx * dt, 30, W - 30);
      me.y = Math.max(40, me.y + me.vy * dt);
      if (me.y === 40) me.vy = Math.max(0, me.vy);
      if (me.up) { ctx.fx.add({ x: me.x + (r() - 0.5) * 12, y: me.y + 36, vx: (r() - 0.5) * 60, vy: 220, r: 7, life: 0.25, color: r() < 0.5 ? '#FFCF33' : '#FF9F4A' }); if (r() < dt * 14) ctx.audio.hit({ f: 300, q: 0.7, t: 0.12, gain: 0.14 }); }
      if (me.side) ctx.fx.add({ x: me.x - me.side * 34, y: me.y, vx: -me.side * 160, vy: 0, r: 4, life: 0.2, color: '#fff' });
      if (me.y + 36 > ground(me.x) || me.y + 28 > ground(clamp(me.x - 24, 0, 959)) || me.y + 28 > ground(clamp(me.x + 24, 0, 959))) touch();
    },
    draw(g) {
      g.drawImage(ctx.img('lander/bg.svg'), 0, 0, W, H);
      g.beginPath();
      g.moveTo(-10, H + 10);
      for (const [x, y] of land) g.lineTo(x, y);
      g.lineTo(W + 10, land.at(-1)[1]);
      g.lineTo(W + 10, H + 10);
      g.fillStyle = '#8A86B8';
      g.fill();
      g.strokeStyle = '#12343B';
      g.lineWidth = 6;
      g.lineJoin = 'round';
      g.stroke();
      for (const q of pads) tile(g, q.x - q.w / 2, q.y - 4, q.w, 18, q.got ? '#6CBF4B' : '#FFCF33', { r: 6 });
      if (!me.gone) pic(g, ctx.img('lander/ship.svg'), me.x, me.y, 76, { a: clamp(me.vx / 500, -0.2, 0.2) });
      hearts(g, 40, 30, lives, 3);
      const fast = me.vy >= SAFE_V;
      plate(g, 180, 8, 210, 42, `下降 ${Math.max(0, Math.round(me.vy))}`, { size: 23, fill: fast ? '#FF7A6B' : '#BFE3A8' });
      plate(g, 402, 8, 170, 42, `橫移 ${Math.abs(Math.round(me.vx))}`, { size: 23, fill: Math.abs(me.vx) >= SAFE_X ? '#FF7A6B' : '#BFE3A8' });
      text(g, '燃料', 632, 30, { size: 23 });
      bar(g, 670, 18, 180, 24, me.fuel, me.fuel < 0.25 ? '#E8533F' : '#FFCF33');
      if (wind) text(g, wind > 0 ? '風 →' : '← 風', 900, 30, { size: 23 });
      floats.draw(g);
    },
  };
}
