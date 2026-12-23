// 「想要的東西」清單：上面一排淡淡的圖示，拿到一個就亮一個。娃娃機和撈金魚共用。
import { easeOut, TAU } from './util.js';

export class Wish {
  // kinds：指定要哪幾種（可以重複）；null 表示哪種都可以，用 count 指定數量
  constructor({ kinds = null, count = kinds.length, image, aspect = 1 }) {
    Object.assign(this, { image, aspect });
    this.slots = Array.from({ length: count }, (_, i) => ({ want: kinds ? kinds[i] : null, got: null, pop: 0 }));
  }

  get left() { return this.slots.filter((s) => s.got === null).length; }
  get done() { return 1 - this.left / this.slots.length; }
  wants(kind) { return this.slots.some((s) => s.got === null && (s.want === null || s.want === kind)); }

  take(kind) {
    const s = this.slots.find((q) => q.got === null && q.want === kind) || this.slots.find((q) => q.got === null && q.want === null);
    if (!s) return false;
    s.got = kind;
    s.pop = 1;
    return true;
  }

  update(dt) { for (const s of this.slots) s.pop = Math.max(0, s.pop - dt * 2); }

  draw(g, cx, cy, size, gap = size * 1.25) {
    this.slots.forEach((s, i) => {
      const x = cx + (i - (this.slots.length - 1) / 2) * gap;
      const w = size * this.aspect;
      g.fillStyle = s.got === null ? 'rgba(255,255,255,.45)' : '#FFF3D1';
      g.strokeStyle = '#12343B';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(x - gap / 2 + 3, cy - size * 0.56, gap - 6, size * 1.12, 10);
      g.fill();
      g.stroke();
      const kind = s.got ?? s.want;
      if (kind === null) {
        g.fillStyle = 'rgba(18,52,59,.25)';
        g.beginPath();
        g.arc(x, cy, size * 0.12, 0, TAU);
        g.fill();
        return;
      }
      const k = 1 + easeOut(s.pop) * 0.35 * Math.sin(s.pop * Math.PI);
      g.globalAlpha = s.got === null ? 0.4 : 1;
      g.drawImage(this.image(kind), x - (w * k) / 2, cy - (size * k) / 2, w * k, size * k);
      g.globalAlpha = 1;
    });
  }
}
