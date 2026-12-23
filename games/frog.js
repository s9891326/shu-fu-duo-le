import { Scene } from '../js/core/scene.js';
import { Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, ramp, W, H } from '../js/core/util.js';

// 從上到下每一排是什麼。H 荷葉岸、W 河、G 草地、R 馬路
const MAPS = [
  'HGGRRGGRRGGG', 'HGRRRGGRRRGG', 'HGRRRRGRRRRG', 'HWWGRRRGRRRG', 'HWWWGRRRRGRG',
  'HWWWGRRGRRRG', 'HWWWWGRRRRRG', 'HWWGWWGRRRRG', 'HWWWWGRRRRRG', 'HWWWWWGRRRRG',
];
const HOMES = [2, 3, 3, 3, 3, 4, 4, 4, 5, 5];
const C = 56;
const Y0 = 48;
const LIVES = 4;
const HOP = 0.13;

export const needs = () => ({
  assets: ['frog/frog.svg', 'frog/jump.svg', 'frog/flat.svg', 'frog/log.svg', 'frog/turtle.svg', 'goldfish/leaf.svg', 'parking/red.svg',
    ...[1, 2, 3, 4, 5].map((i) => `parking/car-${i}.svg`), ...[1, 2, 3].map((i) => `parking/truck-${i}.svg`)],
});

