import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { drops, foam, patches, stains } from '../js/core/textures.js';
import { INK } from '../js/core/kit.js';
import { makeCanvas, ramp, rampInt, W, H } from '../js/core/util.js';

// 風景、窗戶幾格。第 3 關起要先刮貼紙殘膠，第 6 關起最後要擦水痕。
const LEVELS = [[1, 1, 1], [2, 2, 1], [3, 2, 1], [4, 2, 2], [2, 3, 1], [1, 3, 2], [3, 2, 2], [4, 3, 2], [2, 4, 2], [1, 4, 3]];
const FROM_GLUE = 2;
const FROM_WET = 5;
export const needs = (lv) => ({ assets: [`window/view-${LEVELS[lv][0]}.svg`], tools: ['foam', 'squeegee', ...(lv >= FROM_GLUE ? ['scaler'] : []), ...(lv >= FROM_WET ? ['towel'] : [])] });

export default function windowGame(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const [art, cols, rows] = LEVELS[lv];
  const [cw, ch] = [(860 + 26) / cols, (620 + 26) / rows];
  const panes = Array.from({ length: cols * rows }, (_, i) => [50 + (i % cols) * cw, 40 + Math.floor(i / cols) * ch, cw - 26, ch - 26]);
  const mask = makeCanvas(W, H);
  { const g = mask.getContext('2d'); g.fillStyle = '#fff'; for (const q of panes) { g.beginPath(); g.roundRect(...q, 10); g.fill(); } }
  const dirt = new Layer({ mask, paint: (g) => { stains(g, r, { base: '#A9A08A', dark: '#6E6552', film: ramp(lv, 0.7, 0.92) }); patches(g, r, { n: rampInt(lv, 14, 60), lo: 10, hi: 26, colors: ['#8B8370', '#5F5848', '#C9C2AE'], edge: null, alpha: 0.7 }); } });
  const suds = new Layer({ mask, full: false, paint: (g) => foam(g, r, { tint: '#CFEFF7' }) });
  const layers = [dirt, suds];
  const steps = [
    { label: '噴泡沫', tool: 'foam', layer: suds, mode: 'add', r: ramp(lv, 62, 42), power: 0.2, loop: 'foam', say: '整面窗戶噴滿泡沫。', fx(x, y, n) { if (n > 0.3) ctx.fx.spray(x, y, 1, { color: ['#fff', '#CFEFF7'], speed: 130, g: 160, r: 10 }); } },
    { label: '刮乾淨', tool: 'squeegee', layer: suds, mode: 'erase', r: ramp(lv, 50, 30), power: 0.85, loop: 'wipe', also: [{ layer: dirt, mode: 'erase', power: 0.95 }], say: '用刮刀一條一條刮下來，風景就出來了。', fx(x, y, n) { if (n > 1) ctx.fx.spray(x, y, 2, { color: ['#fff', '#CFEFF7'], speed: 200, g: 800, r: 6 }); } },
  ];
  if (lv >= FROM_GLUE) {
    const glue = new Layer({ mask, cell: 8, paint: (g) => patches(g, r, { n: rampInt(lv, 6, 34), lo: 16, hi: 30, colors: ['#F2E6C0', '#F2A6BE', '#A9D8EC'], box: [70, 60, 890, 640] }) });
    layers.push(glue);
    steps.unshift({ label: '刮殘膠', tool: 'scaler', layer: glue, mode: 'erase', r: ramp(lv, 28, 19), power: ramp(lv, 0.32, 0.2), loop: 'scrape', say: '先把撕不乾淨的貼紙刮下來。', fx(x, y, n) { if (n > 0.6) { ctx.audio.chip(); ctx.fx.spray(x, y, 2, { kind: 'chip', color: ['#F2E6C0', '#F2A6BE'], speed: 170, g: 600, r: 6 }); } } });
  }
  if (lv >= FROM_WET) {
    const wet = new Layer({ mask, full: false, paint: (g) => drops(g, r) });
    layers.splice(1, 0, wet);
    steps.find((s) => s.tool === 'squeegee').also.push({ layer: wet, mode: 'add', power: 0.4 });
    steps.push({ label: '擦水痕', tool: 'towel', layer: wet, mode: 'erase', r: ramp(lv, 56, 40), power: 0.4, loop: 'wipe', say: '最後把水珠擦乾，擦到像沒有玻璃一樣。', fx(x, y, n) { if (n > 1 && Math.random() < 0.35) ctx.fx.sparkle(x, y, 1, 40); } });
  }
  return createCleaner(ctx, {
    layers, steps,
    drawBase(g) {
      g.fillStyle = '#F4EBDD'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#C98B4E'; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.roundRect(22, 12, 916, 676, 16); g.fill(); g.stroke();
      g.save(); g.beginPath(); for (const q of panes) g.roundRect(...q, 10); g.clip(); g.drawImage(ctx.img(`window/view-${art}.svg`), 0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.13)'; for (const [x, y, w, h] of panes) { g.beginPath(); g.moveTo(x + w * 0.12, y); g.lineTo(x + w * 0.34, y); g.lineTo(x + w * 0.1, y + h); g.lineTo(x - w * 0.12, y + h); g.fill(); }
      g.restore();
      g.lineWidth = 5; for (const q of panes) { g.beginPath(); g.roundRect(...q, 10); g.stroke(); }
      g.fillStyle = '#A9714B'; g.beginPath(); g.roundRect(6, 676, 948, 36, 8); g.fill(); g.stroke();
    },
  });
}
