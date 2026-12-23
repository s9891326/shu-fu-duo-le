import { easeOut, W, H } from '../js/core/util.js';

const S = 200;
const K = 0.92;
const COLS = 4;
const ROWS = 3;

export const needs = (lv) => ({ assets: [`tiles/mosaic-${lv + 1}.svg`] });

export default function tiles(ctx) {
  const r = ctx.rand;
  const art = ctx.img(`tiles/mosaic-${ctx.level + 1}.svg`);
  const px = art.width / 800;
  const size = S * K;
  const ox = (W - COLS * size) / 2;
  const oy = (H - ROWS * size) / 2;
  const list = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      list.push({ x, y, turn: r.int(1, 3), from: 0, t: 1, glow: 0 });
    }
  }
  // 留兩塊本來就對的，讓人有個起點
  r.shuffle(list).slice(0, 2).forEach((t) => { t.turn = 0; });
  list.forEach((t) => { t.from = t.turn; });

  let hint = 0;
  let seal = 0;
  let over = false;
  const right = () => list.filter((t) => t.turn % 4 === 0).length;
  ctx.say('點一下磁磚轉九十度，讓花紋接起來。');
  ctx.setProgress(right() / list.length);

  return {
    state: list,
    hint() { hint = 1.8; },
    down(p) {
      const x = Math.floor((p.x - ox) / size);
      const y = Math.floor((p.y - oy) / size);
      const t = list.find((q) => q.x === x && q.y === y);
      if (!t || over) return;
      t.from = t.turn;
      t.turn++;
      t.t = 0;
      ctx.audio.click();
      ctx.setProgress(right() / list.length);
      if (right() === list.length) {
        over = true;
        setTimeout(() => ctx.finish(), 260);
      }
    },
    update(dt) {
      hint = Math.max(0, hint - dt);
      if (over) seal = Math.min(1, seal + dt * 1.5);
      for (const t of list) t.t = Math.min(1, t.t + dt * 5.5);
    },
    draw(g) {
      g.fillStyle = '#C9DADB';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#F4FAFA';
      for (let y = -1; y < 10; y++) for (let x = -1; x < 13; x++) g.fillRect(x * 80 + 2, y * 80 + 2, 76, 76);
      g.fillStyle = '#12343B';
      g.beginPath();
      g.roundRect(ox - 10, oy - 10, COLS * size + 20, ROWS * size + 20, 8);
      g.fill();
      g.fillStyle = '#A9C0C2';
      g.fillRect(ox - 4, oy - 4, COLS * size + 8, ROWS * size + 8);
      const order = [...list].sort((a, b) => b.t - a.t);
      for (const t of order) {
        const e = easeOut(t.t);
        const a = (t.from + (t.turn - t.from) * e) * (Math.PI / 2);
        const lift = 1 + Math.sin(Math.PI * t.t) * 0.08;
        const inset = 2 * (1 - seal);
        const s = size - inset * 2;
        g.save();
        g.translate(ox + (t.x + 0.5) * size, oy + (t.y + 0.5) * size);
        g.rotate(a);
        g.scale(lift, lift);
        g.drawImage(art, t.x * S * px, t.y * S * px, S * px, S * px, -s / 2, -s / 2, s, s);
        if (hint > 0 && t.turn % 4) {
          g.globalAlpha = Math.abs(Math.sin(hint * 5));
          g.strokeStyle = '#F2789F';
          g.lineWidth = 10;
          g.strokeRect(-s / 2 + 5, -s / 2 + 5, s - 10, s - 10);
        }
        g.restore();
      }
    },
  };
}
