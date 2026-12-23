import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { drops, foam, mud } from '../js/core/textures.js';
import { W, H } from '../js/core/util.js';

const FOAMS = ['#FFD9E6', '#FFF0B8', '#D5E9FF'];

export const needs = (lv) => ({
  assets: ['car/bg.svg', `car/car-${lv + 1}.svg`],
  tools: ['hose', 'foam', 'towel'],
});

export default function car(ctx) {
  const r = ctx.rand;
  const body = ctx.img(`car/car-${ctx.level + 1}.svg`);
  const dirt = new Layer({ mask: body, paint: (g) => mud(g, r) });
  const suds = new Layer({ mask: body, full: false, paint: (g) => foam(g, r, { tint: FOAMS[ctx.level] }) });
  const wet = new Layer({ mask: body, full: false, paint: (g) => drops(g, r) });

  const water = (color) => (x, y) => {
    ctx.fx.spray(x, y, 3, { color, speed: 330, g: 800, r: 6, life: 0.45, up: 60 });
  };

  return createCleaner(ctx, {
    layers: [dirt, wet, suds],
    drawBase(g) {
      g.drawImage(ctx.img('car/bg.svg'), 0, 0, W, H);
      g.fillStyle = 'rgba(18,52,59,.28)';
      g.beginPath();
      g.ellipse(W / 2, 602, 400, 22, 0, 0, Math.PI * 2);
      g.fill();
      g.drawImage(body, 0, 0, W, H);
    },
    steps: [
      {
        label: '沖泥巴', tool: 'hose', layer: dirt, mode: 'erase', r: 46, power: 0.16, loop: 'hose',
        say: '按住水槍，把泥巴沖下來。', fx: water(['#D8F3FF', '#9ADCF5', '#8B6A45']),
      },
      {
        label: '噴泡沫', tool: 'foam', layer: suds, mode: 'add', r: 58, power: 0.2, loop: 'foam',
        say: '整台車噴滿泡沫，不要客氣。',
        fx(x, y, n) { if (n > 0.3) ctx.fx.spray(x, y, 1, { color: ['#fff', FOAMS[ctx.level]], speed: 130, g: 160, r: 11 }); },
      },
      {
        label: '沖泡沫', tool: 'hose', layer: suds, mode: 'erase', r: 54, power: 0.22, loop: 'hose',
        also: [{ layer: wet, mode: 'add', power: 0.3 }],
        say: '把泡沫沖掉。', fx: water(['#D8F3FF', '#fff']),
      },
      {
        label: '擦乾', tool: 'towel', layer: wet, mode: 'erase', r: 60, power: 0.4, loop: 'wipe',
        say: '用毛巾把水珠擦乾，擦過的地方會發亮。',
        fx(x, y, n) { if (n > 1 && Math.random() < 0.35) ctx.fx.sparkle(x, y, 1, 40); },
      },
    ],
  });
}
