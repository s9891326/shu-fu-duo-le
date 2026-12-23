// 程式畫的髒污、泡沫、水珠。g 都是 960×720 的 2D context。
import { TAU, W, H } from './util.js';

function fill(g, color, alpha) {
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 1;
}

function speckle(g, r, n, colors, lo, hi, alpha) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * r.range(0.4, 1);
    g.fillStyle = r.pick(colors);
    g.beginPath();
    g.ellipse(r() * W, r() * H, r.range(lo, hi), r.range(lo, hi), r() * TAU, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function blob(g, x, y, size, r) {
  const n = 9;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    const d = size * r.range(0.65, 1.15);
    return [x + Math.cos(a) * d, y + Math.sin(a) * d];
  });
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % n];
    if (!i) g.moveTo((ax + bx) / 2, (ay + by) / 2);
    const [cx, cy] = pts[(i + 2) % n];
    g.quadraticCurveTo(bx, by, (bx + cx) / 2, (by + cy) / 2);
  }
  g.closePath();
}

export function mud(g, r, { film = 0.72, colors = ['#7A5530', '#5F4024', '#936A3E'], blobs = 60 } = {}) {
  fill(g, colors[0], film);
  speckle(g, r, 900, colors, 2, 13, 0.4);
  for (let i = 0; i < blobs; i++) {
    const x = r() * W;
    const y = r() * H;
    const s = r.range(16, 52);
    g.globalAlpha = 0.9;
    g.fillStyle = colors[1];
    blob(g, x, y, s, r);
    g.fill();
    g.fillStyle = colors[2];
    g.globalAlpha = 0.28;
    blob(g, x - s * 0.1, y - s * 0.12, s * 0.7, r);
    g.fill();
    for (let k = 0; k < 5; k++) {
      const a = r() * TAU;
      g.globalAlpha = 0.85;
      g.fillStyle = colors[1];
      g.beginPath();
      g.arc(x + Math.cos(a) * s * 1.5, y + Math.sin(a) * s * 1.5, r.range(2, 7), 0, TAU);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

export function moss(g, r) {
  fill(g, '#4C5240', 0.95);
  speckle(g, r, 1500, ['#3B4231', '#5D6547', '#6D7550', '#434938'], 3, 20, 0.5);
  speckle(g, r, 500, ['#6E8B3A', '#84A347', '#577032'], 3, 12, 0.6);
  for (let i = 0; i < 26; i++) {
    g.globalAlpha = 0.45;
    g.fillStyle = r.pick(['#6E8B3A', '#2F3528', '#577032']);
    blob(g, r() * W, r() * H, r.range(24, 80), r);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function stains(g, r, { base, dark, film = 0.62 }) {
  fill(g, base, film);
  speckle(g, r, 500, [base, dark], 3, 18, 0.28);
  for (let i = 0; i < 46; i++) {
    g.globalAlpha = 0.4;
    g.fillStyle = dark;
    blob(g, r() * W, r() * H, r.range(12, 40), r);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function foam(g, r, { tint = '#DCEFF7', base = '#FFFFFF', alpha = 0.95 } = {}) {
  fill(g, base, alpha);
  for (let i = 0; i < 1500; i++) {
    const x = r() * W;
    const y = r() * H;
    const s = r.range(4, 19);
    g.globalAlpha = 0.8;
    g.fillStyle = r() < 0.5 ? base : tint;
    g.beginPath();
    g.arc(x, y, s, 0, TAU);
    g.fill();
    g.globalAlpha = 0.35;
    g.strokeStyle = '#8FBFD2';
    g.lineWidth = 1.4;
    g.stroke();
    g.globalAlpha = 0.9;
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(x - s * 0.35, y - s * 0.35, s * 0.22, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function drops(g, r) {
  fill(g, '#BFE6F5', 0.24);
  for (let i = 0; i < 1100; i++) {
    const x = r() * W;
    const y = r() * H;
    const s = r.range(2.5, 9);
    g.globalAlpha = 0.6;
    g.fillStyle = '#E9F8FF';
    g.beginPath();
    g.ellipse(x, y, s * 0.85, s, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 0.45;
    g.strokeStyle = '#3F8FB0';
    g.lineWidth = 1.2;
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(x - s * 0.25, y - s * 0.35, s * 0.25, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function grass(g, r, { base = '#3F8A32', blades = ['#2F7328', '#4C9C39', '#62B247', '#3A8430'] } = {}) {
  fill(g, base, 1);
  g.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const y = (i / 9000) * (H + 20);
    const x = r() * W;
    const h = r.range(10, 26);
    g.strokeStyle = r.pick(blades);
    g.lineWidth = r.range(2, 4);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + r.range(-3, 3), y - h * 0.6, x + r.range(-10, 10), y - h);
    g.stroke();
  }
  for (let i = 0; i < 90; i++) {
    const x = r() * W;
    const y = r() * H;
    g.fillStyle = r.pick(['#FFFFFF', '#FFE27A']);
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      g.arc(x + Math.cos((k / 5) * TAU) * 4, y + Math.sin((k / 5) * TAU) * 4, 3, 0, TAU);
      g.fill();
    }
    g.fillStyle = '#F2B632';
    g.beginPath();
    g.arc(x, y, 2.4, 0, TAU);
    g.fill();
  }
}

// 一塊一塊的頑固污漬（硬泥、油漬、口香糖、菜渣、雜草底），points 可指定位置
export function patches(g, r, { n, lo, hi, colors, alpha = 0.95, edge = 'rgba(18,52,59,.45)', shine = 0.3, points = null, box = [0, 0, W, H] }) {
  for (let i = 0; i < n; i++) {
    const [x, y] = points ? r.pick(points) : [r.range(box[0], box[2]), r.range(box[1], box[3])];
    const s = r.range(lo, hi);
    g.globalAlpha = alpha;
    g.fillStyle = r.pick(colors);
    blob(g, x, y, s, r);
    g.fill();
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = Math.max(1.5, s * 0.1);
      g.stroke();
    }
    g.globalAlpha = shine;
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(x - s * 0.3, y - s * 0.35, s * 0.28, s * 0.14, -0.6, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function weeds(g, r, spots) {
  g.lineCap = 'round';
  for (const [cx, cy, size] of spots) {
    for (let i = 0; i < 110; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r()) * size;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      const h = r.range(18, 40);
      g.strokeStyle = r.pick(['#1E5A22', '#2B6B25', '#5B7A1E', '#174A1E']);
      g.lineWidth = r.range(4, 7);
      g.beginPath();
      g.moveTo(x, y + 6);
      g.quadraticCurveTo(x + r.range(-6, 6), y - h * 0.5, x + r.range(-18, 18), y - h);
      g.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const a = r() * TAU;
      g.fillStyle = r.pick(['#B58BE0', '#F2B632']);
      g.beginPath();
      g.arc(cx + Math.cos(a) * size * 0.6, cy + Math.sin(a) * size * 0.6 - 14, 6, 0, TAU);
      g.fill();
    }
  }
}
