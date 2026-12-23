import { disc, tile } from '../js/core/kit.js';
import { spread } from '../js/core/arcade.js';
import { Floats, plate } from '../js/core/hud.js';
import { Sling } from '../js/core/sling.js';
import { TAU, W, H } from '../js/core/util.js';

// # 牆、. 草地、s 沙坑、w 水池、T 發球、H 洞口、m 會左右跑的石頭（整排都是它的軌道）
export const MAPS = [
  ['################', '################', '################', '################', '#..............#', '#.T..........H.#', '#..............#', '################', '################', '################', '################', '################'],
  ['################', '################', '#......#########', '#.T....#########', '#......#########', '#......#########', '#..............#', '#............H.#', '#..............#', '################', '################', '################'],
  ['################', '#......##......#', '#.T....##....H.#', '#......##......#', '#......##......#', '#......##......#', '#......##......#', '#..............#', '#..............#', '#..............#', '################', '################'],
  ['################', '################', '#..............#', '#.T.....s......#', '#......sss.....#', '#......sss...H.#', '#.......s......#', '#..............#', '################', '################', '################', '################'],
  ['################', '#..............#', '#............H.#', '#..............#', '#....wwwwww....#', '#....wwwwww....#', '#....wwwwww....#', '#....wwwwww....#', '#..............#', '#.T............#', '#..............#', '################'],
  ['################', '#....#....#....#', '#.T..#....#....#', '#....#....#....#', '#....#....#....#', '#....#....#....#', '#.........#....#', '#.........#....#', '#....#.........#', '#....#.......H.#', '#....#....#....#', '################'],
  ['################', '################', '#......##......#', '#......##......#', '#.T..........H.#', '#......mm......#', '#..............#', '#......##......#', '#......##......#', '################', '################', '################'],
  ['################', '#..............#', '#.T......ww....#', '#........ww....#', '######...ww..###', '######...ss..###', '######...ss..###', '#..............#', '#..H...........#', '#..............#', '#ssss..........#', '################'],
  ['################', '#.....####.....#', '#.T............#', '#.....m........#', '###..#######...#', '###..#######...#', '#........ww....#', '#........ww....#', '#...######..####', '#...######.....#', '#............H.#', '################'],
  ['################', '#..............#', '#.T....##......#', '#......##..ww..#', '####...##..ww..#', '#......##......#', '#..ss..##...####', '#..ss.......####', '#......m.......#', '#......##......#', '#......##....H.#', '################'],
];
const S = 60;
const BR = 11;
const STEP = 1 / 120;
export const needs = () => ({});
const flip = (map) => map.map((row) => [...row].reverse().join(''));

// 一小步：q 是球，t 是現在時間（石頭的位置跟時間有關）
export function step(map, q, t, sound) {
  const cell = (x, y) => map[Math.floor(y / S)]?.[Math.floor(x / S)] || '#';
  const v = Math.hypot(q.vx, q.vy);
  const ground = cell(q.x, q.y);
  if (ground === 'w') return 'wet';
  const k = Math.max(0, v - (120 + v * (ground === 's' ? 5 : 0.55)) * STEP) / (v || 1);
  q.vx *= k;
  q.vy *= k;
  if (Math.hypot(q.x - q.hx, q.y - q.hy) < 17 && v < 620) return 'in';
  const walls = [];
  for (let y = Math.floor((q.y - 20) / S); y <= Math.floor((q.y + 20) / S); y++) for (let x = Math.floor((q.x - 20) / S); x <= Math.floor((q.x + 20) / S); x++) if (cell(x * S + 1, y * S + 1) === '#') walls.push([x * S, y * S, S, S]);
  for (const s of q.stones) walls.push([stone(s, t), s.y, S * s.n, S]);
  q.x += q.vx * STEP;
  q.y += q.vy * STEP;
  for (const [x, y, w, h] of walls) {
    const [cx, cy] = [Math.max(x, Math.min(x + w, q.x)), Math.max(y, Math.min(y + h, q.y))];
    let [dx, dy] = [q.x - cx, q.y - cy];
    let d = Math.hypot(dx, dy);
    if (d >= BR) continue;
    if (!d) { dx = q.x - (x + w / 2); dy = q.y - (y + h / 2); if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; d = Math.hypot(dx, dy) || 1; q.x += (dx / d) * (w / 2); q.y += (dy / d) * (h / 2); }
    const [nx, ny] = [dx / d, dy / d];
    q.x = cx + nx * BR;
    q.y = cy + ny * BR;
    const n = q.vx * nx + q.vy * ny;
    if (n < 0) { q.vx -= 1.8 * n * nx; q.vy -= 1.8 * n * ny; sound?.(-n); }
  }
  return Math.hypot(q.vx, q.vy) < 6 ? 'stop' : null;
}
const stone = (s, t) => s.x + Math.sin(t * 1.4) * s.far;

