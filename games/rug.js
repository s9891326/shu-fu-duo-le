import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { foam, mud } from '../js/core/textures.js';
import { W, H } from '../js/core/util.js';

export const needs = (lv) => ({
  assets: ['rug/bg.svg', `rug/rug-${lv + 1}.svg`],
  tools: ['hose', 'brush', 'squeegee'],
});

export default function rug(ctx) {
  const r = ctx.rand;
  const cloth = ctx.img(`rug/rug-${ctx.level + 1}.svg`);
  const dirt = new Layer({
    mask: cloth,
    paint: (g) => mud(g, r, { film: 0.95, colors: ['#4F3B28', '#382818', '#6B5238'], blobs: 90 }),
  });
  const grey = new Layer({
    mask: cloth,
    paint: (g) => mud(g, r, { film: 0.5, colors: ['#6E6250', '#544A3B', '#857862'], blobs: 30 }),
  });
  const suds = new Layer({ mask: cloth, full: false, paint: (g) => foam(g, r, { base: '#EFE9DD', tint: '#D6CBB8' }) });

  return createCleaner(ctx, {
    layers: [grey, dirt, suds],
    drawBase(g) {
      g.drawImage(ctx.img('rug/bg.svg'), 0, 0, W, H);
      g.drawImage(cloth, 0, 0, W, H);
    },
    steps: [
      {
        label: '沖泥巴', tool: 'hose', layer: dirt, mode: 'erase', r: 48, power: 0.2, loop: 'hose',
        say: '先把厚厚的泥巴沖掉。',
        fx(x, y) { ctx.fx.spray(x, y, 3, { color: ['#BFE6F5', '#6B5238', '#4F3B28'], speed: 300, g: 0, r: 6, life: 0.4 }); },
      },
      {
        label: '刷泡泡', tool: 'brush', layer: suds, mode: 'add', r: 54, power: 0.12, loop: 'scrub',
        also: [{ layer: grey, mode: 'erase', power: 0.12 }],
        say: '用力刷，刷到整條都是泡泡。',
        fx(x, y, n) { if (n > 0.3) ctx.fx.spray(x, y, 1, { color: ['#fff', '#EFE9DD'], speed: 150, g: 0, r: 9 }); },
      },
      {
        label: '刮髒水', tool: 'squeegee', layer: suds, mode: 'erase', r: 46, power: 0.7, loop: 'wipe',
        say: '一道一道刮過去，把髒水刮走。',
        fx(x, y, n) { if (n > 1) ctx.fx.spray(x, y, 2, { color: ['#CFC4AE', '#A89B82'], speed: 200, g: 0, r: 6, life: 0.4 }); },
      },
    ],
  });
}
