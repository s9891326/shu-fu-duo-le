import { Button, backdrop, Grid, INK } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';

// n：幾乘幾；bw、bh：一宮多大；gap：挖幾格
const LEVELS = [
  { n: 6, bw: 3, bh: 2, gap: 22 }, { n: 9, bw: 3, bh: 3, gap: 32 }, { n: 9, bw: 3, bh: 3, gap: 36 }, { n: 9, bw: 3, bh: 3, gap: 40 },
  { n: 9, bw: 3, bh: 3, gap: 43 }, { n: 9, bw: 3, bh: 3, gap: 46 }, { n: 9, bw: 3, bh: 3, gap: 48 }, { n: 9, bw: 3, bh: 3, gap: 50 }, { n: 9, bw: 3, bh: 3, gap: 52 }, { n: 9, bw: 3, bh: 3, gap: 54 },
];
export const needs = () => ({});

export function make(r, { n, bw, bh, gap }) {
  const mix = (size, count) => r.shuffle([...Array(count).keys()]).flatMap((b) => r.shuffle([...Array(size).keys()]).map((k) => b * size + k));
  const [rows, cols, nums] = [mix(bh, n / bh), mix(bw, n / bw), r.shuffle([...Array(n).keys()])];
  const answer = rows.flatMap((y) => cols.map((x) => nums[(bw * (y % bh) + Math.floor(y / bh) + x) % n] + 1));
  const peers = answer.map((_, i) => answer.map((__, j) => j).filter((j) => j !== i && (j % n === i % n || Math.floor(j / n) === Math.floor(i / n)
    || (Math.floor((j % n) / bw) === Math.floor((i % n) / bw) && Math.floor(j / n / bh) === Math.floor(i / n / bh)))));
  const free = (b, i) => { const used = new Set(peers[i].map((j) => b[j])); return nums.map((k) => k + 1).filter((k) => !used.has(k)); };
  // 數解到兩個就停，確定只有一個答案
  const count = (b) => {
    let best = null;
    for (let i = 0; i < b.length; i++) if (!b[i]) { const f = free(b, i); if (!best || f.length < best.f.length) best = { i, f }; if (f.length < 2) break; }
    if (!best) return 1;
    let sum = 0;
    for (const v of best.f) { b[best.i] = v; sum += count(b); b[best.i] = 0; if (sum > 1) break; }
    return sum;
  };
  const board = [...answer];
  let left = gap;
  for (const i of r.shuffle([...answer.keys()])) {
    if (!left) break;
    board[i] = 0;
    if (count([...board]) > 1) board[i] = answer[i]; else left--;
  }
  return { answer, board, peers };
}

export default function sudoku(ctx) {
  const lv = LEVELS[ctx.level];
  const { n, bw, bh } = lv;
  const { answer, board, peers } = make(ctx.rand, lv);
  const given = board.map(Boolean);
  const total = given.filter((v) => !v).length;
  const grid = new Grid(n, n, [30, 30, 660, 660], 130);
  const wide = n > 6 ? 3 : 2;
  const size = wide === 3 ? 72 : 96;
  const keys = Array.from({ length: n + 1 }, (_, i) => new Button(716 + (i % wide) * (size + 4), 150 + Math.floor(i / wide) * (size + 10), size, size, i < n ? String(i + 1) : '擦', i < n ? i + 1 : 0));
  let sel = given.indexOf(false);
  let over = false;
  ctx.say(`每一行、每一列、每一個粗框裡，1 到 ${n} 各出現一次。先點格子，再點數字。`);
  const bad = (i) => board[i] && peers[i].some((j) => board[j] === board[i]);
  function put(v) {
    if (over || sel < 0 || given[sel]) return;
    board[sel] = v;
    if (v) ctx.audio.pluck(); else ctx.audio.thud();
    if (bad(sel)) { ctx.audio.hurt(); ctx.say('跟同一行、同一列或同一框裡的重複了。'); }
    check();
  }
  function check() {
    const right = board.filter((v, i) => !given[i] && v === answer[i]).length;
    ctx.setProgress(right / total);
    if (right === total) { over = true; ctx.finish('每一格都對上了。'); }
  }
  return {
    css: 'pointer',
    keys: [...Array.from({ length: 9 }, (_, i) => `Digit${i + 1}`), 'Backspace', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
    key(c) {
      if (c.startsWith('Digit')) { if (Number(c[5]) <= n) put(Number(c[5])); } else if (c === 'Backspace') put(0);
      else sel = (sel + { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[c] + n * n) % (n * n);
    },
    down(p) {
      const q = grid.at(p);
      if (q) { sel = grid.i(...q); ctx.audio.click(); }
      const k = keys.find((b) => b.hit(p));
      if (k) put(k.value);
    },
    hint() {
      const i = board.findIndex((v, j) => v !== answer[j]);
      if (over || i < 0) return;
      sel = sel >= 0 && board[sel] !== answer[sel] ? sel : i;
      board[sel] = answer[sel];
      ctx.audio.pluck();
      ctx.say(`這一格是 ${answer[sel]}。`);
      check();
    },
    bot() {
      if (sel >= 0 && board[sel] !== answer[sel]) return { tap: keys[answer[sel] - 1].mid };
      const i = board.findIndex((v, j) => v !== answer[j]);
      return i < 0 ? null : { tap: grid.mid(i % n, Math.floor(i / n)) };
    },
    draw(g) {
      backdrop(g, '#5B8DB8');
      grid.frame(g, '#fff', 8);
      const s = grid.s;
      board.forEach((v, i) => {
        const [x, y] = [grid.x + (i % n) * s, grid.y + Math.floor(i / n) * s];
        const same = sel >= 0 && v && v === board[sel];
        g.fillStyle = i === sel ? '#FFCF33' : same ? '#FFE79A' : peers[i].includes(sel) ? '#E3F1F8' : '#fff';
        g.fillRect(x, y, s, s);
        g.strokeStyle = '#B9CCD3';
        g.lineWidth = 2;
        g.strokeRect(x, y, s, s);
        if (v) text(g, String(v), x + s / 2, y + s / 2 + 3, { size: s * 0.6, line: null, fill: bad(i) ? '#E8533F' : given[i] ? INK : '#2E6FB7' });
      });
      g.strokeStyle = INK;
      g.lineWidth = 6;
      for (let y = 0; y < n; y += bh) for (let x = 0; x < n; x += bw) g.strokeRect(grid.x + x * s, grid.y + y * s, bw * s, bh * s);
      for (const k of keys) k.draw(g, { size: 38, off: k.value > 0 && board.filter((v) => v === k.value).length >= n });
    },
  };
}
