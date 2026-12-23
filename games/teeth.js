import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { foam, patches, stains } from '../js/core/textures.js';
import { makeCanvas, ramp, rampInt, W, H } from '../js/core/util.js';

// 第 1 關起：刮、刷、沖。第 4 關起多了卡牙縫的菜渣，第 7 關起刷完還有深層結石。
const FROM_BITS = 3;
const FROM_DEEP = 6;
const STAINS = [
  ['#E9D37C', '#C2A24A'], ['#C99A4B', '#7A4A1E'], ['#E0C04A', '#8E5A1C'], ['#D8B95A', '#8A6A2A'], ['#C07A45', '#7A3E1E'],
  ['#D08A3A', '#8E3A1C'], ['#B89A48', '#5E4620'], ['#A98A3C', '#4E3A1A'], ['#94783A', '#3E2E16'], ['#7E6A34', '#2F2512'],
];
const GAPS = [
  ...[210, 290, 375, 480, 585, 670, 750].flatMap((x) => [[x, 250], [x, 300], [x, 330]]),
  ...[222, 310, 394, 480, 566, 650, 738].flatMap((x) => [[x, 415], [x, 460], [x, 505]]),
];

export const needs = (lv) => ({
  assets: ['teeth/bg.svg', 'teeth/teeth.svg'],
  tools: ['scaler', 'toothbrush', 'waterjet', ...(lv >= FROM_BITS ? ['tweezers'] : [])],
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
  const lv = ctx.level;
  const r = ctx.rand;
  const mask = ctx.img('teeth/teeth.svg');
  const spots = gumLines(mask);
  const [base, dark] = STAINS[lv];

  const stain = new Layer({ mask, paint: (g) => stains(g, r, { base, dark, film: ramp(lv, 0.4, 0.78) }) });
  const tartar = new Layer({
    mask,
    paint: (g) => patches(g, r, {
      n: rampInt(lv, 24, 150), lo: 12, hi: ramp(lv, 20, 30), points: spots, colors: ['#8A6A34', '#A5823F', '#6E5228'],
    }),
  });
  const paste = new Layer({ mask, full: false, paint: (g) => foam(g, r, { tint: '#CFF3E8' }) });
  const layers = [stain, tartar, paste];

  const chips = (colors) => (x, y, n) => {
    if (n < 0.6) return;
    ctx.audio.chip();
    ctx.fx.spray(x, y, 2, { kind: 'chip', color: colors, speed: 180, g: 900, r: 6, life: 0.6, up: 80 });
  };
  const steps = [
    {
      label: '刮牙結石', tool: 'scaler', layer: tartar, mode: 'erase', r: ramp(lv, 28, 17), power: ramp(lv, 0.5, 0.2), loop: 'scrape',
      say: '沿著牙齦，把咖啡色的牙結石刮下來。', fx: chips(['#8A6A34', '#C7A45C', '#6E5228']),
    },
    {
      label: '刷牙漬', tool: 'toothbrush', layer: stain, mode: 'erase', r: ramp(lv, 50, 34), power: ramp(lv, 0.16, 0.08), loop: 'scrub',
      also: [{ layer: paste, mode: 'add', power: 0.08 }],
      say: '來回刷，把黃黃的地方都刷出泡泡。',
      fx(x, y, n) { if (n > 0.4 && Math.random() < 0.5) ctx.fx.spray(x, y, 1, { color: '#fff', speed: 90, g: 200, r: 8 }); },
    },
    {
      label: '沖乾淨', tool: 'waterjet', layer: paste, mode: 'erase', r: ramp(lv, 54, 40), power: 0.3, loop: 'hose',
      say: '把泡泡沖掉，看看牙齒現在的樣子。',
      fx(x, y) { ctx.fx.spray(x, y, 2, { color: ['#D8F3FF', '#9ADCF5'], speed: 260, g: 700, r: 5, life: 0.4 }); },
    },
  ];
  if (lv >= FROM_BITS) {
    const bits = new Layer({
      cell: 8,
      paint: (g) => patches(g, r, {
        n: rampInt(lv, 10, 34), lo: 8, hi: 14, points: GAPS, colors: ['#3F8A32', '#62B247', '#E8533F', '#F2B632'],
      }),
    });
    layers.push(bits);
    steps.unshift({
      label: '挑菜渣', tool: 'tweezers', layer: bits, mode: 'erase', r: ramp(lv, 20, 15), power: 0.35, loop: 'wipe',
      say: '牙縫裡卡了東西，先夾出來。', fx: chips(['#3F8A32', '#62B247', '#E8533F']),
    });
  }
  if (lv >= FROM_DEEP) {
    const deep = new Layer({
      cell: 8, mask,
      paint: (g) => patches(g, r, {
        n: rampInt(lv, 20, 56), lo: 8, hi: 13, points: [...spots, ...GAPS.map(([x, y]) => [x + 10, y])], colors: ['#4E3A1A', '#6E5228'],
      }),
    });
    layers.unshift(deep);
    steps.push({
      label: '清深層', tool: 'scaler', layer: deep, mode: 'erase', r: ramp(lv, 20, 14), power: 0.22, loop: 'scrape',
      say: '沖乾淨才看得到，底下還有小小的深色結石。', fx: chips(['#4E3A1A', '#6E5228']),
    });
  }

  return createCleaner(ctx, {
    layers, steps,
    drawBase(g) {
      g.drawImage(ctx.img('teeth/bg.svg'), 0, 0, W, H);
      g.drawImage(mask, 0, 0, W, H);
    },
  });
}
