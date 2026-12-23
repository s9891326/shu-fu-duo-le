import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { blob, foam, stains } from '../js/core/textures.js';
import { makeCanvas, W, H } from '../js/core/util.js';

const LOOKS = [
  { base: '#C99A4B', dark: '#7A4A1E', film: 0.55, tartar: 60 },
  { base: '#E0C04A', dark: '#8E5A1C', film: 0.6, tartar: 80 },
  { base: '#A98A3C', dark: '#4E3A1A', film: 0.72, tartar: 120 },
];

export const needs = () => ({
  assets: ['teeth/bg.svg', 'teeth/teeth.svg'],
  tools: ['scaler', 'toothbrush', 'waterjet'],
});

// 從牙齒圖的 alpha 找出上下牙齦線，牙結石就長在那附近
function gumLines(teeth) {
  const c = makeCanvas(W, H);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(teeth, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const spots = [];
  for (let x = 0; x < W; x += 6) {
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < H; y += 2) {
      if (d[(y * W + x) * 4 + 3] > 200) {
        if (top < 0) top = y;
        bottom = y;
      }
    }
    if (top >= 0 && bottom - top > 60) spots.push([x, top + 14], [x, bottom - 14]);
  }
  return spots;
}

export default function teeth(ctx) {
  const look = LOOKS[ctx.level];
  const r = ctx.rand;
  const mask = ctx.img('teeth/teeth.svg');
  const spots = gumLines(mask);

  const stain = new Layer({ mask, paint: (g) => stains(g, r, look) });
  const tartar = new Layer({
    mask,
    paint(g) {
      for (let i = 0; i < look.tartar; i++) {
        const [x, y] = r.pick(spots);
        const s = r.range(13, 25);
        g.fillStyle = r.pick(['#8A6A34', '#A5823F', '#6E5228']);
        blob(g, x, y, s, r);
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = 'rgba(60,40,16,.55)';
        g.stroke();
        g.fillStyle = 'rgba(255,236,170,.4)';
        blob(g, x - s * 0.2, y - s * 0.25, s * 0.4, r);
        g.fill();
      }
    },
  });
  const paste = new Layer({ mask, full: false, paint: (g) => foam(g, r, { tint: '#CFF3E8' }) });

  return createCleaner(ctx, {
    layers: [stain, tartar, paste],
    drawBase(g) {
      g.drawImage(ctx.img('teeth/bg.svg'), 0, 0, W, H);
      g.drawImage(mask, 0, 0, W, H);
    },
    steps: [
      {
        label: '刮牙結石', tool: 'scaler', layer: tartar, mode: 'erase', r: 24, power: 0.45, loop: 'scrape',
        say: '沿著牙齦，把咖啡色的牙結石刮下來。',
        fx(x, y, n) {
          if (n < 0.6) return;
          ctx.audio.chip();
          ctx.fx.spray(x, y, 2, { kind: 'chip', color: ['#8A6A34', '#C7A45C', '#6E5228'], speed: 180, g: 900, r: 6, life: 0.6, up: 80 });
        },
      },
      {
        label: '刷牙漬', tool: 'toothbrush', layer: stain, mode: 'erase', r: 44, power: 0.12, loop: 'scrub',
        also: [{ layer: paste, mode: 'add', power: 0.08 }],
        say: '來回刷，把黃黃的地方都刷出泡泡。',
        fx(x, y, n) { if (n > 0.4 && Math.random() < 0.5) ctx.fx.spray(x, y, 1, { color: '#fff', speed: 90, g: 200, r: 8 }); },
      },
      {
        label: '沖乾淨', tool: 'waterjet', layer: paste, mode: 'erase', r: 50, power: 0.3, loop: 'hose',
        say: '把泡泡沖掉，看看牙齒現在的樣子。',
        fx(x, y) { ctx.fx.spray(x, y, 2, { color: ['#D8F3FF', '#9ADCF5'], speed: 260, g: 700, r: 5, life: 0.4 }); },
      },
    ],
  });
}
