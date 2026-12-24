import { rank, solo, suit } from '../js/core/cards.js';

// 牌的編號：0～51，第幾副同樣的牌加 200，蓋著的再加 100
const down = (c) => Math.floor(c / 100) % 2 === 1;
const SETS = [4, 5, 6, 6, 4, 5, 6, 7, 8, 8];
const ROWS = [3, 3, 4, 3, 3, 3, 4, 4, 4, 4];
export const needs = () => ({});

export default function spider(ctx) {
  const lv = ctx.level;
  const [sets, suits, C] = [SETS[lv], lv < 4 ? 1 : 2, SETS[lv] > 6 ? 10 : 8];
  const w = C === 10 ? 82 : 96;
  const gap = (944 - C * w) / (C - 1);
  const [STOCK, HOME] = [C, C + 1];
  const step = (n) => Math.min(30, 420 / Math.max(1, n - 1));
  const link = (a, b) => rank(a) === rank(b) + 1;
  const tail = (q) => { let n = 1; while (n < q.length && !down(q[q.length - n - 1]) && link(q[q.length - n - 1], q[q.length - n]) && suit(q[q.length - n - 1]) === suit(q[q.length - n])) n++; return n; };
  const clean = (piles) => { // 翻開最上面的牌、把 K 到 A 收走
    for (let k = 0; k < C; k++) {
      let q = piles[k];
      if (q.length >= 13 && rank(q.at(-1)) === 0 && tail(q) >= 13) { piles[HOME] = [...piles[HOME], ...q.slice(-13)]; q = piles[k] = q.slice(0, -13); }
      if (q.length && down(q.at(-1))) piles[k] = [...q.slice(0, -1), q.at(-1) - 100];
    }
    return { piles };
  };
  const R = {
    w,
    stock: STOCK,
    plate: [416, 14],
    home: (k) => k === HOME,
    face: (c) => c % 200,
    key: (c) => c - (down(c) ? 100 : 0),
    deal(r) {
      const all = r.shuffle(Array.from({ length: sets }, (_, k) => Array.from({ length: 13 }, (__, i) => (k % suits) * 13 + i + Math.floor(k / suits) * 200)).flat());
      const stock = all.splice(0, ROWS[lv] * C).map((c) => c + 100);
      const piles = Array.from({ length: C + 2 }, () => []);
      all.forEach((c, i) => piles[i % C].push(c + (i >= all.length - C ? 0 : 100)));
      piles[STOCK] = stock;
      return clean(piles);
    },
    moves(s, all) {
      const out = [];
      let empty = false;
      const seen = new Set();
      for (let k = 0; k < C; k++) {
        const q = s.piles[k];
        if (!q.length) continue;
        const run = tail(q);
        for (let n = run; n >= 1; n--) {
          const c = q[q.length - n];
          empty = false;
          for (let to = 0; to < C; to++) {
            if (to === k) continue;
            const t = s.piles[to];
            if (!t.length) { if (empty || (!all && n === q.length) || (!all && n < run)) continue; empty = true; out.push({ from: k, n, to, v: -40 }); continue; }
            if (!link(t.at(-1), c)) continue;
            const same = suit(t.at(-1)) === suit(c);
            if (!all && n < run && (!same || tail(t) <= run - n)) continue; // 拆開反而更亂就不搜
            const v = (same ? 60 : 0) + tail(t);
            if (!all && seen.has(`${k},${n},${same}`) && !same) continue;
            seen.add(`${k},${n},${same}`);
            out.push({ from: k, n, to, v });
          }
        }
      }
      if (s.piles[STOCK].length) out.push({ from: STOCK, n: 1, to: 0, v: -90 });
      return out.sort((a, b) => b.v - a.v);
    },
    play(s, m) {
      const piles = [...s.piles];
      if (m.from === STOCK) { const cut = piles[STOCK].slice(-C); piles[STOCK] = piles[STOCK].slice(0, -C); cut.forEach((c, k) => { piles[k] = [...piles[k], c - 100]; }); return clean(piles); }
      const q = piles[m.from];
      piles[m.to] = [...piles[m.to], ...q.slice(-m.n)];
      piles[m.from] = q.slice(0, -m.n);
      return clean(piles);
    },
    id: (s) => s.piles.slice(0, C).map((q) => q.join()).sort().join('|') + s.piles[STOCK].length,
    score(s) {
      let v = s.piles[HOME].length * 12;
      for (let k = 0; k < C; k++) {
        const q = s.piles[k];
        if (!q.length) { v += 14; continue; }
        for (let i = 0; i < q.length; i++) {
          if (down(q[i])) { v -= 9; continue; }
          if (!i || down(q[i - 1])) continue;
          if (link(q[i - 1], q[i])) v += suit(q[i - 1]) === suit(q[i]) ? 5 : 1; else v -= 5 + (rank(q[i]) > rank(q[i - 1]) ? 2 : 0);
        }
      }
      return v - s.piles[STOCK].length * 0.4;
    },
    done: (s) => s.piles[HOME].length === sets * 13,
    progress: (s) => s.piles[HOME].length / (sets * 13),
    spot(s, k, i) {
      if (k === STOCK) return [8 + Math.floor(i / C) * 14, 12];
      if (k === HOME) return [944 - w - (sets - 1 - Math.floor(i / 13)) * 30 + 8, 12];
      const q = s.piles[k];
      return [8 + k * (w + gap), 172 + i * step(q.length)];
    },
  };
  return solo(ctx, R, { words: `把同花色從 K 排到 A 就會收走，一共 ${sets} 組。不同花色也能先疊著。沒得走就點左上角發牌。`, win: `${sets} 組都收好了，蜘蛛也佩服。`, limit: 2500 });
}
