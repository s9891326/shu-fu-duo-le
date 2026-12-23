import { Button, Grid, pic, tile } from '../js/core/kit.js';
import { bar, Floats, plate, shadow, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const CATS = [null,
  { name: '毛線貓', cost: 50, dmg: 2, every: 0.62, far: 2.1, v: 620, color: '#F2789F', tip: '便宜、打得快' },
  { name: '罐頭貓', cost: 90, dmg: 3.4, every: 1.55, far: 2.3, v: 430, blast: 0.95, color: '#B7C3C8', tip: '一次炸一整群' },
  { name: '牛奶貓', cost: 70, dmg: 0.8, every: 1.0, far: 2.2, v: 520, slow: 1.7, blast: 0.6, color: '#FFFFFF', tip: '踩到牛奶走不快' },
  { name: '彈弓貓', cost: 130, dmg: 12, every: 1.8, far: 3.9, v: 1000, color: '#FFCF33', tip: '打得遠又很痛' },
];
const MICE = { 1: { hp: 6, v: 66, w: 56, pay: 5, bite: 1 }, 2: { hp: 4.5, v: 122, w: 50, pay: 5, bite: 1 }, 3: { hp: 24, v: 46, w: 66, pay: 12, bite: 2 }, king: { hp: 165, v: 34, w: 108, pay: 60, bite: 5 } };
// 每張地圖是路的轉角，格子座標；第一點在畫面外，最後一點是蛋糕
const PATHS = [
  [[-1, 1], [4, 1], [4, 5], [8, 5], [8, 2], [10, 2]],
  [[-1, 6], [2, 6], [2, 1], [6, 1], [6, 5], [10, 5]],
  [[-1, 0], [9, 0], [9, 3], [2, 3], [2, 6], [10, 6]],
  [[-1, 3], [3, 3], [3, 0], [7, 0], [7, 6], [10, 6], [10, 3]],
  [[5, -1], [5, 2], [1, 2], [1, 6], [9, 6], [9, 2]],
];
const TOP = 80;
export const needs = () => ({ assets: ['bg', 'cat-1', 'cat-2', 'cat-3', 'cat-4', 'mouse-1', 'mouse-2', 'mouse-3', 'king', 'cake'].map((q) => `defend/${q}.svg`) });

export default function defend(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const S = 80;
  const grid = new Grid(12, 8, [0, TOP, W, 640], S);
  const path = PATHS[free ? r.int(0, 4) : lv % 5].map(([c, y]) => grid.mid(c, y));
  const waves = free ? Infinity : rampInt(lv, 5, 12);
  const legs = path.slice(1).map((q, i) => ({ a: path[i], b: q, n: Math.hypot(q[0] - path[i][0], q[1] - path[i][1]) }));
  const total = legs.reduce((s, q) => s + q.n, 0);
  const place = (d) => { for (const q of legs) { if (d <= q.n) { const k = d / q.n; return [q.a[0] + (q.b[0] - q.a[0]) * k, q.a[1] + (q.b[1] - q.a[1]) * k, Math.sign(q.b[0] - q.a[0])]; } d -= q.n; } return [...path.at(-1), 1]; };
  const road = new Set();
  for (let d = 0; d <= total; d += 10) { const [x, y] = place(d); road.add(grid.at({ x, y })?.join()); }
  const CAKE = 10;
  let cake = CAKE;
  let money = free ? 170 : Math.round(ramp(lv, 170, 210));
  let wave = 0;
  let rest = 12;
  let queue = [];
  let gap = 0;
  let mice = [];
  let cats = [];
  let shots = [];
  let puffs = [];
  let menu = null;
  let clock = 0;
  let fast = false;
  let over = false;
  const floats = new Floats();
  const next = new Button(620, 14, 200, 52, '放牠們來');
  const speed = new Button(834, 14, 112, 52, '快轉');
  ctx.say('點草地放一隻貓，點貓可以升級。別讓老鼠吃到蛋糕。');

  function start() {
    wave++;
    const w = wave;
    const n = Math.round(6 + w * 1.7 + (free ? 0 : lv * 0.5));
    queue = Array.from({ length: n }, (_, i) => (w >= 4 && i % 5 === 4 ? 3 : w >= 2 && i % 3 === 1 ? 2 : 1));
    if (w % 5 === 0 || w === waves) queue.push('king');
    gap = 0;
    rest = -1;
    ctx.audio.step();
    floats.add(w === waves ? '最後一波！' : `第 ${w} 波`, 480, 360, '#FFCF33', 52);
  }
  const grow = () => (1 + (free ? 0 : lv * 0.03)) * 1.17 ** (wave - 1) * (wave > 12 ? 1.08 ** (wave - 12) : 1);
  const upCost = (q) => Math.round((CATS[q.t].cost * (0.7 + q.lv * 0.45)) / 5) * 5;
  const stat = (q) => { const k = CATS[q.t]; return { ...k, dmg: k.dmg * 1.75 ** (q.lv - 1), far: (k.far + (q.lv - 1) * 0.25) * S, every: k.every * 0.92 ** (q.lv - 1), slow: k.slow && k.slow + q.lv * 0.3 }; };
  function build(c, y, t) {
    const [x, py] = grid.mid(c, y);
    money -= CATS[t].cost;
    cats.push({ c, r: y, x, y: py, t, lv: 1, cool: 0, hop: 1, spent: CATS[t].cost });
    ctx.audio.pop();
    ctx.fx.sparkle(x, py, 4, 30);
  }
  function upgrade(q) { const n = upCost(q); money -= n; q.spent += n; q.lv++; q.hop = 1; ctx.audio.coin(q.lv * 3); ctx.fx.sparkle(q.x, q.y, 6, 36); }

  // 選單：空地選哪種貓；有貓就是升級或賣掉
  function open(c, y) {
    const cat = cats.find((q) => q.c === c && q.r === y);
    const [x, py] = grid.mid(c, y);
    const n = cat ? 2 : 4;
    const [w, h] = cat ? (ctx.narrow ? [270, 120] : [190, 84]) : ctx.narrow ? [232, 206] : [152, 142];
    const x0 = clamp(x - (w * n) / 2, 8, W - w * n - 8);
    const y0 = py > 420 ? py - 58 - h : py + 58;
    menu = { c, r: y, cat, list: Array.from({ length: n }, (_, i) => ({ i, x: x0 + i * w, y: y0, w: w - 8, h })) };
    ctx.audio.click();
  }
  function pick(i) {
    const { cat, c, r: y } = menu;
    if (!cat) {
      if (money < CATS[i + 1].cost) { ctx.audio.thud(); ctx.say('錢不夠，打倒老鼠就有錢。'); return; }
      build(c, y, i + 1);
    } else if (i === 0) {
      if (cat.lv >= 4) return;
      if (money < upCost(cat)) { ctx.audio.thud(); ctx.say('錢不夠升級。'); return; }
      upgrade(cat);
    } else {
      money += Math.round(cat.spent * 0.7);
      cats = cats.filter((q) => q !== cat);
      ctx.audio.coin(0);
    }
    menu = null;
  }
  function harm(q, n) {
    if (q.dead) return;
    q.hp -= n;
    q.flash = 0.1;
    if (q.hp > 0) return;
    q.dead = true;
    const [x, y] = place(q.d);
    money += q.pay;
    ctx.audio.coin(q.t === 'king' ? 8 : 0);
    ctx.fx.spray(x, y, q.t === 'king' ? 36 : 9, { color: ['#fff', '#DCE6E8', '#FFCF33'], speed: 200 });
    floats.add(`+${q.pay}`, x, y - 30, '#FFCF33', 24);
  }
  function tick(dt) {
    clock += dt;
    if (rest > 0) { rest -= dt; if (rest <= 0) start(); }
    gap -= dt;
    if (queue.length && gap <= 0) {
      const t = queue.shift();
      gap = Math.max(0.35, 0.95 - wave * 0.03);
      const k = MICE[t];
      const hp = k.hp * grow();
      mice.push({ t, ...k, hp, full: hp, d: 0, slow: 0, flash: 0, off: r.range(-12, 12) });
    }
    for (const q of mice) {
      q.slow = Math.max(0, q.slow - dt);
      q.flash = Math.max(0, q.flash - dt);
      q.d += q.v * (q.slow ? 0.5 : 1) * dt;
      if (q.d < total || q.dead) continue;
      q.dead = true;
      cake = Math.max(0, cake - q.bite);
      ctx.audio.hurt();
      floats.add('咬一口！', ...path.at(-1), '#FF9A8A', 32);
      if (!cake && !over) { over = true; ctx.fail(free ? `蛋糕被吃光了，擋下 ${wave - 1} 波。` : `蛋糕在第 ${wave} 波被吃光了，一共有 ${waves} 波。`); }
    }
    for (const q of cats) {
      q.cool -= dt;
      q.hop = Math.max(0, q.hop - dt * 4);
      if (q.cool > 0) continue;
      const s = stat(q);
      // 打跑最前面的；牛奶貓優先潑還沒變慢的
      const near = mice.filter((m) => { if (m.dead) return false; const [x, y] = place(m.d); return Math.hypot(x - q.x, y - q.y) < s.far; }).sort((a, b) => (s.slow ? Math.sign(a.slow) - Math.sign(b.slow) : 0) || b.d - a.d)[0];
      if (!near) continue;
      q.cool = s.every;
      q.hop = 1;
      shots.push({ x: q.x, y: q.y - 14, to: near, s });
      ctx.audio.tone({ f: 500 + q.t * 90, to: 260, t: 0.05, type: 'triangle', gain: 0.07 });
    }
    shots = shots.filter((b) => {
      const [x, y] = place(b.to.d);
      const d = Math.hypot(x - b.x, y - b.y);
      const m = b.s.v * dt;
      if (d > m) { b.x += ((x - b.x) / d) * m; b.y += ((y - b.y) / d) * m; return true; }
      if (b.s.blast) {
        const far = b.s.blast * S;
        puffs.push({ x, y, far, t: 0, color: b.s.slow ? '#fff' : '#FFB65C' });
        for (const q of mice) { const [a, c] = place(q.d); if (Math.hypot(a - x, c - y) < far) { harm(q, b.s.dmg); if (b.s.slow) q.slow = b.s.slow; } }
        if (!b.s.slow) ctx.audio.thud();
      } else harm(b.to, b.s.dmg);
      return false;
    });
    puffs = puffs.filter((q) => (q.t += dt * 3) < 1);
    mice = mice.filter((q) => !q.dead);
    if (rest < 0 && !queue.length && !mice.length && !over) {
      ctx.setProgress(wave / waves);
      if (free) ctx.score(wave);
      if (wave >= waves) { over = true; if (cake === CAKE) ctx.event('untouched'); ctx.finish(cake === CAKE ? '一口都沒被咬到，完整的蛋糕！' : `蛋糕保住了，被咬 ${CAKE - cake} 口。`); return; }
      const bonus = 18 + wave * 5;
      money += bonus;
      floats.add(`守住了 +${bonus}`, 480, 330, '#FFCF33', 40);
      rest = 9;
    }
  }
  // 每一格能看到多長的路，給提示和自動玩家用
  const worth = [];
  for (let c = 0; c < 12; c++) for (let y = 0; y < 8; y++) if (!road.has(`${c},${y}`)) { const [x, py] = grid.mid(c, y); let n = 0; for (let d = 0; d < total; d += 20) { const [a, b] = place(d); if (Math.hypot(a - x, b - py) < 170) n++; } worth.push([n, c, y]); }
  worth.sort((a, b) => b[0] - a[0]);
  const spot = () => worth.find(([, c, y]) => !cats.some((q) => q.c === c && q.r === y));
  let ask = null;
  return {
    timed: true,
    get state() { return { money, cats, wave, cake }; },
    hint() { const [, c, y] = spot(); ask = [c, y, 3]; ctx.say('這一格看得到最長的路，放貓很划算。'); },
    bot() {
      if (over) return null;
      if (menu) {
        if (menu.cat) { const q = menu.list[0]; return { tap: [q.x + 20, q.y + 20] }; }
        const want = [1, 2, 3, 1, 2, 4, 2, 4, 1, 4, 2, 4][cats.length % 12];
        const q = menu.list[want - 1];
        return { tap: [q.x + 20, q.y + 20] };
      }
      const up = cats.filter((q) => q.lv < 4 && q.t !== 3).sort((a, b) => upCost(a) - upCost(b))[0];
      if (up && cats.length >= 4 && money >= upCost(up)) return { tap: [up.x, up.y] };
      const want = [1, 2, 3, 1, 2, 4, 2, 4, 1, 4, 2, 4][cats.length % 12];
      if ((cats.length < 4 || !up || money > 260) && money >= CATS[want].cost) { const [, c, y] = spot(); return { tap: grid.mid(c, y) }; }
      return null;
    },
    down(p) {
      if (over) return;
      if (menu) {
        const q = menu.list.find((o) => p.x > o.x && p.x < o.x + o.w && p.y > o.y && p.y < o.y + o.h);
        if (q) { pick(q.i); return; }
        menu = null;
        return;
      }
      if (rest > 0 && next.hit(p)) { money += Math.ceil(rest); start(); return; }
      if (speed.hit(p)) { fast = !fast; ctx.audio.click(); return; }
      const at = grid.at(p);
      if (!at || p.y < TOP) return;
      if (road.has(at.join())) { ctx.say('這裡是路，貓要放在旁邊的草地。'); return; }
      open(...at);
    },
    update(dt) {
      floats.update(dt);
      if (ask && (ask[2] -= dt) <= 0) ask = null;
      for (let i = 0; i < (fast ? 2 : 1) && !over; i++) tick(dt);
    },
    draw(g) {
      g.drawImage(ctx.img('defend/bg.svg'), 0, 0, W, H);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      for (const [w, c] of [[66, '#B98A55'], [56, '#EBCB94']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const q of path) g.lineTo(...q); g.stroke(); }
      g.setLineDash([2, 34]);
      g.strokeStyle = '#D9B277';
      g.lineWidth = 9;
      g.stroke();
      g.setLineDash([]);
      const box = (c, y, fill) => { const [x, py] = grid.mid(c, y); g.fillStyle = fill; g.beginPath(); g.roundRect(x - 38, py - 38, 76, 76, 12); g.fill(); };
      if (ask) box(ask[0], ask[1], `rgba(255,207,51,${0.45 + 0.35 * Math.sin(ask[2] * 9)})`);
      if (menu) {
        box(menu.c, menu.r, 'rgba(255,255,255,.55)');
        const q = menu.cat;
        if (q) { g.fillStyle = 'rgba(255,255,255,.22)'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(q.x, q.y, stat(q).far, 0, TAU); g.fill(); g.stroke(); }
      }
      const [cx, cy] = path.at(-1);
      shadow(g, cx, cy + 40, 50);
      pic(g, ctx.img('defend/cake.svg'), cx, cy - 10, 104);
      const all = [...cats.map((q) => [q.y, () => {
        shadow(g, q.x, q.y + 32, 30);
        pic(g, ctx.img(`defend/cat-${q.t}.svg`), q.x, q.y - 8 - q.hop * 5, 76 + q.lv * 3);
        for (let i = 1; i < q.lv; i++) text(g, '★', q.x - 18 * (q.lv / 2) + i * 18, q.y + 34, { size: 19, fill: '#FFCF33' });
      }]), ...mice.map((q) => { const [x, y, f] = place(q.d); return [y + q.off, () => {
        shadow(g, x, y + q.off + 20, q.w * 0.4);
        if (q.slow) { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x, y + q.off + 20, q.w * 0.5, 9, 0, 0, TAU); g.fill(); }
        pic(g, ctx.img(q.t === 'king' ? 'defend/king.svg' : `defend/mouse-${q.t}.svg`), x, y + q.off - Math.abs(Math.sin(q.d / 14)) * 5 - (q.t === 'king' ? 26 : 4), q.w * (q.flash ? 1.12 : 1), { flip: f < 0 ? -1 : 1 });
        if (q.hp < q.full) bar(g, x - 24, y + q.off - q.w * 0.62 - 8, 48, 11, q.hp / q.full, '#E8533F');
      }]; })];
      all.sort((a, b) => a[0] - b[0]).forEach((q) => q[1]());
      for (const b of shots) { g.fillStyle = b.s.color; g.strokeStyle = '#12343B'; g.lineWidth = 3; g.beginPath(); g.arc(b.x, b.y, b.s.blast ? 11 : 8, 0, TAU); g.fill(); g.stroke(); }
      for (const q of puffs) { g.globalAlpha = (1 - q.t) * 0.6; g.fillStyle = q.color; g.beginPath(); g.arc(q.x, q.y, q.far * (0.5 + q.t * 0.5), 0, TAU); g.fill(); g.globalAlpha = 1; }
      tile(g, -10, -14, W + 20, 90, '#FFF3D1', { r: 14, shine: false });
      plate(g, 16, 14, 140, 48, `$ ${money}`, { size: 28, fill: '#FFCF33' });
      pic(g, ctx.img('defend/cake.svg'), 190, 38, 50);
      bar(g, 222, 26, 150, 24, cake / CAKE, cake < 4 ? '#E8533F' : '#F2789F');
      plate(g, 390, 14, 212, 48, free ? `第 ${Math.max(1, wave)} 波` : `第 ${Math.max(1, wave)} / ${waves} 波`, { size: 25 });
      if (rest > 0) { next.label = `放牠們來 ${Math.ceil(rest)}`; next.draw(g, { on: true, size: 25 }); }
      speed.draw(g, { on: fast, size: 25 });
      if (menu) for (const o of menu.list) {
        const q = menu.cat;
        const price = q ? (o.i ? Math.round(q.spent * 0.7) : upCost(q)) : CATS[o.i + 1].cost;
        const poor = !(q && o.i) && money < price;
        g.globalAlpha = 1;
        tile(g, o.x, o.y, o.w, o.h, poor ? '#DCE6E8' : '#fff', { r: 14, shine: false });
        const mid = o.x + o.w / 2;
        if (q) {
          text(g, o.i ? '送牠回家' : q.lv >= 4 ? '已經最強' : '升級', mid, o.y + o.h / 3, { size: o.h * 0.31, fill: '#12343B', line: null });
          if (o.i || q.lv < 4) text(g, `${o.i ? '+' : '$'} ${price}`, mid, o.y + o.h * 0.72, { size: o.h * 0.3, fill: poor ? '#E8533F' : '#2F8F83', line: null });
        } else {
          pic(g, ctx.img(`defend/cat-${o.i + 1}.svg`), mid, o.y + o.h * 0.29, o.h * 0.47);
          text(g, `$ ${price}`, mid, o.y + o.h * 0.64, { size: o.h * 0.18, fill: poor ? '#E8533F' : '#2F8F83', line: null });
          text(g, CATS[o.i + 1].tip, mid, o.y + o.h * 0.85, { size: ctx.narrow ? 27 : 17, fill: '#12343B', line: null });
        }
      }
      floats.draw(g);
    },
  };
}
