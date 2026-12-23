import { ARROWS, codeOf, Grid, pic, SIDES } from '../js/core/kit.js';
import { aimed, KEYS, spread, Stick, Walker } from '../js/core/arcade.js';
import { Floats, hearts, plate } from '../js/core/hud.js';
import { ramp, TAU, W, H } from '../js/core/util.js';

// [橫的幾格, 直的幾格, 幾隻鬼]
const LEVELS = [[5, 4, 1], [7, 4, 2], [7, 5, 2], [7, 5, 3], [9, 5, 3], [9, 5, 3], [9, 6, 4], [9, 6, 4], [9, 6, 4], [9, 6, 4]];
const COLORS = [['#1B2A5C', '#4A7FD6'], ['#3A1F4D', '#B06FD0'], ['#1C4038', '#4FB58C'], ['#4A2A1E', '#E58A4A']];
export const needs = () => ({ assets: ['pac/open.svg', 'pac/shut.svg', 'pac/scared.svg', ...[1, 2, 3, 4].map((i) => `pac/ghost-${i}.svg`)] });

// 左右對稱、沒有死路的迷宮
function build(r, cw, ch) {
  const [cols, rows] = [cw * 2 + 1, ch * 2 + 1];
  const wall = Array.from({ length: rows }, () => Array(cols).fill(true));
  const carve = (x, y, d) => { for (const [a, e] of [[x, d[0]], [cw - 1 - x, -d[0]]]) { wall[y * 2 + 1][a * 2 + 1] = wall[(y + d[1]) * 2 + 1][(a + e) * 2 + 1] = false; wall[y * 2 + 1 + d[1]][a * 2 + 1 + e] = false; } };
  const seen = new Set(['0,0']);
  const path = [[0, 0]];
  while (path.length) {
    const [x, y] = path.at(-1);
    const d = r.shuffle(SIDES).find(([a, b]) => x + a >= 0 && x + a <= (cw - 1) / 2 && y + b >= 0 && y + b < ch && !seen.has([x + a, y + b].join()));
    if (!d) { path.pop(); continue; }
    carve(x, y, d);
    seen.add([x + d[0], y + d[1]].join());
    path.push([x + d[0], y + d[1]]);
  }
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const inside = SIDES.filter(([a, b]) => x + a >= 0 && x + a < cw && y + b >= 0 && y + b < ch);
    const shut = inside.filter(([a, b]) => wall[y * 2 + 1 + b][x * 2 + 1 + a]);
    if (inside.length - shut.length < 2 && shut.length) carve(x, y, r.pick(shut));
  }
  return { cols, rows, wall };
}

