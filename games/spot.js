// 大家來找碴：兩張一模一樣的大地圖，左右一起捲動，差異藏在房子、路人、花草的小地方。
import { Scene } from '../js/core/scene.js';
import { Floats, clock as clockBar, hearts, plate, text } from '../js/core/hud.js';
import { clamp, rampInt, TAU, W, H } from '../js/core/util.js';

const PW = 462; // 一張地圖露出來的大小
const PH = 606;
const LEFT = [10, 488];
const TOP = 10;
const LIVES = 5;
const MINI = { h: 84, y: 626 }; // 下面的小地圖
const seq = (name, n) => Array.from({ length: n }, (_, i) => `${name}-${i + 1}`);
// 每張圖有三格：原本的樣子，和兩種只差一點點的樣子（見 docs/ART.md）
const SIZE = { L: [150, 150], M: [100, 100], S: [60, 72] };
const GREEN = ['tree-1', 'tree-2', 'tree-3', 'bush', 'flowerbed'];
const RIDE = ['car', 'bus', 'scooter', 'bike'];
const FOLK = [...seq('person', 6), 'dog', 'cat', 'duck', 'lamp', 'sign', 'bench'];
const FLOAT = ['sea-2', 'sea-3', 'sea-10']; // 只放在水上
const THEMES = {
  town: { big: seq('town', 10), ground: '#A9DB86', dot: '#93CB70', road: '#E9D6A8', edge: '#C9AF78' },
  fair: { big: seq('fair', 10), ground: '#F7D9A6', dot: '#EDC889', road: '#F6B7C6', edge: '#D98CA0' },
  sea: { big: seq('sea', 10).filter((n) => !FLOAT.includes(n)), ground: '#F6E3AE', dot: '#E9D08F', road: '#D9C6A5', edge: '#B59F78', water: true },
  farm: { big: seq('farm', 10), ground: '#BFE08A', dot: '#A8CF6E', road: '#D9B27C', edge: '#B58B55' },
};
const ORDER = ['town', 'farm', 'fair', 'sea', 'town', 'farm', 'fair', 'sea', 'town', 'fair'];
// 地圖是幾個街區寬、幾個街區高
const PLAN = [[3, 4], [3, 4], [4, 4], [4, 4], [4, 5], [4, 5], [5, 5], [5, 5], [5, 6], [6, 6]];
const BX = 232; // 一個街區的大小
const BY = 214;
const ROAD = 54;

const src = (n) => `map/${n}.svg`;
const cast = (name) => [...THEMES[name].big, ...(THEMES[name].water ? FLOAT : []), ...GREEN, ...RIDE, 'fountain', ...FOLK];
export const needs = (lv, free) => ({ assets: [...new Set(free ? Object.keys(THEMES).flatMap(cast) : cast(ORDER[lv]))].map(src) });

