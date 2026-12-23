// 經典小遊戲共用的零件：格子、方塊、棋子、按鈕、滑動手勢、花紋底。
import { clamp, TAU, W, H } from './util.js';
import { text } from './hud.js';

export const INK = '#12343B';
export const COLORS = ['#E8533F', '#FFCF33', '#5CC3E8', '#6CBF4B', '#F2789F', '#B497D6', '#FF9F4A', '#2F8F83', '#A9714B', '#F4FAFA'];

// 整片底色加淡淡的花紋
export function backdrop(g, base, mark = 'rgba(255,255,255,.12)', gap = 60) {
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  g.fillStyle = mark;
  for (let y = 0, k = 0; y <= H + gap; y += gap, k++) for (let x = k % 2 ? gap / 2 : 0; x <= W + gap; x += gap) { g.beginPath(); g.arc(x, y, gap * 0.13, 0, TAU); g.fill(); }
}

export function tile(g, x, y, w, h, fill, { r = 10, line = 4, shine = true } = {}) {
  g.fillStyle = fill;
  g.strokeStyle = INK;
  g.lineWidth = line;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
  if (shine) {
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.beginPath();
    g.roundRect(x + w * 0.1, y + h * 0.09, w * 0.8, h * 0.1, h * 0.05);
    g.fill();
  }
  if (line) { g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); }
}

export function disc(g, x, y, r, fill, { line = 4, shine = true } = {}) {
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TAU);
  g.fillStyle = fill;
  g.fill();
  if (line) { g.strokeStyle = INK; g.lineWidth = line; g.stroke(); }
  if (shine) { g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(x - r * 0.32, y - r * 0.36, Math.max(0, r * 0.22), 0, TAU); g.fill(); }
}

export function pic(g, img, x, y, w, { a = 0, h = (w * img.h) / img.w, flip = 1 } = {}) {
  g.save();
  g.translate(x, y);
  if (a) g.rotate(a);
  if (flip < 0) g.scale(-1, 1);
  g.drawImage(img, -w / 2, -h / 2, w, h);
  g.restore();
}

// 放在指定範圍正中央的格子
export class Grid {
  constructor(cols, rows, [x, y, w, h] = [40, 40, 880, 640], max = 120) {
    const s = Math.min(max, w / cols, h / rows);
    Object.assign(this, { cols, rows, s, x: x + (w - s * cols) / 2, y: y + (h - s * rows) / 2 });
  }
  at(p) {
    const c = Math.floor((p.x - this.x) / this.s);
    const r = Math.floor((p.y - this.y) / this.s);
    return this.has(c, r) ? [c, r] : null;
  }
  has(c, r) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows; }
  mid(c, r) { return [this.x + (c + 0.5) * this.s, this.y + (r + 0.5) * this.s]; }
  i(c, r) { return r * this.cols + c; }
  frame(g, fill, pad = 10) { tile(g, this.x - pad, this.y - pad, this.cols * this.s + pad * 2, this.rows * this.s + pad * 2, fill, { r: 14, line: 6, shine: false }); }
}

export class Button {
  constructor(x, y, w, h, label, value = label) { Object.assign(this, { x, y, w, h, label, value }); }
  hit(p) { return p.x > this.x - 4 && p.x < this.x + this.w + 4 && p.y > this.y - 4 && p.y < this.y + this.h + 4; }
  get mid() { return [this.x + this.w / 2, this.y + this.h / 2]; }
  draw(g, { on = false, off = false, fill = on ? '#FFCF33' : '#fff', size = Math.min(34, this.h * 0.55) } = {}) {
    g.save();
    if (off) g.globalAlpha = 0.4;
    tile(g, this.x, this.y, this.w, this.h, fill, { shine: false, r: 12 });
    text(g, this.label, this.x + this.w / 2, this.y + this.h / 2 + 2, { size, fill: INK, line: null });
    g.restore();
  }
}

export const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
export const codeOf = ([x, y]) => (x > 0 ? 'ArrowRight' : x < 0 ? 'ArrowLeft' : y > 0 ? 'ArrowDown' : 'ArrowUp');

// 滑一下算一個方向；long 為 true 時不放手可以一直滑
export function swiper(go, { long = false, far = 34 } = {}) {
  let from = null;
  return {
    down(p) { from = [p.x, p.y]; },
    move(p) {
      if (!p.down || !from) return;
      const [dx, dy] = [p.x - from[0], p.y - from[1]];
      if (Math.hypot(dx, dy) < far) return;
      go(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
      from = long ? [p.x, p.y] : null;
    },
    up() { from = null; },
  };
}

// 廣度優先找路，回傳從起點到終點的格子（含起點），走不到就是 null
export function route(from, done, next) {
  const key = (q) => q.join();
  const back = new Map([[key(from), null]]);
  const todo = [from];
  for (const q of todo) {
    if (done(q)) {
      const out = [];
      for (let k = q; k; k = back.get(key(k))) out.unshift(k);
      return out;
    }
    for (const n of next(q)) if (!back.has(key(n))) { back.set(key(n), q); todo.push(n); }
  }
  return null;
}
export const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const near = (v, to, k) => v + clamp(to - v, -k, k);
