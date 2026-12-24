import { backdrop, disc, Grid, INK, tile } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { clamp, TAU } from '../js/core/util.js';

const INKS = { r: '#E8533F', o: '#FF9F4A', y: '#FFCF33', g: '#6CBF4B', b: '#5CC3E8', v: '#6A5FB0', p: '#F7A8C4', n: '#A9714B', w: '#FFFFFF', k: '#2B3B44' };
// 只寫左半邊，右半邊照鏡子
const ART = [
  '.rrr. rwwrr rwrrr rrrrr rrrrr .rrrr ..rrr ...rr ....r',
  '...rrr ..rwwr .rrwwr rrrrrr rwwrrr rwwrrr rrrrrr .yyyyy ..yyky ..yyky ..yyyy ...yyy',
  '.ggg.. gwwwg. gwkwgg gwwwgg gggggg gggggg gkgggg gpkkkk gppggg .ggggg ..gggg gg..gg',
  'ggggggg gwwwwww .grrrrr .grkrrr ..grrrr ..grrkr ...grrr ...grrr ....grk ....grr .....gr ......g',
  '....vv ....vv wwwwvv pppppp .nnnnn .nwnnn .nwnnn .nnnnn .nnnnn ..nnnn ..nkkn ..knnk ..kknn ..nkkk',
  'oo..... opo.... oppo.oo ooooooo oonoono ooooooo okkoooo okkoooo ooooooo ppowwww ooowwwk .ooowkw .ooowww ..ooooo',
  'vvvvvvv vyvvwww vvvwwww vvwwwww vvwwkkw vvwwkkw vvwwwww vvwppww vvwwwkk yvwwwkk vvwwwww vvwwwww vvwwvww vvwvvvw',
  '...kkkk ..kkkkk .kkwwkk .kwwwwk .kwkwww .kwwwoo .kpwwwo .kkwwww kkkwwww kkwwwww k.wwwww ..kwwww ..kkwww ..ooo..',
  'pppppppp pppwwppp pppppooo ppppoyyy oooooyyy ooooyyyy ooooyyyy bbbbbbbb bbbbwwyy bbbbbbbb bwwbbbyy bbbbbbbb bbbwwbby vvvvvvvv yynyyyyy yyyyyyyy',
  '..nnnnnn .nnnnnnn nnnooooo nnoooooo nnoyyooo nnykkyoo nnykkyoo nnoooooo nnowwwwk nnpwwwwk nnowkwww nnnowkkk .nnnwwww ..nnnnnn ..rrryyr .rrrrrrr',
].map((q) => q.split(' ').map((l) => l + [...l].reverse().join('')));
export const PATTERNS = ART;
export const needs = () => ({});

