export const W = 960;
export const H = 720;
export const TAU = Math.PI * 2;

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (t) => 1 - (1 - t) ** 3;

// 兩個範圍 [x0, y0, x1, y1] 合成一個；沒有的用 null
export const union = (a, b) => {
  if (!a || !b) return a || b;
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
};

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.int = (lo, hi) => Math.floor(next.range(lo, hi + 1));
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.shuffle = (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return next;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`讀不到圖檔 ${src}`));
    img.src = src;
  });
}

// SVG 直接畫進 canvas 每一格都會重新向量繪製，很慢；先轉成點陣。
export function rasterize(img, scale) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = makeCanvas(w * scale, h * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  c.w = w;
  c.h = h;
  return c;
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

// 難度曲線：level 0～9 從 a 平滑變到 b。第一關就從兩成的地方起跳，免得前幾關太簡單
export const ramp = (level, a, b) => lerp(a, b, clamp(0.2 + (level * 0.8) / 9));
export const rampInt = (level, a, b) => Math.round(ramp(level, a, b));