export default function frog(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  const map = MAPS[lv];
  const speed = ramp(lv, 0.85, 1.5);
  let round = 0;
  let sent = 0;
  const homes = Array.from({ length: HOMES[lv] }, (_, i) => ({ x: (W * (i + 0.5)) / HOMES[lv], got: 0 }));
  const lanes = [...map].map((kind, i) => {
    const lane = { kind, y: Y0 + (i + 0.5) * C, dir: i % 2 ? 1 : -1, v: 0, list: [], span: W + 300 };
    if (kind === 'R') {
      const big = r() < 0.3;
      lane.v = r.range(70, 135) * speed * (big ? 0.75 : 1);
      const len = big ? 150 : 100;
      const n = Math.max(2, Math.round(lane.span / (len + r.range(190, 260) - lv * 6)));
      for (let k = 0; k < n; k++) lane.list.push({ x: (k * lane.span) / n + r.range(-24, 24), len, img: big ? `parking/truck-${r.int(1, 3)}.svg` : r() < 0.15 ? 'parking/red.svg' : `parking/car-${r.int(1, 5)}.svg` });
    }
    if (kind === 'W') {
      const turtle = r() < 0.35;
      lane.v = r.range(45, 80) * speed;
      const len = turtle ? C * 3 : r.pick([190, 230]) - lv * 3;
      const n = Math.round(lane.span / (len + ramp(lv, 110, 165)));
      for (let k = 0; k < n; k++) lane.list.push({ x: (k * lane.span) / n + r.range(-14, 14), len, turtle });
    }
    return lane;
  });
  const me = { x: W / 2, row: 11, from: null, t: 1, face: 0, dead: 0, words: '' };
  const floats = new Floats();
  let life = LIVES;
  let clock = 0;
  let over = false;
  let start = null;
  const scene = new Scene(ctx, paint);
  ctx.say(`${free ? '一直送青蛙過河，送滿一輪車子就變快' : `把 ${homes.length} 隻青蛙送到對岸的荷葉上`}。點哪邊就往哪邊跳，也可以滑動或用方向鍵。`);

  const rowY = (row) => Y0 + (row + 0.5) * C;
  const at = (q, lane) => ((((q.x + clock * lane.v * lane.dir) % lane.span) + lane.span) % lane.span) - 150;
  const pos = () => {
    if (me.t >= 1) return [me.x, rowY(me.row)];
    const t = me.t;
    return [me.from[0] + (me.x - me.from[0]) * t, me.from[1] + (rowY(me.row) - me.from[1]) * t];
  };
  const ride = (row, x) => lanes[row].list.find((q) => Math.abs(at(q, lanes[row]) - x) < q.len / 2 + 6);

  function hop(dx, dy) {
    if (over || me.dead || me.t < 0.75) return;
    const row = me.row + dy;
    const x = me.x + dx * C;
    if (row > 11 || x < 20 || x > W - 20) return;
    me.from = pos();
    me.x = x;
    me.row = row;
    me.t = 0;
    me.face = dx ? dx * Math.PI / 2 : dy < 0 ? 0 : Math.PI;
    ctx.audio.tone({ f: 260, to: 520, t: 0.09, gain: 0.25, type: 'triangle' });
  }
  function die(words, wet) {
    if (me.dead || over) return;
    me.dead = 0.001;
    me.wet = wet;
    life--;
    const [x, y] = pos();
    ctx.audio.hurt();
    if (wet) { ctx.audio.hit({ f: 700, q: 0.5, t: 0.35, gain: 0.5 }); ctx.fx.spray(x, y, 20, { color: ['#fff', '#BFE9F8'], speed: 260, g: 600, r: 7, up: 120 }); } else ctx.fx.spray(x, y, 12, { color: ['#fff', '#6CBF4B'], speed: 220, kind: 'star', r: 14 });
    floats.add(words, clamp(x, 120, 840), y - 30, '#fff', 34);
    me.words = words;
    if (!life) { over = true; ctx.fail(free ? `${words}，撐到第 ${round + 1} 輪。` : `${words}，送到家 ${homes.filter((h) => h.got).length} 隻，還差 ${homes.filter((h) => !h.got).length} 隻。`); }
  }
  function reset() { Object.assign(me, { x: W / 2, row: 11, from: null, t: 1, face: 0, dead: 0 }); }
  function land() {
    const lane = lanes[me.row];
    if (lane.kind === 'H') {
      const h = homes.find((q) => Math.abs(q.x - me.x) < 54);
      if (!h || h.got) { die(h ? '這片有人坐了' : '沒跳上荷葉', true); return; }
      h.got = 0.001;
      const n = homes.filter((q) => q.got).length;
      ctx.audio.coin(n * 2);
      ctx.fx.sparkle(h.x, lane.y, 6, 40);
      floats.add('到家！', h.x, lane.y + 50, '#FFCF33', 36);
      ctx.setProgress(n / homes.length);
      if (free) ctx.score(++sent);
      if (free && n === homes.length) {
        round++;
        for (const q of homes) q.got = 0;
        for (const q of lanes) q.v *= 1.1;
        life = Math.min(LIVES, life + 1);
        ctx.audio.step();
        floats.add(`第 ${round + 1} 輪，變快了`, 480, 340, '#FFCF33', 50);
        reset();
        return;
      }
      if (n === homes.length) { over = true; ctx.finish('青蛙全部到家了。'); } else reset();
    } else if (lane.kind === 'W' && !ride(me.row, me.x)) die('噗通', true);
  }

  return {
    get state() { return { me, lanes, homes, over, at, ride, C, HOP, clock }; },
    timed: true,
    css: 'pointer',
    keys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'],
    key(code) {
      const d = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[code];
      hop(...d);
    },
    down(p) { start = [p.x, p.y]; },
    up(p) {
      if (!start) return;
      const [x, y] = pos();
      // 有滑動就看滑的方向，沒有就看點在青蛙的哪一邊
      const slid = Math.hypot(p.x - start[0], p.y - start[1]) > 30;
      const dx = slid ? p.x - start[0] : p.x - x;
      const dy = slid ? p.y - start[1] : p.y - y;
      start = null;
      if (Math.abs(dx) > Math.abs(dy)) hop(Math.sign(dx), 0); else hop(0, Math.sign(dy) || -1);
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const h of homes) if (h.got) h.got = Math.min(1, h.got + dt * 4);
      if (me.dead) { me.dead += dt; if (me.dead > 0.9 && !over) reset(); return; }
      if (over) return;
      if (me.t < 1) {
        me.t = Math.min(1, me.t + dt / HOP);
        if (me.t >= 1) land();
      }
      if (me.dead || over) return;
      const lane = lanes[me.row];
      if (me.t >= 1 && lane.kind === 'W') {
        me.x += lane.v * lane.dir * dt;
        if (me.x < 6 || me.x > W - 6) die('被水漂走了', true);
        else if (!ride(me.row, me.x)) die('噗通', true);
      }
      const [x, y] = pos();
      for (const q of lanes) {
        if (q.kind !== 'R' || Math.abs(q.y - y) > C * 0.6) continue;
        if (q.list.some((c) => Math.abs(at(c, q) - x) < c.len / 2 + 11)) { die('被車子壓扁', false); return; }
      }
    },
    draw(g) {
      scene.draw(g);
      for (const lane of lanes) {
        for (const q of lane.list) {
          const x = at(q, lane);
          if (x < -160 || x > W + 160) continue;
          if (lane.kind === 'W') {
            const bob = Math.sin(clock * 2 + q.x) * 1.5;
            if (q.turtle) {
              for (let i = -1; i <= 1; i++) {
                g.save();
                g.translate(x + i * C, lane.y + bob + Math.sin(clock * 5 + i) * 1.5);
                g.scale(-lane.dir, 1);
                g.drawImage(ctx.img('frog/turtle.svg'), -27, -27, 54, 54);
                g.restore();
              }
            } else g.drawImage(ctx.img('frog/log.svg'), x - q.len / 2, lane.y - 25 + bob, q.len, 50);
          } else {
            g.save();
            g.translate(x, lane.y);
            g.scale(lane.dir, 1);
            g.drawImage(ctx.img(q.img), -q.len / 2, -25, q.len, 50);
            g.restore();
          }
        }
      }
      for (const h of homes) if (h.got) toad(g, 'frog', h.x, lanes[0].y, 0, 50 * (0.6 + h.got * 0.4));
      if (!me.dead) {
        const [x, y] = pos();
        const up = Math.sin(Math.min(1, me.t) * Math.PI);
        toad(g, me.t < 1 ? 'jump' : 'frog', x, y - up * 8, me.face, 52 + up * 12);
      } else if (!me.wet) toad(g, 'flat', ...pos(), 0, 58);
      hearts(g, 34, 24, life, LIVES, 34);
      plate(g, 800, 4, 144, 40, free ? `${sent} 隻` : `${homes.filter((h) => h.got).length} / ${homes.length} 隻`, { size: 23 });
      floats.draw(g);
    },
  };

  function toad(g, name, x, y, a, s) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.drawImage(ctx.img(`frog/${name}.svg`), -s / 2, -s / 2, s, s);
    g.restore();
  }

  function paint(g) {
    g.fillStyle = '#1F7A55';
    g.fillRect(0, 0, W, H);
    lanes.forEach(({ kind, y }, i) => {
      const top = y - C / 2;
      g.fillStyle = { H: '#3FA6D6', W: '#4DB4E2', G: '#7CCB58', R: '#5B6B72' }[kind];
      g.fillRect(0, top, W, C + 1);
      if (kind === 'G') {
        g.fillStyle = 'rgba(31,122,85,.35)';
        for (let x = (i * 37) % 60; x < W; x += 60) { g.beginPath(); g.moveTo(x, top + 34); g.lineTo(x + 4, top + 22); g.lineTo(x + 8, top + 34); g.lineTo(x + 13, top + 25); g.lineTo(x + 16, top + 34); g.fill(); }
        g.fillStyle = 'rgba(18,52,59,.16)';
        g.fillRect(0, top + C - 5, W, 5);
      }
      if (kind === 'W' || kind === 'H') {
        g.strokeStyle = 'rgba(255,255,255,.35)';
        g.lineWidth = 3;
        g.lineCap = 'round';
        g.beginPath();
        for (let x = (i * 53) % 110; x < W; x += 110) { g.moveTo(x, top + 16 + (x % 3) * 8); g.quadraticCurveTo(x + 11, top + 9 + (x % 3) * 8, x + 22, top + 16 + (x % 3) * 8); }
        g.stroke();
      }
      if (kind === 'R' && lanes[i + 1]?.kind === 'R') {
        g.fillStyle = 'rgba(255,255,255,.65)';
        for (let x = 20; x < W; x += 80) g.fillRect(x, top + C - 2, 40, 4);
      }
      if (i && lanes[i - 1].kind !== kind && !(kind === 'W' && lanes[i - 1].kind === 'H')) { g.fillStyle = '#12343B'; g.fillRect(0, top - 2, W, 4); }
    });
    for (const h of homes) g.drawImage(ctx.img('goldfish/leaf.svg'), h.x - 38, lanes[0].y - 36, 76, 76);
  }
}