export default function spot(ctx) {
  const r = ctx.rand;
  // 手機的畫面小，放大看才看得到細節；VW、VH 是一次看得到多大一塊
  const Z = ctx.narrow ? 1.7 : 1;
  const VW = PW / Z;
  const VH = PH / Z;
  const lv = ctx.level;
  const { free } = ctx;
  let round = 0;
  let total = 0;
  let world; // { w, h, theme, things, other, diffs }
  let want = 0;
  let cam = { x: 0, y: 0 };
  let goto = null;
  const floats = new Floats();
  const wrong = [];
  let life = LIVES;
  let time = free ? 100 : rampInt(lv, 170, 420);
  let full = time;
  let clock = 0;
  let over = false;
  let tip = null;
  let grab = null;
  const scene = new Scene(ctx, paint);

  // ---------- 蓋一張地圖 ----------
  function build(name, bx, by, count, subtle) {
    const theme = THEMES[name];
    const w = bx * BX + ROAD;
    const h = by * BY + ROAD + 20;
    const things = [];
    const add = (n, size, x, y, k = 1) => {
      const [sw, sh] = SIZE[size];
      things.push({ n, size, x, y, w: sw * k, h: sh * k, frame: 0, flip: r() < 0.5 });
    };
    const bags = {};
    const draw = (key, list) => { if (!bags[key]?.length) bags[key] = r.shuffle(list); return bags[key].pop(); };
    // 水：海邊整個右下角，其他地圖是一塊池塘
    const pond = [];
    const wet = theme.water ? Math.max(3, Math.floor((bx * by) / 4)) : 1;
    let [px, py] = theme.water ? [bx - 1, by - 1] : [r.int(0, bx - 1), r.int(1, by - 1)];
    while (pond.length < wet) {
      if (!pond.some(([a, b]) => a === px && b === py)) pond.push([px, py]);
      const [a, b] = r.pick(pond);
      const [dx, dy] = r.pick([[-1, 0], [0, -1], [1, 0], [0, 1]]);
      px = clamp(a + dx, 0, bx - 1);
      py = clamp(b + dy, 0, by - 1);
    }
    for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) {
      const x0 = ROAD + i * BX;
      const y0 = ROAD + j * BY;
      const [iw, ih] = [BX - ROAD, BY - ROAD]; // 街區裡面，約 178×160
      const water = pond.some(([a, b]) => a === i && b === j);
      if (water) {
        if (theme.water) { add(draw('float', FLOAT), 'L', x0 + iw / 2 + r.range(-10, 10), y0 + ih - 14, 0.84); add('duck', 'S', x0 + r.range(24, 50), y0 + ih - 4, 0.62); }
        else { add('duck', 'S', x0 + iw * 0.32, y0 + ih * 0.55, 0.72); add('duck', 'S', x0 + iw * 0.7, y0 + ih * 0.8, 0.72); }
        continue;
      }
      const kind = r();
      if (kind < 0.74) {
        // 一棟主角，旁邊擺小東西
        const side = r() < 0.5 ? 0 : 1;
        add(draw('big', theme.big), 'L', x0 + (side ? iw - 66 : 66), y0 + ih - 22, r.range(0.86, 0.95));
        const sx = x0 + (side ? 24 : iw - 24);
        add(draw('green', GREEN), 'M', sx, y0 + ih - 66, r.range(0.58, 0.68));
        add(draw('folk', FOLK), 'S', sx + r.range(-6, 6), y0 + ih - 6, 0.8);
        add(draw('green', GREEN), 'M', x0 + (side ? iw - 40 : 40) + r.range(-8, 8), y0 + ih + 2, 0.4);
      } else if (kind < 0.88) {
        // 小公園
        add('fountain', 'M', x0 + iw / 2, y0 + ih * 0.66, 0.84);
        for (const [a, b, k] of [[0.14, 0.5, 0.66], [0.86, 0.48, 0.66]]) add(draw('green', GREEN), 'M', x0 + iw * a, y0 + ih * b, k);
        for (const a of [0.12, 0.38, 0.64, 0.9]) add(draw('folk', FOLK), 'S', x0 + iw * a, y0 + ih - 4, 0.8);
      } else {
        // 樹林
        for (const [a, b] of [[0.18, 0.5], [0.52, 0.42], [0.84, 0.52], [0.3, 0.92], [0.72, 0.94]]) add(draw('green', GREEN), 'M', x0 + iw * a + r.range(-5, 5), y0 + ih * b, r.range(0.62, 0.76));
        add(draw('folk', FOLK), 'S', x0 + iw * 0.51, y0 + ih * 0.8, 0.76);
      }
    }
    // 路上的車和行人
    for (let j = 0; j <= by; j++) for (let i = 0; i < bx; i++) {
      const y = j * BY + ROAD - 5;
      if (r() < 0.5) add(draw('ride', RIDE), 'M', ROAD + i * BX + r.range(34, 62), y, 0.52);
      if (r() < 0.6) add(draw('folk', FOLK), 'S', ROAD + i * BX + r.range(112, 160), y - 2, 0.68);
    }
    for (const t of things) { t.x = clamp(t.x, t.w / 2 + 4, w - t.w / 2 - 4); t.y = clamp(t.y, t.h + 4, h - 6); }
    things.sort((a, b) => a.y - b.y);

    // ---------- 挑幾個改掉 ----------
    const other = things.map((t) => ({ ...t }));
    const mid = (t) => [t.x, t.y - t.h / 2];
    // 前面的東西蓋住太多就不能拿來考
    const seen = (t, i) => !things.slice(i + 1).some((q) => Math.min(q.x + q.w * 0.4, t.x + t.w / 2) - Math.max(q.x - q.w * 0.4, t.x - t.w / 2) > t.w * 0.25 && Math.min(q.y, t.y) - Math.max(q.y - q.h * 0.85, t.y - t.h) > t.h * 0.3);
    const diffs = [];
    const pool = r.shuffle(things.map((_, i) => i).filter((i) => seen(things[i], i)));
    for (const near of [170, 110, 70]) for (const i of pool) {
      if (diffs.length >= count) break;
      const t = things[i];
      const [x, y] = mid(t);
      if (diffs.some((d) => d.i === i || Math.hypot(d.x - x, d.y - y) < near)) continue;
      const o = other[i];
      // 一小部分是整個不見或換成別的，其餘都是要湊近看的小地方
      const way = r() < 0.34 - subtle * 0.2 ? r.pick(['gone', 'swap']) : t.size === 'L' ? r.pick(['b', 'c']) : r.pick(['b', 'c', 'flip', 'move']);
      if (way === 'b') o.frame = 1;
      if (way === 'c') o.frame = 2;
      if (way === 'flip') { if (/tree|bush|fountain|lamp|flowerbed/.test(t.n)) o.frame = 1; else o.flip = !t.flip; }
      if (way === 'move') o.x += (o.x > w / 2 ? -1 : 1) * t.w * 0.42;
      if (way === 'gone' && t.size !== 'L') o.gone = true;
      if (way === 'gone' && t.size === 'L') o.frame = r.int(1, 2);
      if (way === 'swap') {
        const same = [theme.big, GREEN, RIDE, FOLK].find((q) => q.includes(t.n))?.filter((n) => n !== t.n && n !== 'lamp');
        if (same && t.size !== 'L') o.n = r.pick(same); else o.frame = r.int(1, 2);
      }
      diffs.push({ i, way, x: (x + mid(o)[0]) / 2, y, rad: Math.max(34, Math.max(t.w, t.h) / 2 + 4), found: 0 });
    }
    // 有一半的改動換到左邊，兩張都要看
    for (const d of diffs) if (r() < 0.5) [things[d.i], other[d.i]] = [other[d.i], things[d.i]];
    const tufts = Array.from({ length: Math.round((w * h) / 5200) }, () => [r() * w, r() * h, r.int(0, 2)]);
    return { w, h, bx, by, theme, pond, things, other, diffs, tufts };
  }

  function start() {
    if (free) world = build(Object.keys(THEMES)[(round + r.int(0, 1)) % 4], ...PLAN[Math.min(9, 1 + round)], Math.min(14, 6 + round), Math.min(1, round / 6));
    else world = build(ORDER[lv], ...PLAN[lv], rampInt(lv, 7, 18), lv / 9);
    want = world.diffs.length;
    cam = { x: 0, y: 0 };
    goto = tip = null;
    scene.markAll();
  }
  start();
  ctx.say(free ? '按住地圖拖曳可以移動，兩邊會一起動。找到一處加時間，看你能找到幾處。' : `整張地圖有 ${want} 個地方不一樣。按住拖曳可以移動地圖，兩邊會一起動，找到就點下去。`);

  const mini = () => { const s = Math.min(MINI.h / world.h, 150 / world.w); return { s, x: 480 - (world.w * s) / 2, y: MINI.y + (MINI.h - world.h * s) / 2, w: world.w * s, h: world.h * s }; };
  function look(x, y) {
    const old = `${cam.x}|${cam.y}`;
    cam.x = clamp(x, 0, world.w - VW);
    cam.y = clamp(y, 0, Math.max(0, world.h - VH));
    if (old !== `${cam.x}|${cam.y}`) scene.markAll();
  }
  const count = () => world.diffs.filter((d) => d.found).length;
  function press(p) {
    const side = LEFT.findIndex((x) => p.x >= x && p.x <= x + PW);
    if (side < 0 || p.y < TOP || p.y > TOP + PH) return;
    const x = (p.x - LEFT[side]) / Z + cam.x;
    const y = (p.y - TOP) / Z + cam.y;
    const hit = world.diffs.map((d) => ({ d, far: Math.hypot(d.x - x, d.y - y) })).filter((q) => q.far < q.d.rad + 6).sort((a, b) => a.far - b.far);
    const d = hit.find((q) => !q.d.found)?.d;
    if (d) {
      d.found = 0.001;
      if (tip?.d === d) tip = null;
      const n = count();
      ctx.audio.coin(n);
      for (const lx of LEFT) ctx.fx.sparkle(lx + (d.x - cam.x) * Z, TOP + (d.y - cam.y) * Z, 4, 40);
      ctx.setProgress(n / want);
      if (free) {
        const more = Math.max(6, 13 - round);
        time = Math.min(full, time + more);
        floats.add(`+${more} 秒`, p.x, p.y - 30);
        ctx.score(++total);
      }
      if (n < want) return;
      if (!free) { over = true; ctx.finish(`整張地圖都找完了，還剩 ${Math.ceil(time)} 秒。`); return; }
      round++;
      ctx.audio.step();
      floats.add(`第 ${round + 1} 張地圖`, 480, 320, '#FFCF33', 60);
      time = Math.min(full, time + 20);
      start();
      return;
    }
    if (hit.length) return;
    life--;
    wrong.push({ x, y, t: 0.7 });
    ctx.audio.hurt();
    if (life <= 0) { over = true; ctx.fail(free ? '點錯太多次了。' : `點錯五次了，還有 ${want - count()} 個沒找到。`); }
  }

  return {
    get state() { return { diffs: world.diffs, LEFT, TOP, VW, VH, Z, over, cam, look }; },
    timed: true,
    get css() { return grab?.moved ? 'grabbing' : 'pointer'; },
    keys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'],
    hint() {
      const left = world.diffs.filter((d) => !d.found);
      if (over || !left.length || tip) return;
      time = Math.max(1, time - 15);
      floats.add('-15 秒', 850, 610, '#FF9A8A');
      tip = { d: r.pick(left), t: 3.2 };
      goto = [tip.d.x - VW / 2, tip.d.y - VH / 2];
    },
    down(p) {
      if (over) return;
      const m = mini();
      const onMap = p.x > m.x - 6 && p.x < m.x + m.w + 6 && p.y > m.y - 4 && p.y < m.y + m.h + 4;
      grab = { x: p.x, y: p.y, cx: cam.x, cy: cam.y, moved: false, mini: onMap };
      goto = null;
      if (onMap) look((p.x - m.x) / m.s - VW / 2, (p.y - m.y) / m.s - VH / 2);
    },
    move(p) {
      if (!p.down || !grab || over) return;
      if (grab.mini) { const m = mini(); look((p.x - m.x) / m.s - VW / 2, (p.y - m.y) / m.s - VH / 2); return; }
      const [dx, dy] = [p.x - grab.x, p.y - grab.y];
      if (!grab.moved && Math.hypot(dx, dy) < (p.touch ? 16 : 9)) return;
      grab.moved = true;
      look(grab.cx - dx / Z, grab.cy - dy / Z);
    },
    up(p) {
      const g = grab;
      grab = null;
      if (g && !g.moved && !g.mini && !over) press(p);
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      const k = (...c) => (c.some((q) => ctx.keys.has(q)) ? 1 : 0);
      const [kx, ky] = [k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA'), k('ArrowDown', 'KeyS') - k('ArrowUp', 'KeyW')];
      if (kx || ky) { goto = null; look(cam.x + kx * 620 * dt, cam.y + ky * 620 * dt); }
      if (goto) {
        const m = Math.min(1, dt * 7);
        const [ox, oy] = [cam.x, cam.y];
        look(cam.x + (goto[0] - cam.x) * m, cam.y + (goto[1] - cam.y) * m);
        if (Math.hypot(cam.x - ox, cam.y - oy) < 0.3) goto = null;
      }
      for (const d of world.diffs) if (d.found) d.found = Math.min(1, d.found + dt * 4);
      for (const q of wrong) q.t -= dt;
      while (wrong.length && wrong[0].t <= 0) wrong.shift();
      if (tip) { tip.t -= dt; if (tip.t <= 0) tip = null; }
      if (over) return;
      time = Math.max(0, time - dt);
      if (time <= 0) { over = true; ctx.fail(free ? `時間到，找到第 ${round + 1} 張地圖。` : `時間到，還有 ${want - count()} 個沒找到。`); }
    },
    draw(g) {
      scene.draw(g);
      g.lineCap = 'round';
      const show = over && count() < want;
      for (const lx of LEFT) {
        g.save();
        g.beginPath();
        g.roundRect(lx, TOP, PW, PH, 12);
        g.clip();
        g.translate(lx, TOP);
        g.scale(Z, Z);
        g.translate(-cam.x, -cam.y);
        const ring = (d, color, w, k = 1, more = 0) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(d.x, d.y, d.rad + more, -1.2, -1.2 + TAU * k); g.stroke(); };
        for (const d of world.diffs) if (d.found || show) { ring(d, '#fff', 11, d.found || 1); ring(d, d.found ? '#E8533F' : '#2E8FD0', 6, d.found || 1); }
        if (tip) { g.globalAlpha = Math.abs(Math.sin(tip.t * 5)); ring(tip.d, '#F2789F', 9, 1, 8); g.globalAlpha = 1; }
        for (const q of wrong) {
          g.globalAlpha = clamp(q.t * 2);
          for (const [c, w] of [['#12343B', 15], ['#fff', 8]]) {
            g.strokeStyle = c;
            g.lineWidth = w;
            g.beginPath();
            g.moveTo(q.x - 16, q.y - 16); g.lineTo(q.x + 16, q.y + 16);
            g.moveTo(q.x + 16, q.y - 16); g.lineTo(q.x - 16, q.y + 16);
            g.stroke();
          }
          g.globalAlpha = 1;
        }
        g.restore();
      }
      hearts(g, 40, 668, life, LIVES);
      plate(g, 236, 646, 142, 46, free ? `找到 ${total}` : `${count()} / ${want}`, { fill: '#FFCF33', size: 25 });
      // 小地圖：現在看到哪裡、找到的在哪裡
      const m = mini();
      g.save();
      g.translate(m.x, m.y);
      g.scale(m.s, m.s);
      land(g, false);
      g.restore();
      for (const d of world.diffs) if (d.found || show) { g.fillStyle = d.found ? '#E8533F' : '#2E8FD0'; g.beginPath(); g.arc(m.x + d.x * m.s, m.y + d.y * m.s, 4, 0, TAU); g.fill(); }
      g.strokeStyle = '#12343B';
      g.lineWidth = 4;
      g.strokeRect(m.x, m.y, m.w, m.h);
      g.fillStyle = 'rgba(255,255,255,.35)';
      const view = [m.x + cam.x * m.s, m.y + cam.y * m.s, VW * m.s, Math.min(VH, world.h) * m.s];
      g.fillRect(...view);
      g.strokeStyle = '#E8533F';
      g.lineWidth = 3;
      g.strokeRect(...view);
      clockBar(g, 700, 657, 240, time, full);
      text(g, `${Math.ceil(time)}`, 684, 669, { size: 26, align: 'right' });
      floats.draw(g);
    },
  };

  // 地面：草地、水、路
  function land(g, detail = true) {
    const { w, h, bx, by, theme, pond, tufts } = world;
    g.fillStyle = theme.road;
    g.fillRect(0, 0, w, h);
    const block = (i, j, grow = 0) => [ROAD + i * BX - grow, ROAD + j * BY - grow, BX - ROAD + grow * 2, BY - ROAD + grow * 2];
    for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) {
      const water = pond.some(([a, b]) => a === i && b === j);
      g.fillStyle = water ? '#5CBCE2' : theme.ground;
      g.strokeStyle = theme.edge;
      g.lineWidth = 5;
      g.beginPath();
      g.roundRect(...block(i, j, 7), 24);
      g.fill();
      if (detail) g.stroke();
      if (water && detail) {
        g.strokeStyle = 'rgba(255,255,255,.55)';
        g.lineWidth = 3;
        const [x, y] = block(i, j);
        for (let k = 0; k < 7; k++) { const [a, b] = [x + 14 + ((k * 67) % 130), y + 14 + k * 21]; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + 9, b - 7, a + 18, b); g.quadraticCurveTo(a + 27, b + 7, a + 36, b); g.stroke(); }
      }
    }
    if (!detail) return;
    // 路中間的虛線
    g.strokeStyle = 'rgba(255,255,255,.75)';
    g.lineWidth = 4;
    g.setLineDash([16, 16]);
    g.beginPath();
    for (let j = 0; j <= by; j++) { g.moveTo(0, j * BY + ROAD / 2); g.lineTo(w, j * BY + ROAD / 2); }
    for (let i = 0; i <= bx; i++) { g.moveTo(i * BX + ROAD / 2, 0); g.lineTo(i * BX + ROAD / 2, h); }
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = theme.dot;
    g.lineWidth = 3;
    for (const [x, y, k] of tufts) {
      const [u, v] = [(x - ROAD) % BX, (y - ROAD) % BY];
      if (x < ROAD || y < ROAD || u > BX - ROAD - 16 || v > BY - ROAD - 10 || u < 6 || v < 12 || pond.some(([a, b]) => a === Math.floor((x - ROAD) / BX) && b === Math.floor((y - ROAD) / BY))) continue;
      g.beginPath();
      if (k) { g.moveTo(x, y); g.lineTo(x + 3, y - 8); g.moveTo(x + 6, y); g.lineTo(x + 7, y - 11); g.moveTo(x + 12, y); g.lineTo(x + 11, y - 7); } else g.arc(x, y, 3, 0, TAU);
      g.stroke();
    }
  }

  function paint(g) {
    g.fillStyle = '#1F7A55';
    g.fillRect(0, 0, W, H);
    [world.things, world.other].forEach((list, side) => {
      g.save();
      g.beginPath();
      g.roundRect(LEFT[side], TOP, PW, PH, 12);
      g.save();
      g.clip();
      g.translate(LEFT[side], TOP);
      g.scale(Z, Z);
      g.translate(-cam.x, -cam.y);
      land(g);
      for (const t of list) {
        if (t.gone || t.x + t.w < cam.x || t.x - t.w > cam.x + VW || t.y < cam.y || t.y - t.h > cam.y + VH) continue;
        g.fillStyle = 'rgba(18,52,59,.16)';
        g.beginPath();
        g.ellipse(t.x, t.y - 3, t.w * 0.4, t.w * 0.09, 0, 0, TAU);
        g.fill();
        const img = ctx.img(src(t.n));
        const fw = img.width / 3;
        g.save();
        g.translate(t.x, t.y);
        if (t.flip) g.scale(-1, 1);
        g.drawImage(img, fw * t.frame, 0, fw, img.height, -t.w / 2, -t.h, t.w, t.h);
        g.restore();
      }
      g.restore();
      g.strokeStyle = '#12343B';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(LEFT[side], TOP, PW, PH, 12);
      g.stroke();
      g.restore();
    });
  }
}
