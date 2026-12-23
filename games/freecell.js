import { deck, rank, red, solo, suit } from '../js/core/cards.js';

// [用到幾點, 幾個空格]
const LEVELS = [[8, 4], [9, 4], [10, 4], [11, 4], [12, 4], [13, 4], [10, 3], [11, 3], [12, 3], [13, 3]];
export const needs = () => ({});
// 0～3 空格、4～7 收牌區、8～15 牌列
export default function freecell(ctx) {
  const [ranks, cells] = LEVELS[ctx.level];
  const w = 98;
  const gap = 114;
  const x0 = 480 - (8 * gap - 16) / 2;
  const total = ranks * 4;
  const joins = (a, b) => rank(a) === rank(b) + 1 && red(a) !== red(b);
  const home = (p) => p.slice(4, 8).reduce((n, q) => n + q.length, 0);
  const R = {
    w, plate: [415, 674],
    deal(r) { const piles = Array.from({ length: 16 }, () => []); r.shuffle(deck(ranks)).forEach((c, i) => piles[8 + (i % 8)].push(c)); return { piles }; },
    moves({ piles }) {
      const out = [];
      const free = [0, 1, 2, 3].filter((k) => k < cells && !piles[k].length);
      const bare = [8, 9, 10, 11, 12, 13, 14, 15].filter((k) => !piles[k].length);
      for (let k = 0; k < 16; k++) {
        if ((k > 3 && k < 8) || !piles[k].length) continue;
        const q = piles[k];
        const c = q.at(-1);
        if (piles[4 + suit(c)].length === rank(c)) out.push({ from: k, n: 1, to: 4 + suit(c) });
        for (let n = 1; n <= q.length; n++) {
          if (n > 1 && (k < 8 || !joins(q[q.length - n], q[q.length - n + 1]))) break;
          const head = q[q.length - n];
          for (let j = 8; j < 16; j++) {
            if (j === k) continue;
            if (piles[j].length ? joins(piles[j].at(-1), head) && n <= (free.length + 1) * 2 ** bare.length : j === bare[0] && n < q.length + (k < 8 ? 1 : 0) && n <= (free.length + 1) * 2 ** (bare.length - 1)) out.push({ from: k, n, to: j });
          }
        }
        if (k > 7 && free.length) out.push({ from: k, n: 1, to: free[0] });
      }
      return out;
    },
    play({ piles }, m) { const p = [...piles]; p[m.to] = [...p[m.to], ...p[m.from].slice(-m.n)]; p[m.from] = p[m.from].slice(0, -m.n); return { piles: p }; },
    id: ({ piles }) => `${piles.slice(0, 4).flat().sort().join()}|${piles.slice(8).map((q) => q.join()).sort().join('|')}`,
    score({ piles }) {
      let v = home(piles) * 10 - piles.slice(0, 4).filter((q) => q.length).length * 3;
      for (let k = 8; k < 16; k++) {
        const q = piles[k];
        if (!q.length) v += 6;
        for (let i = 1; i < q.length; i++) if (joins(q[i - 1], q[i])) v += 1.2; else if (rank(q[i - 1]) < rank(q[i])) v -= 2.5;
        q.forEach((c, i) => { if (piles[4 + suit(c)].length === rank(c)) v -= (q.length - 1 - i) * 1.5; });
      }
      return v;
    },
    done: ({ piles }) => home(piles) === total,
    progress: ({ piles }) => home(piles) / total,
    home: (k) => k > 3 && k < 8,
    mark: (k) => (k > 3 && k < 8 ? k - 4 : undefined),
    spot({ piles }, k, i) {
      if (k < 8) return [k < 4 && k >= cells ? -200 : x0 + k * gap + (k < 4 ? -4 : 4), 14];
      return [x0 + (k - 8) * gap, 176 + i * Math.min(36, (540 - 137) / Math.max(1, piles[k].length - 1))];
    },
  };
  return solo(ctx, R, { words: `左上角是 ${cells} 個暫放格。牌列紅黑交錯、由大到小，把四種花色從 A 收到右上角。`, win: '四種花色都收好了。', limit: 9000 });
}
