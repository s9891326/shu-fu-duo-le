import { Layer } from '../js/core/layer.js';
import { createCleaner } from '../js/core/cleaner.js';
import { patches } from '../js/core/textures.js';
import { INK, tile } from '../js/core/kit.js';
import { makeCanvas, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

// 格子的欄、列。第 4 關起銀漆底下還有金漆，第 7 關起要把屑屑掃掉。
const LEVELS = [[3, 2], [3, 3], [4, 3], [3, 3], [4, 3], [5, 3], [4, 4], [5, 4], [5, 4], [6, 4]];
const FROM_GOLD = 3;
const FROM_DUST = 6;
const CARD = ['#E8533F', '#2E8FD0', '#6CBF4B', '#B497D6', '#FF9F4A', '#F2789F', '#2F8F83', '#E8533F', '#2E8FD0', '#B497D6'];
const PICS = Array.from({ length: 14 }, (_, i) => `triple/t-${i + 1}.svg`);
export const needs = (lv) => ({ assets: PICS, tools: ['scaler', ...(lv >= FROM_DUST ? ['duster'] : [])] });

export default function scratch(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const [cols, rows] = LEVELS[lv];
  const [cw, ch] = [800 / cols, 580 / rows];
  const cells = Array.from({ length: cols * rows }, (_, i) => [80 + (i % cols) * cw + 8, 70 + Math.floor(i / cols) * ch + 8, cw - 16, ch - 16]);
  // 剛好有一種出現三個，其他最多兩個
  const kinds = r.shuffle([...Array(14).keys()]);
  const prize = kinds[0];
  const bag = [prize, prize, prize];
  for (let k = 1; bag.length < cells.length; k++) { bag.push(kinds[1 + ((k - 1) % 13)]); if (bag.length < cells.length && cells.length > 12) bag.push(kinds[1 + ((k - 1) % 13)]); }
  const face = r.shuffle(bag);
  const mask = makeCanvas(W, H);
  { const g = mask.getContext('2d'); g.fillStyle = '#fff'; for (const [x, y, w, h] of cells) { g.beginPath(); g.roundRect(x, y, w, h, 18); g.fill(); } }
  const foil = (base, dark, light) => (g) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    g.lineWidth = 3;
    for (let k = -H; k < W; k += 26) { g.strokeStyle = (k / 26) % 2 ? dark : light; g.beginPath(); g.moveTo(k, 0); g.lineTo(k + H, H); g.stroke(); }
    for (let k = 0; k < 500; k++) { g.fillStyle = r() < 0.5 ? dark : light; g.fillRect(r.range(0, W), r.range(0, H), 3, 3); }
  };
  const silver = new Layer({ mask, paint: foil('#B9C3C8', '#A3AFB5', '#D3DADD') });
  const layers = [silver];
  const flake = (colors) => (x, y, n) => { if (n > 0.4) { ctx.fx.spray(x, y, 2, { kind: 'chip', color: colors, speed: 170, g: 700, r: 5, life: 0.6 }); if (Math.random() < 0.2) ctx.audio.chip(); } };
  const steps = [{ label: '刮銀漆', tool: 'scaler', layer: silver, mode: 'erase', r: ramp(lv, 38, 21), power: ramp(lv, 0.62, 0.3), loop: 'scrape', say: '按住用力刮，看看底下有什麼。', fx: flake(['#B9C3C8', '#8F9CA3']) }];
  if (lv >= FROM_GOLD) {
    const gold = new Layer({ mask, paint: foil('#E9B93A', '#D29F22', '#FFDC78') });
    layers.unshift(gold);
    steps.push({ label: '刮金漆', tool: 'scaler', layer: gold, mode: 'erase', r: ramp(lv, 36, 20), power: ramp(lv, 0.5, 0.26), loop: 'scrape', say: '底下還有一層金的，再刮一次。', fx: flake(['#E9B93A', '#FFDC78']) });
  }
  if (lv >= FROM_DUST) {
    const dust = new Layer({ cell: 9, paint: (g) => patches(g, r, { n: rampInt(lv, 60, 190), lo: 6, hi: 13, colors: ['#A3AFB5', '#D29F22', '#8F9CA3'], edge: null, box: [60, 40, 900, 680] }) });
    layers.push(dust);
    steps.push({ label: '掃屑屑', tool: 'duster', layer: dust, mode: 'erase', r: ramp(lv, 62, 44), power: 0.35, loop: 'wipe', say: '把滿桌的屑屑掃乾淨。', fx: flake(['#A3AFB5', '#D29F22']) });
  }
  return createCleaner(ctx, {
    layers, steps,
    drawBase(g) {
      g.fillStyle = '#F3D9A8'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(169,113,75,.25)'; g.lineWidth = 4; for (let y = 40; y < H; y += 74) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(300, y + 14, 600, y - 14, W, y + 6); g.stroke(); }
      tile(g, 40, 26, 880, 668, CARD[lv], { r: 26, line: 6, shine: false });
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 4; g.setLineDash([14, 10]); g.beginPath(); g.roundRect(54, 40, 852, 640, 18); g.stroke(); g.setLineDash([]);
      cells.forEach(([x, y, w, h], i) => {
        const win = face[i] === prize;
        tile(g, x, y, w, h, win ? '#FFE27A' : '#FFF8E6', { r: 18, line: 4, shine: false });
        const [cx, cy, z] = [x + w / 2, y + h / 2, Math.min(w, h) * 0.72];
        if (win) { g.fillStyle = '#FFCF33'; g.beginPath(); for (let k = 0; k < 32; k++) { const a = (k / 32) * TAU; const q = z * (k % 2 ? 0.55 : 0.68); g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); }
        g.drawImage(ctx.img(PICS[face[i]]), cx - z / 2, cy - z / 2, z, z);
      });
    },
  });
}
