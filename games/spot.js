import { Scene } from '../js/core/scene.js';
import { Floats, clock as clockBar, hearts, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const RW = 450;
const RH = 600;
const LEFT = [20, 490];
const TOP = 16;
const SHELF = [200, 375, 550];
const LIVES = 5;
// 東西都借用其他遊戲的圖。flip：左右不對稱，可以拿來翻面
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
const POOL = [
  ...seq(10, (i) => ({ src: `claw/doll-${i}.svg`, h: 104 })),
  ...seq(9, (i) => ({ src: `pachinko/prize-${i}.svg`, h: 92 })),
  ...seq(6, (i) => ({ src: `slime/charm-${i}.svg`, h: 74 })),
  ...[1, 2, 3, 4, 5, 6].map((i) => ({ src: `goldfish/fish-${i}.svg`, h: 52, flip: true })),
  ...[1, 2, 4, 8, 9, 11].map((i) => ({ src: `frames/pic-${i}.svg`, h: 100, flip: true })),
  ...['strawberry', 'blueberry', 'cream'].map((n) => ({ src: `pancake/${n}.svg`, h: 86 })),
];

export const needs = (lv) => ({ assets: [`spot/room-${(lv % 4) + 1}.svg`, ...POOL.map((q) => q.src)] });

export default function spot(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const want = rampInt(lv, 4, 9);
  const TIME = rampInt(lv, 90, 130);
  const per = rampInt(lv, 4, 6);
  const subtle = ramp(lv, 0, 1);
  const room = `spot/room-${(lv % 4) + 1}.svg`;
  const things = [];
  const bag = r.shuffle(POOL);
  SHELF.forEach((y) => {
    const step = 410 / per;
    for (let i = 0; i < per; i++) {
      const q = bag.pop() || r.pick(POOL);
      const img = ctx.img(q.src);
      let h = q.h * r.range(0.92, 1.08);
      let w = (h * img.w) / img.h;
      const fit = Math.min(1, (step * 1.02) / w);
      w *= fit;
      h *= fit;
      things.push({ q, x: 20 + step * (i + 0.5) + r.range(-4, 4), y, w, h, flip: q.flip && r() < 0.5 });
    }
  });
  // 右邊那張：挑幾個改掉
  const other = things.map((t) => ({ ...t }));
  const diffs = r.shuffle(things.map((_, i) => i)).slice(0, want).map((i, n) => {
    const t = other[i];
    const ways = ['gone', 'swap', 'size', 'tilt', ...(t.q.flip ? ['flip', 'flip', 'flip'] : [])];
    // 愈後面愈少整個不見，愈多小改動
    const way = n < want * (0.5 - subtle * 0.3) ? r.pick(['gone', 'swap']) : r.pick(ways.slice(2));
    if (way === 'gone') t.gone = true;
    if (way === 'swap') {
      const like = r.shuffle(POOL.filter((q) => q.src !== t.q.src && q.src.split('/')[0] === t.q.src.split('/')[0]))[0];
      t.q = like;
      const img = ctx.img(like.src);
      t.w = Math.min(t.w * 1.05, (t.h * img.w) / img.h);
      t.h = (t.w * img.h) / img.w;
    }
    if (way === 'size') { const k = 0.72 + subtle * 0.08; t.w *= k; t.h *= k; }
    if (way === 'tilt') t.a = (r() < 0.5 ? -1 : 1) * (0.42 - subtle * 0.14);
    if (way === 'flip') t.flip = !t.flip;
    return { i, way, x: things[i].x, y: things[i].y - things[i].h / 2, rad: Math.max(40, Math.max(things[i].w, things[i].h) / 2 + 6), found: 0 };
  });
  // 有一半的改動換到左邊，免得只看右邊就知道哪裡怪
  for (const d of diffs) if (r() < 0.5) [things[d.i], other[d.i]] = [other[d.i], things[d.i]];
  const floats = new Floats();
  const wrong = [];
  let life = LIVES;
  let time = TIME;
  let clock = 0;
  let over = false;
  let tip = null;
  const scene = new Scene(ctx, paint);
  ctx.say(`兩張圖有 ${want} 個地方不一樣，點出來。提示一次會少 12 秒。`);

  return {
    get state() { return { diffs, LEFT, TOP, over }; },
    timed: true,
    css: 'pointer',
    hint() {
      const left = diffs.filter((d) => !d.found);
      if (over || !left.length || tip) return;
      time = Math.max(1, time - 12);
      floats.add('-12 秒', 480, 640, '#FF9A8A');
      tip = { d: r.pick(left), t: 2.2 };
    },
    down(p) {
      if (over) return;
      const side = LEFT.findIndex((x) => p.x >= x && p.x <= x + RW);
      if (side < 0 || p.y < TOP || p.y > TOP + RH) return;
      const x = p.x - LEFT[side];
      const y = p.y - TOP;
      const hit = diffs.filter((d) => Math.hypot(d.x - x, d.y - y) < d.rad + 8).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
      const d = hit.find((q) => !q.found);
      if (d) {
        d.found = 0.001;
        tip = null;
        const n = diffs.filter((q) => q.found).length;
        ctx.audio.coin(n);
        for (const lx of LEFT) ctx.fx.sparkle(lx + d.x, TOP + d.y, 4, 40);
        ctx.setProgress(n / want);
        if (n === want) { over = true; ctx.finish(`全部找到，還剩 ${Math.ceil(time)} 秒。`); }
        return;
      }
      if (hit.length) return;
      life--;
      wrong.push({ x: p.x, y: p.y, t: 0.7 });
      ctx.audio.hurt();
      if (life <= 0) { over = true; ctx.fail(`點錯五次了，還有 ${diffs.filter((q) => !q.found).length} 個沒找到。`); }
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const d of diffs) if (d.found) d.found = Math.min(1, d.found + dt * 4);
      for (const q of wrong) q.t -= dt;
      while (wrong.length && wrong[0].t <= 0) wrong.shift();
      if (tip) { tip.t -= dt; if (tip.t <= 0) tip = null; }
      if (over) return;
      time = Math.max(0, time - dt);
      if (time <= 0) { over = true; ctx.fail(`時間到，還有 ${diffs.filter((q) => !q.found).length} 個沒找到。`); }
    },
    draw(g) {
      scene.draw(g);
      g.lineCap = 'round';
      const show = over && time <= 0 || life <= 0;
      for (const d of diffs) {
        if (!d.found && !show) continue;
        for (const lx of LEFT) {
          for (const [c, w] of [['#fff', 12], [d.found ? '#E8533F' : '#5CC3E8', 6]]) {
            g.strokeStyle = c;
            g.lineWidth = w;
            g.beginPath();
            g.arc(lx + d.x, TOP + d.y, d.rad, -1.2, -1.2 + TAU * (d.found || 1));
            g.stroke();
          }
        }
      }
      if (tip) {
        g.strokeStyle = '#F2789F';
        g.lineWidth = 8;
        g.globalAlpha = Math.abs(Math.sin(tip.t * 5));
        for (const lx of LEFT) { g.beginPath(); g.arc(lx + tip.d.x, TOP + tip.d.y, tip.d.rad + 10, 0, TAU); g.stroke(); }
        g.globalAlpha = 1;
      }
      for (const q of wrong) {
        g.globalAlpha = clamp(q.t * 2);
        for (const [c, w] of [['#12343B', 15], ['#fff', 8]]) {
          g.strokeStyle = c;
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(q.x - 18, q.y - 18); g.lineTo(q.x + 18, q.y + 18);
          g.moveTo(q.x + 18, q.y - 18); g.lineTo(q.x - 18, q.y + 18);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
      hearts(g, 40, 668, life, LIVES);
      diffs.forEach((_, i) => {
        const on = i < diffs.filter((d) => d.found).length;
        g.fillStyle = on ? '#FFCF33' : '#fff';
        g.strokeStyle = '#12343B';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(480 + (i - (want - 1) / 2) * 34, 668, 12, 0, TAU);
        g.fill();
        g.stroke();
      });
      clockBar(g, 716, 657, 224, time, TIME);
      text(g, `${Math.ceil(time)}`, 700, 669, { size: 26, align: 'right' });
      floats.draw(g);
    },
  };

  function paint(g) {
    g.fillStyle = '#1F7A55';
    g.fillRect(0, 0, W, H);
    [things, other].forEach((list, side) => {
      g.save();
      g.translate(LEFT[side], TOP);
      g.beginPath();
      g.roundRect(0, 0, RW, RH, 12);
      g.save();
      g.clip();
      g.drawImage(ctx.img(room), 0, 0, RW, RH);
      for (const t of list) {
        if (t.gone) continue;
        g.save();
        g.translate(t.x, t.y + 2);
        if (t.a) { g.translate(0, -t.h / 2); g.rotate(t.a); g.translate(0, t.h / 2); }
        if (t.flip) g.scale(-1, 1);
        g.drawImage(ctx.img(t.q.src), -t.w / 2, -t.h, t.w, t.h);
        g.restore();
      }
      g.restore();
      g.strokeStyle = '#12343B';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(0, 0, RW, RH, 12);
      g.stroke();
      g.restore();
    });
  }
}
