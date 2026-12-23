// 不常變的畫面先畫在一張底圖上，每一格只重畫有變動的那一小塊，再整張貼到畫面。
// 沒有硬體加速的電腦每一格重畫全部圖層會掉幀，差別就在這裡。
import { makeCanvas, union, W, H } from './util.js';

export class Scene {
  // paint(g, box)：畫出 box 範圍內的底；layers：疊在上面、有 flush() 和 draw(g) 的圖層
  constructor(ctx, paint, layers = []) {
    Object.assign(this, { ctx, paint, layers, box: null });
    this.canvas = makeCanvas(1, 1);
    this.g = this.canvas.getContext('2d');
  }

  mark(x0, y0, x1, y1) { this.box = union(this.box, [x0, y0, x1, y1]); }
  markAll() { this.box = [0, 0, W, H]; }

  draw(out) {
    const { canvas, g, layers } = this;
    const { width, height } = out.canvas;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      this.markAll();
    }
    for (const l of layers) {
      const b = l.flush();
      if (b) this.mark(...b);
    }
    if (this.box) {
      // 對齊到實際像素，重畫的邊界才不會有接縫
      const s = this.ctx.scale;
      const x0 = Math.max(0, Math.floor((this.box[0] - 2) * s));
      const y0 = Math.max(0, Math.floor((this.box[1] - 2) * s));
      const x1 = Math.min(width, Math.ceil((this.box[2] + 2) * s));
      const y1 = Math.min(height, Math.ceil((this.box[3] + 2) * s));
      this.box = null;
      if (x1 > x0 && y1 > y0) {
        g.save();
        g.beginPath();
        g.rect(x0, y0, x1 - x0, y1 - y0);
        g.clip();
        g.clearRect(x0, y0, x1 - x0, y1 - y0);
        g.scale(s, s);
        this.paint(g, [x0 / s, y0 / s, x1 / s, y1 / s]);
        for (const l of layers) l.draw(g);
        g.restore();
      }
    }
    out.save();
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.drawImage(canvas, 0, 0);
    out.restore();
  }
}
