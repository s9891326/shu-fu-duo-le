// 可以擦掉（或塗上）的圖層。畫面用 alpha 圖層決定，進度用粗格子計算，不必每格讀像素。
import { makeCanvas, union, W, H } from './util.js';

const CLEAN = 0.15;
const COVERED = 0.7;

const brushes = new Map();
function brush(r) {
  const key = Math.round(r);
  if (!brushes.has(key)) {
    const c = makeCanvas(key * 2, key * 2);
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(key, key, 0, key, key, key);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.78, '#fff');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, key * 2, key * 2);
    brushes.set(key, c);
  }
  return brushes.get(key);
}

export class Layer {
  constructor({ paint, mask = null, full = true, w = W, h = H, cell = 12 }) {
    Object.assign(this, { w, h, cell });
    const soft = makeCanvas(w, h); // 要讀像素，放在記憶體裡畫
    const tg = soft.getContext('2d', { willReadFrequently: true });
    paint(tg);
    if (mask) {
      tg.globalCompositeOperation = 'destination-in';
      tg.drawImage(mask, 0, 0, w, h);
    }
    this.alpha = makeCanvas(w, h);
    this.ag = this.alpha.getContext('2d');
    this.out = makeCanvas(w, h);
    this.og = this.out.getContext('2d');
    this.#scan(tg);
    // 之後只拿來貼，換成顯示卡上的畫布，不用每一格重傳
    this.tex = makeCanvas(w, h);
    this.tex.getContext('2d').drawImage(soft, 0, 0);
    this.set(full);
  }

  #scan(tg) {
    const { w, h, cell } = this;
    this.cols = Math.ceil(w / cell);
    this.rows = Math.ceil(h / cell);
    this.v = new Float32Array(this.cols * this.rows);
    this.on = new Uint8Array(this.cols * this.rows);
    this.total = 0;
    this.bounds = null; // 有東西的範圍，整層更新時只要重畫這裡
    const px = tg.getImageData(0, 0, w, h).data;
    for (let cy = 0; cy < this.rows; cy++) {
      for (let cx = 0; cx < this.cols; cx++) {
        let sum = 0;
        let n = 0;
        for (let y = cy * cell + 1; y < Math.min(h, (cy + 1) * cell); y += 3) {
          for (let x = cx * cell + 1; x < Math.min(w, (cx + 1) * cell); x += 3) {
            sum += px[(y * w + x) * 4 + 3];
            n++;
          }
        }
        if (sum) this.bounds = union(this.bounds, [(cx - 1) * cell, (cy - 1) * cell, (cx + 2) * cell, (cy + 2) * cell]);
        if (n && sum / n > 32) {
          this.on[cy * this.cols + cx] = 1;
          this.total++;
        }
      }
    }
  }

  set(full) {
    const { ag, w, h } = this;
    ag.globalCompositeOperation = 'source-over';
    ag.globalAlpha = 1;
    ag.clearRect(0, 0, w, h);
    if (full) {
      ag.fillStyle = '#fff';
      ag.fillRect(0, 0, w, h);
    }
    this.v.fill(full ? 1 : 0);
    this.empty = !full;
    this.box = this.bounds;
  }

  // 沿著線段蓋筆刷；回傳這一筆改變了多少（給音效和粒子用）
  stroke(x0, y0, x1, y1, r, power, mode = 'erase') {
    const erase = mode === 'erase';
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(dist / (r * 0.35)));
    const b = brush(r);
    const { ag, cell, cols, rows } = this;
    let changed = 0;
    ag.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    for (let i = 1; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const y = y0 + ((y1 - y0) * i) / n;
      ag.globalAlpha = power;
      ag.drawImage(b, x - r, y - r, r * 2, r * 2);
      ag.globalAlpha = 1;
      const cx0 = Math.max(0, Math.floor((x - r) / cell));
      const cx1 = Math.min(cols - 1, Math.floor((x + r) / cell));
      const cy0 = Math.max(0, Math.floor((y - r) / cell));
      const cy1 = Math.min(rows - 1, Math.floor((y + r) / cell));
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const k = cy * cols + cx;
          if (!this.on[k]) continue;
          const mx = (cx + 0.5) * cell;
          const my = (cy + 0.5) * cell;
          const d = Math.hypot(mx - x, my - y) / r;
          if (d >= 1) continue;
          const p = power * (d < 0.78 ? 1 : (1 - d) / 0.22);
          const old = this.v[k];
          const now = erase ? old * (1 - p) : old + (1 - old) * p;
          changed += Math.abs(now - old);
          this.v[k] = now;
          // 幾乎乾淨的格子直接清空，不留看不清的殘影
          if (erase && old >= CLEAN && now < CLEAN) {
            ag.drawImage(brush(cell), mx - cell, my - cell, cell * 2, cell * 2);
          }
        }
      }
    }
    const pad = r + cell;
    this.box = union(this.box, [Math.min(x0, x1) - pad, Math.min(y0, y1) - pad, Math.max(x0, x1) + pad, Math.max(y0, y1) + pad]);
    if (!erase) this.empty = false;
    return changed;
  }

  #left(k, mode) {
    return this.on[k] && (mode === 'erase' ? this.v[k] >= CLEAN : this.v[k] <= COVERED);
  }

  progress(mode = 'erase') {
    if (!this.total) return 1;
    let left = 0;
    for (let k = 0; k < this.v.length; k++) if (this.#left(k, mode)) left++;
    return 1 - left / this.total;
  }

  // 收尾：把剩下的慢慢淡掉（或補滿）
  settle(amount, mode) {
    const { ag, w, h } = this;
    ag.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over';
    ag.globalAlpha = amount;
    ag.fillStyle = '#fff';
    ag.fillRect(0, 0, w, h);
    ag.globalAlpha = 1;
    this.box = this.bounds;
  }

  // 把變動的範圍重新合成，回傳那個範圍（沒變就是 null）
  flush() {
    if (!this.box) return null;
    const { og, w, h } = this;
    const x0 = Math.max(0, Math.floor(this.box[0]));
    const y0 = Math.max(0, Math.floor(this.box[1]));
    const x1 = Math.min(w, Math.ceil(this.box[2]));
    const y1 = Math.min(h, Math.ceil(this.box[3]));
    this.box = null;
    if (x1 <= x0 || y1 <= y0) return null;
    og.save();
    og.beginPath();
    og.rect(x0, y0, x1 - x0, y1 - y0);
    og.clip();
    og.clearRect(x0, y0, x1 - x0, y1 - y0);
    og.drawImage(this.tex, 0, 0);
    og.globalCompositeOperation = 'destination-in';
    og.drawImage(this.alpha, 0, 0);
    og.restore();
    return [x0, y0, x1, y1];
  }

  draw(g) {
    this.flush();
    if (!this.empty) g.drawImage(this.out, 0, 0, this.w, this.h);
  }

  drawHint(g, mode, pulse) {
    g.save();
    g.globalAlpha = 0.25 + 0.55 * pulse;
    g.fillStyle = '#F2789F';
    g.beginPath();
    for (let k = 0; k < this.v.length; k++) {
      if (!this.#left(k, mode)) continue;
      const x = ((k % this.cols) + 0.5) * this.cell;
      const y = (Math.floor(k / this.cols) + 0.5) * this.cell;
      g.moveTo(x + this.cell, y);
      g.arc(x, y, this.cell, 0, Math.PI * 2);
    }
    g.fill();
    g.restore();
  }
}
