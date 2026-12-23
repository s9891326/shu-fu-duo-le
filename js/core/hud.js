// 會輸的遊戲共用的畫面元件：文字、愛心、時間條、飄字、按鈕。
import { clamp, TAU, W, H } from './util.js';

const INK = '#12343B';
export const font = (size) => `${size}px Huninn, "PingFang TC", "Microsoft JhengHei", sans-serif`;

export function text(g, words, x, y, { size = 28, align = 'center', fill = '#fff', line = INK } = {}) {
  g.font = font(size);
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (line) {
    g.strokeStyle = line;
    g.lineWidth = Math.max(5, size * 0.22);
    g.strokeText(words, x, y);
  }
  g.fillStyle = fill;
  g.fillText(words, x, y);
}

export function shade(g) {
  g.fillStyle = 'rgba(18,52,59,.45)';
  g.fillRect(0, 0, W, H);
}

export function heart(g, x, y, r, full = true) {
  g.beginPath();
  g.moveTo(x, y + r);
  g.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.8, y - r * 1.3, x, y - r * 0.4);
  g.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.7, y - r * 0.1, x, y + r);
  g.fillStyle = full ? '#E8533F' : '#DCE6E8';
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.stroke();
  g.fill();
}
export function hearts(g, x, y, n, max, gap = 38) {
  if (!max) return;
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.beginPath();
  g.roundRect(x - 23, y - 22, (max - 1) * gap + 46, 44, 14);
  g.fill();
  for (let i = 0; i < max; i++) heart(g, x + i * gap, y, 14, i < n);
}

// 白底圓角牌子，中間放字
export function plate(g, x, y, w, h, words, { size = 26, fill = '#fff', color = INK } = {}) {
  g.fillStyle = fill;
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(x, y, w, h, 12);
  g.fill();
  g.stroke();
  text(g, words, x + w / 2, y + h / 2 + 1, { size, fill: color, line: null });
}

export function bar(g, x, y, w, h, k, color = '#5CC3E8') {
  g.fillStyle = '#fff';
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(x, y, w, h, h / 2);
  g.fill();
  const v = clamp(k) * (w - 6);
  if (v > 2) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x + 3, y + 3, v, h - 6, Math.min(v, h - 6) / 2);
    g.fill();
  }
  g.beginPath();
  g.roundRect(x, y, w, h, h / 2);
  g.stroke();
}
// 時間條：剩不多時變紅
export const clock = (g, x, y, w, left, total) => bar(g, x, y, w, 22, left / total, left / total < 0.25 ? '#E8533F' : '#5CC3E8');

export function shadow(g, x, y, rx, ry = rx * 0.3) {
  g.fillStyle = 'rgba(18,52,59,.2)';
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
}

// 往上飄的字：+50、連擊
export class Floats {
  constructor() { this.list = []; }
  add(words, x, y, fill = '#FFCF33', size = 34) { this.list.push({ words, x, y, fill, size, t: 0 }); }
  update(dt) {
    for (const f of this.list) { f.t += dt; f.y -= dt * 60; }
    this.list = this.list.filter((f) => f.t < 1);
  }
  draw(g) {
    for (const f of this.list) {
      g.save();
      g.globalAlpha = Math.min(1, (1 - f.t) * 2.5);
      text(g, f.words, f.x, f.y, { size: f.size * Math.min(1, 0.6 + f.t * 4), fill: f.fill });
      g.restore();
    }
  }
}
