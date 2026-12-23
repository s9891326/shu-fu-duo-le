import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { drops, foam, mud, patches } from '../js/core/textures.js';
import { ramp, rampInt, W, H } from '../js/core/util.js';

// 第 3 關起有沖不掉的硬泥塊要刷，第 6 關起洗完還要打蠟、拋光。
const ART = [1, 2, 3, 4, 5, 6, 4, 1, 3, 2];
const FROM_CRUST = 2;
const FROM_WAX = 5;
const FOAMS = ['#FFD9E6', '#FFF0B8', '#D5E9FF', '#DDF5D0', '#FFD9E6'];

export const needs = (lv) => ({
  assets: ['car/bg.svg', `car/car-${ART[lv]}.svg`],
  tools: ['hose', 'foam', 'towel', ...(lv >= FROM_CRUST ? ['brush'] : []), ...(lv >= FROM_WAX ? ['wax'] : [])],
});

export default function car(ctx) {
  const lv = ctx.level;
  const r = ctx.rand;
  const body = ctx.img(`car/car-${ART[lv]}.svg`);
  const tint = FOAMS[lv % FOAMS.length];
  const size = (v) => v * ramp(lv, 1.08, 0.74);
  const force = (v) => v * ramp(lv, 1.1, 0.6);
  const dirt = new Layer({ mask: body, paint: (g) => mud(g, r, { film: ramp(lv, 0.55, 0.92), blobs: rampInt(lv, 34, 120) }) });
  const suds = new Layer({ mask: body, full: false, paint: (g) => foam(g, r, { tint }) });
  const wet = new Layer({ mask: body, full: false, paint: (g) => drops(g, r) });
  const layers = [dirt, wet, suds];

  const water = (color) => (x, y) => {
    ctx.fx.spray(x, y, 3, { color, speed: 330, g: 800, r: 6, life: 0.45, up: 60 });
  };
  const gleam = (x, y, n) => { if (n > 1 && Math.random() < 0.35) ctx.fx.sparkle(x, y, 1, 40); };
  const steps = [
    {
      label: '沖泥巴', tool: 'hose', layer: dirt, mode: 'erase', r: size(46), power: force(0.16), loop: 'hose',
      say: '按住水槍，把泥巴沖下來。', fx: water(['#D8F3FF', '#9ADCF5', '#8B6A45']),
    },
    {
      label: '噴泡沫', tool: 'foam', layer: suds, mode: 'add', r: size(58), power: 0.2, loop: 'foam',
      say: '整台車噴滿泡沫，不要客氣。',
      fx(x, y, n) { if (n > 0.3) ctx.fx.spray(x, y, 1, { color: ['#fff', tint], speed: 130, g: 160, r: 11 }); },
    },
    {
      label: '沖泡沫', tool: 'hose', layer: suds, mode: 'erase', r: size(54), power: 0.22, loop: 'hose',
      also: [{ layer: wet, mode: 'add', power: 0.3 }],
      say: '把泡沫沖掉。', fx: water(['#D8F3FF', '#fff']),
    },
    {
      label: '擦乾', tool: 'towel', layer: wet, mode: 'erase', r: size(60), power: 0.4, loop: 'wipe',
      say: '用毛巾把水珠擦乾，擦過的地方會發亮。', fx: gleam,
    },
  ];
  if (lv >= FROM_CRUST) {
    const crust = new Layer({
      mask: body,
      paint: (g) => patches(g, r, {
        n: rampInt(lv, 8, 40), lo: 16, hi: ramp(lv, 30, 42), colors: ['#5F4024', '#4A3018', '#6E5030'], shine: 0.12, box: [100, 230, 860, 590],
      }),
    });
    layers.unshift(crust);
    steps.splice(1, 0, {
      label: '刷硬泥', tool: 'brush', layer: crust, mode: 'erase', r: size(44), power: force(0.13), loop: 'scrub',
      say: '有些泥巴乾掉黏住了，用刷子用力刷。',
      fx(x, y, n) { if (n > 0.4) ctx.fx.spray(x, y, 2, { kind: 'chip', color: ['#5F4024', '#936A3E'], speed: 200, g: 900, r: 6, life: 0.5 }); },
    });
  }
  if (lv >= FROM_WAX) {
    const wax = new Layer({ mask: body, full: false, paint(g) { g.fillStyle = 'rgba(255,248,225,.72)'; g.fillRect(0, 0, W, H); } });
    layers.push(wax);
    steps.push(
      {
        label: '打蠟', tool: 'wax', layer: wax, mode: 'add', r: size(50), power: 0.2, loop: 'wipe',
        say: '薄薄塗一層蠟，整台車都要塗到。',
      },
      {
        label: '拋光', tool: 'towel', layer: wax, mode: 'erase', r: size(54), power: 0.18, loop: 'wipe',
        say: '把蠟擦開，擦到像鏡子一樣。', fx: gleam,
      },
    );
  }

  return createCleaner(ctx, {
    layers, steps,
    drawBase(g) {
      g.drawImage(ctx.img('car/bg.svg'), 0, 0, W, H);
      g.fillStyle = 'rgba(18,52,59,.28)';
      g.beginPath();
      g.ellipse(W / 2, 602, 400, 22, 0, 0, Math.PI * 2);
      g.fill();
      g.drawImage(body, 0, 0, W, H);
    },
  });
}
