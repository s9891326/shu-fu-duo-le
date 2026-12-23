import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { drops, foam, mud, patches } from '../js/core/textures.js';
import { ramp, rampInt, W, H } from '../js/core/util.js';

// 第 3 關起有打翻的污漬要局部刷，第 6 關起刮完水還要擦乾。
const ART = [1, 2, 3, 4, 5, 6, 2, 1, 5, 6];
const FROM_SPOT = 2;
const FROM_DRY = 5;

export const needs = (lv) => ({
  assets: ['rug/bg.svg', `rug/rug-${ART[lv]}.svg`],
  tools: ['hose', 'brush', 'squeegee', ...(lv >= FROM_SPOT ? ['toothbrush'] : []), ...(lv >= FROM_DRY ? ['towel'] : [])],
});

export default function rug(ctx) {
  const lv = ctx.level;
  const r = ctx.rand;
  const cloth = ctx.img(`rug/rug-${ART[lv]}.svg`);
  const size = (v) => v * ramp(lv, 1.12, 0.74);
  const force = (v) => v * ramp(lv, 1.15, 0.6);
  const dirt = new Layer({
    mask: cloth,
    paint: (g) => mud(g, r, { film: 0.95, colors: ['#4F3B28', '#382818', '#6B5238'], blobs: rampInt(lv, 50, 130) }),
  });
  const grey = new Layer({
    mask: cloth,
    paint: (g) => mud(g, r, { film: ramp(lv, 0.35, 0.66), colors: ['#6E6250', '#544A3B', '#857862'], blobs: 30 }),
  });
  const suds = new Layer({ mask: cloth, full: false, paint: (g) => foam(g, r, { base: '#EFE9DD', tint: '#D6CBB8' }) });
  const layers = [grey, dirt, suds];
  const lather = (x, y, n) => { if (n > 0.3) ctx.fx.spray(x, y, 1, { color: ['#fff', '#EFE9DD'], speed: 150, g: 0, r: 9 }); };

  const steps = [
    {
      label: '沖泥巴', tool: 'hose', layer: dirt, mode: 'erase', r: size(48), power: force(0.2), loop: 'hose',
      say: '先把厚厚的泥巴沖掉。',
      fx(x, y) { ctx.fx.spray(x, y, 3, { color: ['#BFE6F5', '#6B5238', '#4F3B28'], speed: 300, g: 0, r: 6, life: 0.4 }); },
    },
    {
      label: '刷泡泡', tool: 'brush', layer: suds, mode: 'add', r: size(54), power: force(0.13), loop: 'scrub',
      also: [{ layer: grey, mode: 'erase', power: force(0.13) }],
      say: '用力刷，刷到整條都是泡泡。', fx: lather,
    },
    {
      label: '刮髒水', tool: 'squeegee', layer: suds, mode: 'erase', r: size(46), power: ramp(lv, 0.75, 0.45), loop: 'wipe',
      say: '一道一道刮過去，把髒水刮走。',
      fx(x, y, n) { if (n > 1) ctx.fx.spray(x, y, 2, { color: ['#CFC4AE', '#A89B82'], speed: 200, g: 0, r: 6, life: 0.4 }); },
    },
  ];
  if (lv >= FROM_SPOT) {
    const spots = new Layer({
      mask: cloth, cell: 8,
      paint: (g) => patches(g, r, {
        n: rampInt(lv, 6, 26), lo: 16, hi: ramp(lv, 32, 42), colors: ['#6A1F2C', '#2E1B12', '#7A5A12', '#2C4A2A'], alpha: 0.85, shine: 0.15, box: [160, 110, 800, 610],
      }),
    });
    layers.unshift(spots);
    steps.splice(1, 0, {
      label: '刷污漬', tool: 'toothbrush', layer: spots, mode: 'erase', r: ramp(lv, 32, 22), power: ramp(lv, 0.16, 0.1), loop: 'scrub',
      say: '有人打翻飲料，用小刷子把深色污漬一塊一塊刷掉。', fx: lather,
    });
  }
  if (lv >= FROM_DRY) {
    const wet = new Layer({ mask: cloth, full: false, paint: (g) => drops(g, r) });
    layers.splice(layers.indexOf(suds), 0, wet);
    steps.at(-1).also = [{ layer: wet, mode: 'add', power: 0.5 }];
    steps.push({
      label: '擦乾', tool: 'towel', layer: wet, mode: 'erase', r: size(54), power: 0.3, loop: 'wipe',
      say: '用毛巾把水吸乾，顏色會跑出來。',
      fx(x, y, n) { if (n > 1 && Math.random() < 0.3) ctx.fx.sparkle(x, y, 1, 40); },
    });
  }
  return createCleaner(ctx, {
    layers, steps,
    drawBase(g) {
      g.drawImage(ctx.img('rug/bg.svg'), 0, 0, W, H);
      g.drawImage(cloth, 0, 0, W, H);
    },
  });
}
