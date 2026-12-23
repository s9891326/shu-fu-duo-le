import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { moss, patches } from '../js/core/textures.js';
import { ramp, rampInt, W, H } from '../js/core/util.js';

// 第 3 關起青苔底下有油漬要刷，第 6 關起還有口香糖要刮。水柱愈來愈細。
const ART = [1, 2, 3, 4, 5, 6, 2, 4, 5, 6];
const FROM_OIL = 2;
const FROM_GUM = 5;
const BOX = [100, 80, 860, 640];

export const needs = (lv) => ({
  assets: ['patio/bg.svg', `patio/ground-${ART[lv]}.svg`],
  tools: ['pressure', ...(lv >= FROM_OIL ? ['brush'] : []), ...(lv >= FROM_GUM ? ['scaler'] : [])],
});

export default function patio(ctx) {
  const lv = ctx.level;
  const r = ctx.rand;
  const ground = ctx.img(`patio/ground-${ART[lv]}.svg`);
  const grime = new Layer({ mask: ground, paint: (g) => moss(g, r) });
  const layers = [grime];
  const steps = [{
    label: '沖青苔', tool: 'pressure', layer: grime, mode: 'erase', r: ramp(lv, 44, 24), power: ramp(lv, 0.7, 0.32), loop: 'pressure',
    say: '按住往前推，一道一道沖過去。',
    fx(x, y, n) {
      ctx.fx.spray(x, y, 2, { color: ['#E6F7FF', '#fff'], speed: 300, g: 0, r: 5, life: 0.3 });
      if (n > 1) ctx.fx.spray(x, y, 1, { color: ['#3B4231', '#577032'], speed: 240, g: 0, r: 6, life: 0.4 });
    },
  }];
  if (lv >= FROM_OIL) {
    const oil = new Layer({
      mask: ground,
      paint: (g) => patches(g, r, { n: rampInt(lv, 5, 26), lo: 24, hi: ramp(lv, 44, 60), colors: ['#3A3226', '#2C2A2A', '#4E3E22'], alpha: 0.8, edge: null, box: BOX }),
    });
    layers.unshift(oil);
    steps.push({
      label: '刷油漬', tool: 'brush', layer: oil, mode: 'erase', r: ramp(lv, 48, 34), power: ramp(lv, 0.14, 0.08), loop: 'scrub',
      say: '黑黑的油漬沖不掉，要用刷的。',
      fx(x, y, n) { if (n > 0.3) ctx.fx.spray(x, y, 1, { color: ['#fff', '#8A8270'], speed: 140, g: 0, r: 8 }); },
    });
  }
  if (lv >= FROM_GUM) {
    const gum = new Layer({
      mask: ground, cell: 8,
      paint: (g) => patches(g, r, { n: rampInt(lv, 12, 44), lo: 11, hi: 17, colors: ['#F2A6BE', '#E7E3D4', '#A9D8C8'], box: BOX }),
    });
    layers.unshift(gum);
    steps.push({
      label: '刮口香糖', tool: 'scaler', layer: gum, mode: 'erase', r: ramp(lv, 24, 18), power: ramp(lv, 0.3, 0.18), loop: 'scrape',
      say: '最後把黏在地上的口香糖一塊一塊刮起來。',
      fx(x, y, n) {
        if (n < 0.6) return;
        ctx.audio.chip();
        ctx.fx.spray(x, y, 2, { kind: 'chip', color: ['#F2A6BE', '#E7E3D4'], speed: 180, g: 0, r: 6 });
      },
    });
  }
  return createCleaner(ctx, {
    layers, steps,
    drawBase(g) {
      g.drawImage(ctx.img('patio/bg.svg'), 0, 0, W, H);
      g.drawImage(ground, 0, 0, W, H);
    },
  });
}