export default function golf(ctx) {
  const lv = ctx.level;
  const holes = [MAPS[lv], flip(MAPS[(lv + 1) % 10 || 1])];
  const limit = lv < 3 ? 9 : lv < 6 ? 11 : 13;
  const sling = new Sling({ far: 210, power: 5 });
  let at = 0;
  let map = null;
  let ball = null;
  let clock = 0;
  let left = 0;
  let roll = false;
  let used = 0;
  let mine = 0; // 這一洞打了幾桿
  let sink = 0;
  let over = false;
  let safe = null;
  const floats = new Floats();
  function open(k) {
    at = k;
    map = holes[k];
    const find = (c) => { const y = map.findIndex((row) => row.includes(c)); return [(map[y].indexOf(c) + 0.5) * S, (y + 0.5) * S]; };
    const [x, y] = find('T');
    const [hx, hy] = find('H');
    const stones = map.flatMap((row, i) => (row.includes('m') ? [{ x: row.indexOf('m') * S, y: i * S, n: row.split('m').length - 1, far: 110 }] : []));
    ball = { x, y, vx: 0, vy: 0, hx, hy, stones };
    safe = [x, y];
    mine = 0;
    roll = false;
    sink = 0;
  }
  open(0);
  ctx.say(`按住往後拉再放開就揮桿。兩個洞一共 ${limit} 桿以內打完。`);
  return {
    timed: true,
    css: 'grab',
    down(p) { if (!roll && !over && !sink) sling.down(p); },
    move(p) { sling.move(p); },
    up(p) { if (!sling.from) return; const v = sling.up(p); if (!v || roll || over || sink) return; [ball.vx, ball.vy] = v; safe = [ball.x, ball.y]; roll = true; used++; mine++; ctx.audio.hit({ f: 1500, q: 3, t: 0.07, gain: 0.55 }); },
    bot() {
      if (over || roll || sink) return null;
      const far = spread([[Math.floor(ball.hx / S), Math.floor(ball.hy / S)]], (c, q) => !'#w'.includes(map[q]?.[c] || '#'));
      let best = [Infinity, [0, 0]];
      for (let i = 0; i < 72; i++) for (const v of [260, 420, 600, 800, 1030]) {
        const a = Math.atan2(ball.hy - ball.y, ball.hx - ball.x) + (i / 72) * TAU;
        const q = { ...ball, vx: Math.cos(a) * v, vy: Math.sin(a) * v };
        let end = null;
        let t = clock + 0.07;
        for (let k = 0; k < 900 && !end; k++) { end = step(map, q, t); t += STEP; }
        const d = end === 'in' ? -1 : end === 'wet' ? 999 : (far.get([Math.floor(q.x / S), Math.floor(q.y / S)].join()) ?? 99) + Math.hypot(q.x - ball.hx, q.y - ball.hy) / 2000;
        if (d < best[0]) best = [d, [q.vx, q.vy], [Math.cos(a) * v, Math.sin(a) * v]];
      }
      return sling.drag(...best[2]);
    },
    update(dt) {
      floats.update(dt);
      left += dt;
      while (left >= STEP) {
        left -= STEP;
        clock += STEP;
        if (!roll) continue;
        const end = step(map, ball, clock, (v) => { if (v > 30) ctx.audio.hit({ f: 600, q: 3, t: 0.05, gain: Math.min(0.5, v / 900) }); });
        if (!end) continue;
        roll = false;
        ball.vx = ball.vy = 0;
        if (end === 'in') {
          ctx.audio.coin(10);
          ctx.fx.sparkle(ball.hx, ball.hy, 8, 40);
          floats.add(mine === 1 ? '一桿進洞！！' : `${mine} 桿進洞`, 480, 340, '#FFCF33', 60);
          if (mine === 1) ctx.event('ace');
          ctx.setProgress((at + 1) / 2);
          sink = 1.1;
          if (at) { over = true; ctx.finish(`兩洞一共 ${used} 桿。`); }
          continue;
        }
        if (end === 'wet') { ctx.audio.whoosh(); ctx.fx.spray(ball.x, ball.y, 18, { color: ['#5CC3E8', '#fff'], speed: 220, up: 100 }); [ball.x, ball.y] = safe; floats.add('落水了', 480, 340, '#fff', 50); }
        if (used >= limit) { over = true; ctx.fail(`${limit} 桿用完了，還有 ${2 - at} 洞沒進。`); }
      }
      if (sink && !over) { sink -= dt; if (sink <= 0) open(1); }
    },
    draw(g) {
      g.fillStyle = '#3F7F4C';
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.05)';
      for (let i = 0; i < 40; i++) { g.beginPath(); g.arc((i * 197) % 960, (i * 131) % 720, 26, 0, TAU); g.fill(); }
      const cells = (test, f) => map.forEach((row, y) => [...row].forEach((c, x) => { if (test(c)) f(x * S, y * S, x, y); }));
      const green = (c) => c !== '#';
      g.fillStyle = '#12343B';
      cells(green, (x, y) => g.fillRect(x - 13, y - 13, S + 26, S + 26));
      g.fillStyle = '#D9A066';
      cells(green, (x, y) => g.fillRect(x - 8, y - 8, S + 16, S + 16));
      cells(green, (x, y, i, k) => { g.fillStyle = (i + k) % 2 ? '#8FD16A' : '#9BDB76'; g.fillRect(x, y, S + 0.5, S + 0.5); });
      g.fillStyle = '#F2DDA0';
      cells((c) => c === 's', (x, y) => g.fillRect(x, y, S + 0.5, S + 0.5));
      g.fillStyle = '#C9AE6B';
      cells((c) => c === 's', (x, y) => { for (let i = 0; i < 4; i++) g.fillRect(x + 8 + (i % 2) * 28, y + 8 + i * 13, 5, 4); });
      g.fillStyle = '#4DB4E2';
      cells((c) => c === 'w', (x, y) => g.fillRect(x, y, S + 0.5, S + 0.5));
      g.strokeStyle = 'rgba(255,255,255,.6)';
      g.lineWidth = 3;
      cells((c) => c === 'w', (x, y) => { const m = Math.sin(clock * 2 + x) * 5; g.beginPath(); g.moveTo(x + 12 + m, y + 30); g.quadraticCurveTo(x + 22 + m, y + 22, x + 32 + m, y + 30); g.stroke(); });
      disc(g, ball.hx, ball.hy, 17, '#22343B', { line: 3, shine: false });
      for (const s of ball.stones) tile(g, stone(s, clock) + 2, s.y + 2, S * s.n - 4, S - 4, '#A9B4B8', { r: 14 });
      g.strokeStyle = '#12343B';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(ball.hx, ball.hy);
      g.lineTo(ball.hx, ball.hy - 74);
      g.stroke();
      g.fillStyle = '#E8533F';
      g.beginPath();
      g.moveTo(ball.hx, ball.hy - 76);
      g.lineTo(ball.hx + 40 + Math.sin(clock * 4) * 3, ball.hy - 62);
      g.lineTo(ball.hx, ball.hy - 46);
      g.fill();
      g.stroke();
      if (!sink) { disc(g, ball.x, ball.y, BR, '#fff', { line: 3 }); sling.arrow(g, ball.x, ball.y); }
      plate(g, 16, 8, 150, 42, `第 ${at + 1} / 2 洞`, { size: 23 });
      plate(g, 780, 8, 164, 42, `${used} / ${limit} 桿`, { size: 23, fill: limit - used < 3 ? '#FF7A6B' : '#FFCF33' });
      floats.draw(g);
    },
  };
}
