import { easeOut, makeCanvas, W, H } from '../js/core/util.js';

// size：每塊在 800×600 原圖上的邊長；swap：有幾對磁磚連位置都貼錯
const LEVELS = [
  { art: 1, cols: 5, rows: 4, swap: 0 },
  { art: 2, cols: 6, rows: 4, swap: 0 },
  { art: 3, cols: 5, rows: 4, swap: 5 },
  { art: 4, cols: 6, rows: 4, swap: 7 },
  { art: 5, cols: 7, rows: 5, swap: 8 },
  { art: 6, cols: 6, rows: 4, swap: 10 },
  { art: 1, cols: 7, rows: 5, swap: 12 },
  { art: 4, cols: 7, rows: 5, swap: 14 },
  { art: 5, cols: 8, rows: 6, swap: 16 },
  { art: 6, cols: 8, rows: 6, swap: 20 },
];
const N = 20; // 比對用的縮圖邊長
const SAME = 13; // 平均色差低於這個值，肉眼就分不出來

export const needs = (lv) => ({ assets: [`tiles/mosaic-${LEVELS[lv].art}.svg`] });

export default function tiles(ctx) {
  const r = ctx.rand;
  const { art: id, cols, rows, swap } = LEVELS[ctx.level];
  const art = ctx.img(`tiles/mosaic-${id}.svg`);
  const src = Math.min(800 / cols, 600 / rows);
  const sx0 = (800 - src * cols) / 2;
  const sy0 = (600 - src * rows) / 2;
  const px = art.width / 800;
  const size = Math.min(760 / cols, 560 / rows);
  const ox = (W - cols * size) / 2;
  const oy = (H - rows * size) / 2;

  // 每塊縮成小圖，用來判斷「貼這裡、轉這樣」跟正確答案看起來是否一樣
  const mini = makeCanvas(N, N).getContext('2d', { willReadFrequently: true });
  const list = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      mini.drawImage(art, (sx0 + x * src) * px, (sy0 + y * src) * px, src * px, src * px, 0, 0, N, N);
      list.push({ hx: x, hy: y, x, y, turn: 0, data: mini.getImageData(0, 0, N, N).data, from: 0, t: 1, dx: 0, dy: 0 });
    }
  }
  const home = (x, y) => list[y * cols + x];
  function fits(t, turn = t.turn) {
    const want = home(t.x, t.y);
    const k = turn % 4;
    if (t === want && k === 0) return true;
    let sum = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        // 轉 k 個 90 度之後，(x, y) 這一點原本在哪裡
        let a = x;
        let b = y;
        for (let i = 0; i < k; i++) [a, b] = [b, N - 1 - a];
        const p = (b * N + a) * 4;
        const q = (y * N + x) * 4;
        sum += Math.abs(t.data[p] - want.data[q]) + Math.abs(t.data[p + 1] - want.data[q + 1]) + Math.abs(t.data[p + 2] - want.data[q + 2]);
      }
    }
    return sum / (N * N * 3) < SAME;
  }

  const order = r.shuffle(list);
  for (let i = 0; i < swap * 2; i += 2) {
    const [a, b] = [order[i], order[i + 1]];
    [a.x, a.y, b.x, b.y] = [b.x, b.y, a.x, a.y];
  }
  // 留兩塊本來就對的，讓人有個起點
  const anchors = new Set(order.slice(-2));
  for (const t of list) {
    if (!anchors.has(t)) t.turn = r.int(1, 3);
    t.from = t.turn;
  }

  let hint = 0;
  let seal = 0;
  let over = false;
  let held = null;
  const right = () => list.filter((t) => fits(t)).length;
  ctx.say(swap ? '點一下轉九十度；位置不對的，拖到另一塊上面交換。' : '點一下磁磚轉九十度，讓花紋接起來。');
  ctx.setProgress(right() / list.length);

  const at = (p) => {
    const x = Math.floor((p.x - ox) / size);
    const y = Math.floor((p.y - oy) / size);
    return list.find((q) => q.x === x && q.y === y);
  };
  function check() {
    const n = right();
    ctx.setProgress(n / list.length);
    if (n === list.length) {
      over = true;
      // 看起來一樣的磁磚可能互換過，收尾時悄悄歸位
      for (const t of list) Object.assign(t, { x: t.hx, y: t.hy, turn: 0, from: 0 });
      setTimeout(() => ctx.finish(), 260);
    }
  }

  return {
    state: { list, ox, oy, size, fits },
    hint() { hint = 1.8; },
    down(p) {
      const t = over ? null : at(p);
      if (t) held = { t, x: p.x, y: p.y, moved: false };
    },
    move(p) {
      if (!held) return;
      if (Math.hypot(p.x - held.x, p.y - held.y) > size * 0.22) held.moved = true;
      if (held.moved && swap) {
        held.t.dx = p.x - held.x;
        held.t.dy = p.y - held.y;
      }
    },
    up(p) {
      if (!held) return;
      const { t, moved } = held;
      held = null;
      if (moved && swap) {
        const other = at(p);
        if (other && other !== t) {
          const [tx, ty, x, y] = [other.x, other.y, t.x, t.y];
          // 交換後從原本的畫面位置滑過去
          other.dx = (tx - x) * size;
          other.dy = (ty - y) * size;
          t.dx += (x - tx) * size;
          t.dy += (y - ty) * size;
          Object.assign(t, { x: tx, y: ty });
          Object.assign(other, { x, y });
          ctx.audio.thud();
        }
      } else {
        t.from = t.turn;
        t.turn++;
        t.t = 0;
        ctx.audio.click();
      }
      check();
    },
    update(dt) {
      hint = Math.max(0, hint - dt);
      if (over) seal = Math.min(1, seal + dt * 1.5);
      for (const t of list) {
        t.t = Math.min(1, t.t + dt * 5.5);
        if (held?.t !== t) {
          const k = Math.max(0, 1 - dt * 14);
          t.dx *= k;
          t.dy *= k;
        }
      }
    },
    draw(g) {
      g.fillStyle = '#C9DADB';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#F4FAFA';
      for (let y = -1; y < 10; y++) for (let x = -1; x < 13; x++) g.fillRect(x * 80 + 2, y * 80 + 2, 76, 76);
      g.fillStyle = '#12343B';
      g.beginPath();
      g.roundRect(ox - 10, oy - 10, cols * size + 20, rows * size + 20, 8);
      g.fill();
      g.fillStyle = '#A9C0C2';
      g.fillRect(ox - 4, oy - 4, cols * size + 8, rows * size + 8);
      const lift = (t) => (held?.t === t && held.moved ? 9 : 0) + (1 - t.t) + Math.min(1, Math.abs(t.dx) + Math.abs(t.dy));
      for (const t of [...list].sort((a, b) => lift(a) - lift(b))) {
        const e = easeOut(t.t);
        const a = (t.from + (t.turn - t.from) * e) * (Math.PI / 2);
        const grow = 1 + Math.sin(Math.PI * t.t) * 0.08 + (held?.t === t && held.moved ? 0.08 : 0);
        const inset = 2 * (1 - seal);
        const s = size - inset * 2;
        g.save();
        g.translate(ox + (t.x + 0.5) * size + t.dx, oy + (t.y + 0.5) * size + t.dy);
        g.rotate(a);
        g.scale(grow, grow);
        g.drawImage(art, (sx0 + t.hx * src) * px, (sy0 + t.hy * src) * px, src * px, src * px, -s / 2, -s / 2, s, s);
        if (hint > 0 && !fits(t)) {
          g.globalAlpha = Math.abs(Math.sin(hint * 5));
          g.strokeStyle = '#F2789F';
          g.lineWidth = Math.min(10, size * 0.07);
          g.strokeRect(-s / 2 + 4, -s / 2 + 4, s - 8, s - 8);
        }
        g.restore();
      }
    },
  };
}
