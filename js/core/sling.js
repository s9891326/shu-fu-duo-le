// 往後拉、放開就射出去：投籃、撞球、高爾夫共用。拉的起點可以在畫面任何地方。
import { TAU } from './util.js';

export class Sling {
  constructor({ far = 230, power = 5 }) { Object.assign(this, { far, power, from: null, pull: null }); }
  down(p) { this.from = [p.x, p.y]; this.pull = null; }
  move(p) {
    if (!p.down || !this.from) return;
    const [dx, dy] = [this.from[0] - p.x, this.from[1] - p.y];
    const d = Math.hypot(dx, dy);
    const k = Math.min(1, this.far / (d || 1));
    this.pull = d < 14 ? null : [dx * k * this.power, dy * k * this.power];
  }
  // 放開時回傳速度，拉太短就是取消
  up(p) { this.move({ ...p, x: p.x, y: p.y, down: true }); const v = this.pull; this.from = this.pull = null; return v; }
  get k() { return this.pull ? Math.hypot(...this.pull) / (this.far * this.power) : 0; }
  // 測試用：要射出 [vx, vy] 該怎麼拉
  drag(vx, vy, x = 480, y = 360) { return { drag: [[x, y], [x - vx / this.power, y - vy / this.power]] }; }
  arrow(g, x, y, gap = 24) {
    if (!this.pull) return;
    const a = Math.atan2(this.pull[1], this.pull[0]);
    const len = 40 + this.k * 150;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.lineCap = g.lineJoin = 'round';
    for (const [c, w] of [['#12343B', 16], [this.k > 0.8 ? '#E8533F' : this.k > 0.45 ? '#FF9F4A' : '#FFCF33', 9]]) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(gap, 0);
      g.lineTo(gap + len, 0);
      g.moveTo(gap + len - 16, -14);
      g.lineTo(gap + len, 0);
      g.lineTo(gap + len - 16, 14);
      g.stroke();
    }
    g.restore();
  }
}
export function dots(g, list, r = 5) { g.fillStyle = 'rgba(255,255,255,.85)'; g.strokeStyle = '#12343B'; g.lineWidth = 2; list.forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, r * (1 - (i / list.length) * 0.6), 0, TAU); g.fill(); g.stroke(); }); }
