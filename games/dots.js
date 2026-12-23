import { backdrop, disc, INK } from '../js/core/kit.js';
import { duel } from '../js/core/duel.js';
import { plate, text } from '../js/core/hud.js';
import { ramp } from '../js/core/util.js';

const LEVELS = [[3, 3], [3, 3], [4, 3], [4, 4], [4, 4], [5, 4], [5, 4], [5, 5], [6, 5], [6, 5]];
export const needs = () => ({});

export default function dots(ctx) {
  const [cols, rows] = LEVELS[ctx.level];
  const S = Math.min(640 / cols, 590 / rows, 130);
  const X0 = 480 - (cols * S) / 2;
  const Y0 = 380 - (rows * S) / 2;
  // 每條線：[x, y, 橫的 0 還是直的 1]，每個框有四條線
  const lines = [];
  for (let y = 0; y <= rows; y++) for (let x = 0; x < cols; x++) lines.push([x, y, 0]);
  for (let y = 0; y < rows; y++) for (let x = 0; x <= cols; x++) lines.push([x, y, 1]);
  const id = (x, y, k) => lines.findIndex((l) => l[0] === x && l[1] === y && l[2] === k);
  const boxes = Array.from({ length: cols * rows }, (_, i) => { const [x, y] = [i % cols, Math.floor(i / cols)]; return [id(x, y, 0), id(x, y + 1, 0), id(x, y, 1), id(x + 1, y, 1)]; });
  const touch = lines.map((_, i) => boxes.map((b, k) => (b.includes(i) ? k : -1)).filter((k) => k >= 0));
  const mid = ([x, y, k]) => [X0 + (x + (k ? 0 : 0.5)) * S, Y0 + (y + (k ? 0.5 : 0)) * S];
  const sides = (e, k) => boxes[k].filter((i) => e[i]).length;
  const own = (s, who) => s.own.filter((v) => v === who).length;
  // 畫了這條之後，對方一口氣可以吃幾格
  const gift = (e0, i) => { const e = [...e0]; e[i] = 1; let n = 0; for (let go = true; go;) { go = false; for (let k = 0; k < boxes.length; k++) if (sides(e, k) === 3) { e[boxes[k].find((q) => !e[q])] = 1; n++; go = true; } } return n; };
  const R = {
    noundo: true,
    start: (_, first) => ({ turn: first, e: Array(lines.length).fill(0), own: Array(boxes.length).fill(0) }),
    moves: (s) => s.e.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0),
    play(s, i) {
      const e = [...s.e];
      e[i] = s.turn;
      const o = [...s.own];
      let got = 0;
      for (const k of touch[i]) if (sides(e, k) === 4) { o[k] = s.turn; got++; }
      return { turn: got ? s.turn : -s.turn, e, own: o, got };
    },
    winner: (s) => (s.own.every(Boolean) ? Math.sign(own(s, 1) - own(s, -1)) : undefined),
    choose(s, depth, r) {
      const free = r.shuffle(R.moves(s));
      const eat = free.filter((i) => touch[i].some((k) => sides(s.e, k) === 3));
      const safe = free.filter((i) => touch[i].every((k) => sides(s.e, k) < 2));
      if (eat.length) {
        // 高手會留最後兩格給對方，逼對方去開下一條
        const end = eat.find((i) => touch[i].some((k) => sides(s.e, k) === 3) && touch[i].some((k) => sides(s.e, k) === 2));
        const rest = free.length;
        if (depth > 2 && end !== undefined && !safe.length && rest > 4) {
          const chain = gift(s.e, end) + 1;
          if (chain === 2) { const far = touch[end].find((k) => sides(s.e, k) === 2); const cap = boxes[far].find((q) => !s.e[q] && q !== end); if (cap !== undefined && eat.length === 1) return cap; }
        }
        return eat[0];
      }
      if (safe.length) return safe[0];
      return depth > 1 ? free.map((i) => [gift(s.e, i), i]).sort((a, b) => a[0] - b[0])[0][1] : free[0];
    },
    after(s, _, who) { if (s.got) { ctx.audio.coin(who > 0 ? own(s, 1) : 0); if (who > 0) ctx.say('圍起一格，再畫一條。'); } },
    ending: (s) => `${own(s, 1)} 比 ${own(s, -1)}，你圍的比較多。`,
    progress: (s) => own(s, 1) / boxes.length,
    tap(p, s) { const q = lines.map((l, i) => [Math.hypot(...mid(l).map((v, k) => v - [p.x, p.y][k])), i]).filter(([, i]) => !s.e[i]).sort((a, b) => a[0] - b[0])[0]; return q && q[0] < S * 0.48 ? q[1] : null; },
    taps: (i) => [mid(lines[i])],
    advise: () => '畫亮起來的這條。',
    draw(g, s, ui) {
      backdrop(g, '#FFE9B8', 'rgba(232,83,63,.08)');
      s.own.forEach((v, k) => { if (!v) return; const [x, y] = [X0 + (k % cols) * S, Y0 + Math.floor(k / cols) * S]; g.fillStyle = v > 0 ? '#F9B4A8' : '#A9D8EC'; g.fillRect(x, y, S, S); text(g, v > 0 ? '你' : '電', x + S / 2, y + S / 2 + 3, { size: S * 0.4, fill: v > 0 ? '#D8402C' : '#2E6FB7', line: null }); });
      g.lineCap = 'round';
      lines.forEach(([x, y, k], i) => {
        const v = s.e[i];
        g.strokeStyle = i === ui.tip ? '#FFCF33' : v ? (v > 0 ? '#E8533F' : '#2E8FD0') : 'rgba(18,52,59,.13)';
        g.lineWidth = v || i === ui.tip ? 13 : 8;
        g.beginPath();
        g.moveTo(X0 + x * S, Y0 + y * S);
        const t = i === ui.last ? ui.t : 1;
        g.lineTo(X0 + (x + (k ? 0 : t)) * S, Y0 + (y + (k ? t : 0)) * S);
        g.stroke();
      });
      for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) disc(g, X0 + x * S, Y0 + y * S, 11, INK, { line: 0, shine: false });
      plate(g, 14, 320, 120, 56, `你 ${own(s, 1)}`, { fill: '#F9B4A8' });
      plate(g, 826, 320, 120, 56, `電腦 ${own(s, -1)}`, { size: 23, fill: '#A9D8EC' });
    },
  };
  return duel(ctx, R, { depth: ctx.level < 4 ? 1 : 2, slip: ramp(ctx.level, 0.35, 0.05), strong: 3, words: '輪流在兩點之間畫一條線。圍滿一格就是你的，還能再畫一條。', win: '你圍的格子比較多。', lose: '電腦圍的格子比較多。' });
}
