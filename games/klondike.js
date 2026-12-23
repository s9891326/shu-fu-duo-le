import { deck, hidden, rank, red, solo, suit } from '../js/core/cards.js';

// [用到幾點, 一次翻幾張]
const LEVELS = [[9, 1], [10, 1], [11, 1], [12, 1], [13, 1], [9, 3], [10, 3], [11, 3], [12, 3], [13, 3]];
export const needs = () => ({});
// 0 牌堆、1 翻開的、2～5 收牌區、6～12 牌列
export default function klondike(ctx) {
  const [ranks, draw] = LEVELS[ctx.level];
  const cols = ranks < 8 ? 5 : ranks < 10 ? 6 : 7;
  const W1 = 104;
  const gap = 128;
  const x0 = 480 - (7 * gap - 24) / 2;
  const total = ranks * 4;
  const R = {
    w: W1, stock: 0, plate: [415, 674],
    deal(r) {
      const d = r.shuffle(deck(ranks));
      const piles = Array.from({ length: 6 + cols }, () => []);
      for (let c = 0; c < cols; c++) for (let k = 0; k <= c; k++) piles[6 + c].push(d.pop() + (k < c ? 100 : 0));
      piles[0] = d.map((c) => c + 100);
      return { piles };
    },
    moves({ piles }) {
      const out = [];
      const tops = piles.slice(6);
      const fit = (c, k) => (tops[k].length ? !hidden(tops[k].at(-1)) && rank(tops[k].at(-1)) === rank(c) + 1 && red(tops[k].at(-1)) !== red(c) : rank(c) === ranks - 1);
      const home = (c) => piles[2 + suit(c)].length === rank(c);
      for (const k of [1, ...tops.map((_, i) => 6 + i)]) { const c = piles[k].at(-1); if (c !== undefined && home(c)) out.push({ from: k, n: 1, to: 2 + suit(c) }); }
      tops.forEach((q, k) => q.forEach((c, i) => { if (hidden(c)) return; tops.forEach((_, j) => { if (j !== k && fit(c, j) && !(rank(c) === ranks - 1 && !i)) out.push({ from: 6 + k, n: q.length - i, to: 6 + j }); }); }));
      const w = piles[1].at(-1);
      if (w !== undefined) tops.forEach((_, j) => { if (fit(w, j)) out.push({ from: 1, n: 1, to: 6 + j }); });
      if (piles[0].length || piles[1].length > 1) out.push({ from: 0, n: 0, to: 1 });
      return out;
    },
    play({ piles }, m) {
      const p = piles.map((q) => q);
      if (!m.from) {
        if (p[0].length) { const n = Math.min(draw, p[0].length); p[1] = [...p[1], ...p[0].slice(-n).reverse().map((c) => c - 100)]; p[0] = p[0].slice(0, -n); } else { p[0] = [...p[1]].reverse().map((c) => c + 100); p[1] = []; }
        return { piles: p };
      }
      const take = p[m.from].slice(-m.n);
      p[m.from] = p[m.from].slice(0, -m.n);
      if (m.from > 5 && p[m.from].length && hidden(p[m.from].at(-1))) p[m.from] = [...p[m.from].slice(0, -1), p[m.from].at(-1) - 100];
      p[m.to] = [...p[m.to], ...take];
      return { piles: p };
    },
    id: ({ piles }) => piles.map((q) => q.join()).join('|'),
    score: ({ piles }) => piles.slice(2, 6).reduce((n, q) => n + q.length * 5, 0) - piles.slice(6).reduce((n, q) => n + q.filter(hidden).length * 9, 0) - Math.max(...piles.slice(2, 6).map((q) => q.length)) + Math.min(...piles.slice(2, 6).map((q) => q.length)),
    done: ({ piles }) => piles.slice(2, 6).reduce((n, q) => n + q.length, 0) === total,
    progress: ({ piles }) => piles.slice(2, 6).reduce((n, q) => n + q.length, 0) / total,
    home: (k) => k > 1 && k < 6,
    mark: (k) => (k > 1 && k < 6 ? k - 2 : undefined),
    spot({ piles }, k, i) {
      if (!k) return [x0, 16];
      if (k === 1) return [x0 + gap + Math.max(0, i - Math.max(0, piles[1].length - (draw > 1 ? 3 : 1))) * 26, 16];
      if (k < 6) return [x0 + gap * (k + 1), 16];
      const q = piles[k];
      const shut = q.filter(hidden).length;
      const open = Math.min(38, (520 - shut * 14 - 146) / Math.max(1, q.length - shut - 1));
      return [x0 + (k - 6) * gap + ((7 - cols) * gap) / 2, 186 + Math.min(i, shut) * 14 + Math.max(0, i - shut) * open];
    },
  };
  return solo(ctx, R, { words: `紅黑交錯，由大到小往下接，把四種花色從 A 收到上面。點一下牌會自動移到能放的地方${draw > 1 ? '，這關一次翻三張' : ''}。`, win: '四種花色都收好了。', limit: 7000 });
}
