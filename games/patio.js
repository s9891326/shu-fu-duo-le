import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { moss } from '../js/core/textures.js';
import { W, H } from '../js/core/util.js';

export const needs = (lv) => ({
  assets: ['patio/bg.svg', `patio/ground-${lv + 1}.svg`],
  tools: ['pressure'],
});

export default function patio(ctx) {
  const ground = ctx.img(`patio/ground-${ctx.level + 1}.svg`);
  const grime = new Layer({ mask: ground, paint: (g) => moss(g, ctx.rand) });
  return createCleaner(ctx, {
    layers: [grime],
    drawBase(g) {
      g.drawImage(ctx.img('patio/bg.svg'), 0, 0, W, H);
      g.drawImage(ground, 0, 0, W, H);
    },
    steps: [{
      label: '沖青苔', tool: 'pressure', layer: grime, mode: 'erase', r: 34, power: 0.6, loop: 'pressure',
      say: '按住往前推，一道一道沖過去。',
      fx(x, y, n) {
        ctx.fx.spray(x, y, 2, { color: ['#E6F7FF', '#fff'], speed: 300, g: 0, r: 5, life: 0.3 });
        if (n > 1) ctx.fx.spray(x, y, 1, { color: ['#3B4231', '#577032'], speed: 240, g: 0, r: 6, life: 0.4 });
      },
    }],
  });
}