export default function beads(ctx) {
  const lv = ctx.level;
  const art = ART[lv];
  const [cw, ch] = [art[0].length, art.length];
  const grid = new Grid(cw, ch, [30, 30, 640, 660], 62);
  const cells = art.flatMap((l) => [...l]);
  const colors = [...new Set(cells.filter((c) => c !== '.'))];
  const need = cells.filter((c) => c !== '.').length;
  const put = cells.map(() => false);
  const t = cells.map(() => 0);
  const heat = cells.map(() => 0); // 燙過了沒
  const blind = lv > 3; // 後面的關卡板子上沒有顏色，要看右上角的圖
  let color = null;
  let done = 0;
  let iron = null; // 開始燙了
  let tip = null;
  let clock = 0;
  let combo = 0;
  let over = false;
  const spot = (i) => [735 + (i % 3) * 82, 352 + Math.floor(i / 3) * 88];
  ctx.say(blind ? '選一個顏色，看著右上角的圖，把豆子排上去。' : '選一個顏色，在一樣顏色的格子上滑過去，豆子就會排上去。');
  const left = (c) => cells.filter((q, i) => q === c && !put[i]).length;
  function drop(i, loud) {
    if (cells[i] === '.' || put[i]) return;
    if (cells[i] !== color) { if (loud) { ctx.audio.thud(); if (color) ctx.say('這格不是這個顏色。'); else ctx.say('先選一個顏色。'); } return; }
    put[i] = true; t[i] = 1; done++; combo++;
    ctx.audio.tone({ f: 500 + (combo % 16) * 30, t: 0.05, type: 'triangle', gain: 0.25 }); ctx.audio.chip();
    ctx.setProgress((done / need) * 0.85);
    if (!left(color)) { ctx.audio.coin(4); color = null; }
    if (done === need) { iron = { x: 730, y: 500 }; ctx.audio.step(); ctx.say('豆子排完了，按住熨斗慢慢燙過每一顆。'); }
  }
  const cell = (p) => { const q = grid.at(p); return q ? grid.i(...q) : null; };
  const last = [0, 0];
  return {
    css: 'pointer',
    down(p) {
      if (over || iron) return;
      const k = colors.findIndex((_, i) => Math.hypot(p.x - spot(i)[0], p.y - spot(i)[1]) < 42);
      if (k >= 0) { if (left(colors[k])) { color = colors[k]; tip = null; combo = 0; ctx.audio.click(); } return; }
      const i = cell(p); [last[0], last[1]] = [p.x, p.y];
      if (i !== null) drop(i, true);
    },
    move(p) { if (!p.down || over) return; if (iron) return; const n = Math.ceil(Math.hypot(p.x - last[0], p.y - last[1]) / 12); for (let k = 1; k <= n; k++) { const i = cell({ x: last[0] + ((p.x - last[0]) * k) / n, y: last[1] + ((p.y - last[1]) * k) / n }); if (i !== null) drop(i, false); } [last[0], last[1]] = [p.x, p.y]; },
    hint() { if (over || iron) return; const c = color || colors.find(left); tip = c; ctx.say(color ? '亮起來的格子都是這個顏色。' : '先選亮起來的顏色。'); },
    bot() {
      if (over) return null;
      if (iron) { const i = cells.findIndex((c, k) => c !== '.' && heat[k] < 1); if (i < 0) return null; const y = Math.floor(i / cw); const x = i % cw; return { drag: [grid.mid(x, y), grid.mid(x, y), grid.mid(Math.min(cw - 1, x + 6), y)], n: 20 }; }
      if (!color) return { tap: spot(colors.findIndex(left)) };
      const i = cells.findIndex((c, k) => c === color && !put[k]);
      return i < 0 ? null : { tap: grid.mid(i % cw, Math.floor(i / cw)) };
    },
    update(dt, p) {
      clock += dt;
      t.forEach((q, i) => { if (q) t[i] = Math.max(0, q - dt * 6); });
      if (!iron || over) return;
      if (p.down) { iron.x += (p.x - iron.x) * clamp(dt * 14); iron.y += (p.y - iron.y) * clamp(dt * 14); }
      let hot = 0;
      let all = 0;
      cells.forEach((c, i) => {
        if (c === '.') return;
        const [x, y] = grid.mid(i % cw, Math.floor(i / cw));
        if (p.down && Math.abs(x - iron.x) < 62 && Math.abs(y - iron.y) < 56 && heat[i] < 1) { heat[i] = Math.min(1, heat[i] + dt * 3.4); hot++; }
        all += heat[i];
      });
      if (hot) { ctx.audio.loop('foam', 0.7); if (Math.random() < 0.3) ctx.fx.add({ x: iron.x + (Math.random() - 0.5) * 80, y: iron.y - 30, vy: -90, r: 12, life: 0.7, color: 'rgba(255,255,255,.7)' }); }
      ctx.setProgress(0.85 + (all / need) * 0.15);
      if (all / need > 0.965) { over = true; heat.fill(1); ctx.finish('燙平了，做成鑰匙圈剛剛好。'); }
    },
    draw(g) {
      backdrop(g, '#CFE8E4', 'rgba(47,143,131,.1)');
      const s = grid.s;
      grid.frame(g, '#FBFDFD', 12);
      cells.forEach((c, i) => {
        const [x, y] = grid.mid(i % cw, Math.floor(i / cw));
        if (!put[i]) {
          if (c !== '.' && (!blind || (tip === c))) { g.globalAlpha = tip === c ? 0.6 + Math.sin(clock * 7) * 0.3 : 0.34; disc(g, x, y, s * 0.44, INKS[c], { line: 0, shine: false }); g.globalAlpha = 1; if (c === 'w') { g.strokeStyle = 'rgba(18,52,59,.25)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, s * 0.42, 0, TAU); g.stroke(); } }
          disc(g, x, y, s * 0.11, c !== '.' && blind ? '#8FA3A8' : '#D3DEE0', { line: 0, shine: false });
          return;
        }
        const y1 = y - t[i] * 26;
        const m = heat[i];
        g.fillStyle = INKS[c]; g.strokeStyle = 'rgba(18,52,59,.55)'; g.lineWidth = 2;
        g.beginPath(); g.roundRect(x - s * (0.45 + m * 0.05), y1 - s * (0.45 + m * 0.05), s * (0.9 + m * 0.1), s * (0.9 + m * 0.1), s * (0.45 - m * 0.3)); g.fill(); if (m < 0.9) g.stroke();
        if (m < 0.75) disc(g, x, y1, s * 0.16 * (1 - m), '#fff', { line: 2, shine: false });
        g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x - s * 0.2, y1 - s * 0.24, s * 0.08, 0, TAU); g.fill();
      });
      // 範本
      const z = Math.min(230 / cw, 230 / ch);
      tile(g, 690, 26, 244, 258, '#fff', { r: 12, shine: false });
      cells.forEach((c, i) => { if (c !== '.') { g.fillStyle = INKS[c]; g.fillRect(812 - (cw * z) / 2 + (i % cw) * z, 155 - (ch * z) / 2 + Math.floor(i / cw) * z, z + 0.4, z + 0.4); if (c === 'w') { g.strokeStyle = 'rgba(18,52,59,.18)'; g.lineWidth = 1; g.strokeRect(812 - (cw * z) / 2 + (i % cw) * z, 155 - (ch * z) / 2 + Math.floor(i / cw) * z, z, z); } } });
      if (iron) {
        const [x, y] = [iron.x, iron.y - (over ? 0 : 6)];
        if (!over) { g.globalAlpha = 0.86; g.fillStyle = '#DDE7EA'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 72, y + 50); g.lineTo(x + 72, y + 50); g.quadraticCurveTo(x + 66, y - 44, x, y - 78); g.quadraticCurveTo(x - 66, y - 44, x - 72, y + 50); g.fill(); g.stroke(); tile(g, x - 22, y - 34, 44, 92, '#E8533F', { r: 20, line: 5 }); g.globalAlpha = 1; }
        plate(g, 700, 310, 226, 46, '按住燙一燙', { size: 24, fill: '#FFCF33' });
        return;
      }
      colors.forEach((c, i) => {
        const [x, y] = spot(i);
        const n = left(c);
        if (color === c || tip === c) disc(g, x, y, 43, tip === c && color !== c ? '#FFCF33' : INK, { line: 0, shine: false });
        g.globalAlpha = n ? 1 : 0.25; disc(g, x, y, 35, INKS[c]); if (n) text(g, `${n}`, x, y + 2, { size: 25 }); g.globalAlpha = 1;
      });
    },
  };
}