export default function pac(ctx) {
  const r = ctx.rand;
  const [cw, ch, many] = LEVELS[ctx.level];
  const { cols, rows, wall } = build(r, cw, ch);
  const grid = new Grid(cols, rows, [20, 54, 920, 652], 78);
  const [dark, line] = COLORS[ctx.level % 4];
  const open = (c, q) => q >= 0 && c >= 0 && q < rows && c < cols && !wall[q][c];
  const home = [cols >> 1, 1];
  const start = [cols >> 1, rows - 2];
  const dots = new Map();
  for (let y = 1; y < rows; y++) for (let x = 1; x < cols; x++) if (open(x, y) && !(x === start[0] && y === start[1])) dots.set([x, y].join(), 1);
  for (const q of [[1, 1], [cols - 2, 1], [1, rows - 2], [cols - 2, rows - 2]]) dots.set(q.join(), 2);
  const all = dots.size;
  const speed = 5.6;
  const chase = ramp(ctx.level, 0.55, 0.78) * speed;
  const me = new Walker(...start);
  let want = null;
  const stick = new Stick();
  const ghosts = Array.from({ length: many }, (_, i) => Object.assign(new Walker(...home), { i, wait: 1 + i * 2.5 }));
  const floats = new Floats();
  let scare = 0;
  let eaten = 0;
  let lives = 3;
  let pause = 0;
  let clock = 0;
  let face = [1, 0];
  let over = false;
  ctx.say('把豆子全部吃光，別被蔬菜怪抓到。吃到大豆子可以反過來吃他們。方向鍵或滑動。');
  const go = (d) => { want = d; me.back(d); };
  function ghostTurn(q) {
    const list = SIDES.filter((d) => open(q.c + d[0], q.r + d[1]) && !(q.dir && d[0] === -q.dir[0] && d[1] === -q.dir[1]));
    if (!list.length) return SIDES.find((d) => open(q.c + d[0], q.r + d[1]));
    if (scare > 0 || (q.i === 3 && r() < 0.5) || r() < ramp(ctx.level, 0.35, 0.08)) return r.pick(list);
    const rest = clock % 22 > 16; // 每隔一陣子會散開
    const to = rest ? [[1, 1], [cols - 2, 1], [1, rows - 2], [cols - 2, rows - 2]][q.i] : q.i === 1 ? [me.c + face[0] * 3, me.r + face[1] * 3] : [me.c, me.r];
    return list.map((d) => [Math.hypot(q.c + d[0] - to[0], q.r + d[1] - to[1]), d]).sort((a, b) => a[0] - b[0])[0][1];
  }
  return {
    timed: true,
    css: 'pointer',
    keys: KEYS,
    key(code) { go(ARROWS[code]); },
    down(p) { stick.down(p); },
    move(p) { stick.move(p); if (stick.dir) go(stick.dir); },
    up() { stick.up(); },
    bot() {
      if (over || pause > 0) return null;
      const from = me.next;
      const foes = ghosts.filter((q) => q.wait <= 0);
      const bad = scare > 0.8 ? new Map() : spread(foes.map((q) => q.next), open);
      const ratio = speed / chase;
      const back = new Map([[from.join(), null]]);
      const todo = [[...from, 0]];
      let goal = null;
      for (const [c, q, d] of todo) {
        if (d && dots.has(`${c},${q}`)) { goal = [c, q]; break; }
        for (const e of SIDES) { const n = [c + e[0], q + e[1]]; if (open(...n) && !back.has(n.join()) && (bad.get(n.join()) ?? 99) * ratio > d + 2.2) { back.set(n.join(), [c, q]); todo.push([...n, d + 1]); } }
      }
      if (goal) { let k = goal; while (back.get(k.join()) && back.get(k.join()).join() !== from.join()) k = back.get(k.join()); return { key: codeOf([k[0] - from[0], k[1] - from[1]]) }; }
      const d = SIDES.filter((e) => open(from[0] + e[0], from[1] + e[1])).map((e) => [bad.get([from[0] + e[0], from[1] + e[1]].join()) ?? 99, e]).sort((a, b) => b[0] - a[0])[0][1];
      return { key: codeOf(d) };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      if (pause > 0) { pause -= dt; if (pause <= 0) { Object.assign(me, { c: start[0], r: start[1], t: 0, dir: null }); want = null; ghosts.forEach((q, i) => Object.assign(q, { c: home[0], r: home[1], t: 0, dir: null, wait: 1 + i * 2 })); scare = 0; } return; }
      scare = Math.max(0, scare - dt);
      if (!want) want = aimed(ctx.keys, stick);
      me.step(dt * speed, open, (q) => (want && open(q.c + want[0], q.r + want[1]) ? want : q.dir), eat);
      if (me.dir) face = me.dir;
      const [x, y] = me.at;
      for (const q of ghosts) {
        if (q.wait > 0) { q.wait -= dt; continue; }
        q.step(dt * chase * (scare > 0 ? 0.55 : 1), open, ghostTurn);
        const [a, b] = q.at;
        if (Math.hypot(a - x, b - y) > 0.62) continue;
        if (scare > 0) {
          eaten++;
          ctx.audio.coin(eaten * 4);
          floats.add('好吃！', ...grid.mid(a, b), '#FFCF33', 34);
          ctx.fx.sparkle(...grid.mid(a, b), 5, 30);
          if (eaten === 3) ctx.event('feast');
          Object.assign(q, { c: home[0], r: home[1], t: 0, dir: null, wait: 3 });
        } else {
          lives--;
          pause = 1.1;
          ctx.audio.hurt();
          ctx.fx.spray(...grid.mid(x, y), 16, { color: ['#FFF3D1', '#E8533F'], speed: 260, kind: 'star', r: 14 });
          if (!lives) { over = true; ctx.fail(`被抓到了，還剩 ${dots.size} 顆豆子。`); }
          return;
        }
      }
    },
    draw(g) {
      g.fillStyle = dark;
      g.fillRect(0, 0, W, H);
      const s = grid.s;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      // 牆只畫中線，像霓虹燈管
      for (const [col, w] of [[line, s * 0.42], [dark, s * 0.26]]) {
        g.strokeStyle = col;
        g.lineWidth = w;
        g.beginPath();
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
          if (!wall[y][x]) continue;
          const [a, b] = grid.mid(x, y);
          g.moveTo(a, b);
          g.lineTo(a, b);
          if (wall[y][x + 1]) { g.moveTo(a, b); g.lineTo(a + s, b); }
          if (wall[y + 1]?.[x]) { g.moveTo(a, b); g.lineTo(a, b + s); }
        }
        g.stroke();
      }
      g.fillStyle = '#FFE9B8';
      for (const [k, v] of dots) { g.beginPath(); g.arc(...grid.mid(...k.split(',').map(Number)), v === 2 ? s * (0.2 + Math.sin(clock * 6) * 0.03) : s * 0.08, 0, TAU); g.fill(); }
      const size = Math.min(60, s * 1.05);
      for (const q of ghosts) {
        const [a, b] = grid.mid(...q.at);
        if (scare > 0 && (scare > 1.5 || Math.floor(clock * 8) % 2)) pic(g, ctx.img('pac/scared.svg'), a, b, size); else { if (q.wait > 0) g.globalAlpha = 0.45; pic(g, ctx.img(`pac/ghost-${q.i + 1}.svg`), a, b + Math.sin(clock * 9 + q.i) * 2, size); g.globalAlpha = 1; }
      }
      if (pause <= 0 && !(over && !lives)) {
        const [a, b] = grid.mid(...me.at);
        pic(g, ctx.img(Math.floor(clock * 9) % 2 || !me.dir ? 'pac/open.svg' : 'pac/shut.svg'), a, b, size, { a: face[1] ? face[1] * Math.PI / 2 : 0, flip: face[0] < 0 ? -1 : 1 });
      }
      hearts(g, 40, 27, lives, 3);
      plate(g, 800, 6, 144, 40, `剩 ${dots.size} 顆`, { size: 23 });
      floats.draw(g);
    },
  };
  function eat(q) {
    const k = [q.c, q.r].join();
    const v = dots.get(k);
    if (!v) return;
    dots.delete(k);
    ctx.setProgress(1 - dots.size / all);
    if (v === 2) { scare = ramp(ctx.level, 7, 4); eaten = 0; ctx.audio.whoosh(); } else ctx.audio.tone({ f: dots.size % 2 ? 420 : 520, t: 0.05, type: 'triangle', gain: 0.18 });
    if (!dots.size && !over) { over = true; ctx.finish('豆子一顆不剩。'); }
  }
}
