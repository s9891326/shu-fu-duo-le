import { Button, backdrop, Grid, INK } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';

const LEVELS = [7, 8, 8, 9, 10, 10, 11, 12, 13, 14];
const PAINT = ['#E8533F', '#2E6FB7', '#1F7A55', '#7E57C2', '#D9780B'];
export const needs = () => ({});

export const clue = (line) => { const out = []; let n = 0; for (const v of [...line, 0]) { if (v) n++; else if (n) { out.push(n); n = 0; } } return out; };
// 一行有哪些排法，和已知的對照後，留下一定的格子。1 塗、-1 空、0 不知道
function settle(line, want) {
  const n = line.length;
  const sum = Array(n).fill(0);
  let total = 0;
  const put = (at, k, cells) => {
    if (k === want.length) {
      for (let i = at; i < n; i++) if (line[i] === 1) return;
      total++;
      for (let i = 0; i < n; i++) sum[i] += cells[i] || 0;
      return;
    }
    const rest = want.slice(k + 1).reduce((s, v) => s + v + 1, 0);
    for (let s = at; s + want[k] + rest <= n; s++) {
      if (s > at && line[s - 1] === 1) return;
      let ok = line[s + want[k]] !== 1;
      for (let i = s; ok && i < s + want[k]; i++) if (line[i] === -1) ok = false;
      if (!ok) continue;
      const next = [...cells];
      for (let i = s; i < s + want[k]; i++) next[i] = 1;
      put(s + want[k] + 1, k + 1, next);
    }
  };
  put(0, 0, []);
  return line.map((v, i) => (sum[i] === total ? 1 : sum[i] === 0 ? -1 : v));
}
// 只靠邏輯能不能解完
export function logical(rows, cols) {
  const n = rows.length;
  const b = Array(n * n).fill(0);
  for (let go = true; go;) {
    go = false;
    for (let k = 0; k < n * 2; k++) {
      const spots = Array.from({ length: n }, (_, i) => (k < n ? k * n + i : i * n + k - n));
      settle(spots.map((i) => b[i]), k < n ? rows[k] : cols[k - n]).forEach((v, i) => { if (v !== b[spots[i]]) { b[spots[i]] = v; go = true; } });
    }
  }
  return b.every(Boolean);
}
// 左右對稱的隨機圖案，看起來像一隻小怪獸
export function doodle(r, n) {
  for (;;) {
    const b = Array(n * n).fill(0);
    for (let y = 0; y < n; y++) for (let x = 0; x < n / 2; x++) if (r() < 0.42 + 0.3 * (x / (n / 2)) * (1 - Math.abs(y / (n - 1) - 0.5))) b[y * n + x] = b[y * n + n - 1 - x] = 1;
    const rows = Array.from({ length: n }, (_, y) => clue(b.slice(y * n, y * n + n)));
    const cols = Array.from({ length: n }, (_, x) => clue(b.filter((__, i) => i % n === x)));
    if (rows.every((c) => c.length) && cols.every((c) => c.length) && logical(rows, cols)) return { b, rows, cols };
  }
}

export default function nonogram(ctx) {
  const n = LEVELS[ctx.level];
  const { b, rows, cols } = doodle(ctx.rand, n);
  const need = b.filter(Boolean).length;
  const side = n > 8 ? 170 : 150;
  const grid = new Grid(n, n, [side + 20, side - 10, 700 - side + 40, 720 - side - 10], 110);
  const me = Array(n * n).fill(0); // 1 塗、-1 打叉
  const modes = [new Button(790, 220, 140, 80, '塗滿', 1), new Button(790, 320, 140, 80, '打叉', -1)];
  const paint = ctx.rand.pick(PAINT);
  let mode = 1;
  let brush = null;
  let over = false;
  let tip = -1;
  ctx.say('數字是這一排連續塗幾格，中間至少隔一格。確定是空的可以打叉（右鍵也行）。');
  const rowOk = (y) => clue(me.slice(y * n, y * n + n).map((v) => v === 1)).join() === rows[y].join();
  const colOk = (x) => clue(me.filter((_, i) => i % n === x).map((v) => v === 1)).join() === cols[x].join();
  function put(i, v) {
    if (over || me[i] === v) return;
    me[i] = v;
    if (v === 1) ctx.audio.pluck(); else ctx.audio.chip();
    tip = -1;
    const lines = Array.from({ length: n }, (_, k) => k);
    const good = lines.filter(rowOk).length + lines.filter(colOk).length;
    ctx.setProgress(Math.min(1, me.filter((q, k) => q === 1 && b[k]).length / need));
    if (good === n * 2) { over = true; brush = null; ctx.setProgress(1); ctx.finish('拼出一隻小怪獸，牠跟你打招呼。'); }
  }
  const press = (p, kind) => { const q = grid.at(p); if (!q) return; const i = grid.i(...q); brush = me[i] === kind ? 0 : kind; put(i, brush); };
  return {
    css: 'pointer',
    keys: ['KeyX'],
    key() { mode = -mode; },
    alt(p) { press(p, -1); brush = null; },
    down(p) { const m = modes.find((k) => k.hit(p)); if (m) { mode = m.value; ctx.audio.click(); return; } press(p, mode); },
    move(p) { const q = p.down && brush !== null && grid.at(p); if (q && (brush === 0 || !me[grid.i(...q)])) put(grid.i(...q), brush); },
    up() { brush = null; },
    hint() {
      if (over) return;
      const i = [...b.keys()].find((k) => (me[k] === 1) !== Boolean(b[k]) && (b[k] || me[k] === 1));
      if (i === undefined) return;
      put(i, b[i] ? 1 : -1);
      tip = i;
      ctx.say(b[i] ? '這一格要塗。' : '這一格是空的。');
    },
    bot() { const i = b.findIndex((v, k) => v && me[k] !== 1); return i < 0 ? null : { tap: grid.mid(i % n, Math.floor(i / n)) }; },
    draw(g) {
      backdrop(g, '#F6D58B');
      const s = grid.s;
      const f = Math.min(30, s * 0.55);
      for (let k = 0; k < n; k++) {
        const fill = (ok) => (ok ? '#9AA9AD' : INK);
        rows[k].forEach((v, i) => text(g, String(v), grid.x - 18 - (rows[k].length - 1 - i) * f * 0.95, grid.y + (k + 0.5) * s, { size: f, line: null, fill: fill(rowOk(k)) }));
        cols[k].forEach((v, i) => text(g, String(v), grid.x + (k + 0.5) * s, grid.y - 20 - (cols[k].length - 1 - i) * f, { size: f, line: null, fill: fill(colOk(k)) }));
      }
      grid.frame(g, '#fff', 4);
      me.forEach((v, i) => {
        const [x, y] = [grid.x + (i % n) * s, grid.y + Math.floor(i / n) * s];
        g.fillStyle = v === 1 ? (over ? paint : INK) : over ? '#FFF3D1' : (i % n + Math.floor(i / n)) % 2 ? '#fff' : '#F2F6F7';
        g.fillRect(x, y, s, s);
        if (!over) { g.strokeStyle = '#B9CCD3'; g.lineWidth = 1.5; g.strokeRect(x, y, s, s); }
        if (v === -1 && !over) { g.strokeStyle = '#E8533F'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + s * 0.3, y + s * 0.3); g.lineTo(x + s * 0.7, y + s * 0.7); g.moveTo(x + s * 0.7, y + s * 0.3); g.lineTo(x + s * 0.3, y + s * 0.7); g.stroke(); }
        if (i === tip) { g.strokeStyle = '#FFCF33'; g.lineWidth = 6; g.strokeRect(x + 3, y + 3, s - 6, s - 6); }
      });
      if (!over) { g.strokeStyle = INK; g.lineWidth = 3; for (let k = 5; k < n; k += 5) { g.beginPath(); g.moveTo(grid.x + k * s, grid.y); g.lineTo(grid.x + k * s, grid.y + n * s); g.moveTo(grid.x, grid.y + k * s); g.lineTo(grid.x + n * s, grid.y + k * s); g.stroke(); } }
      for (const m of modes) m.draw(g, { on: m.value === mode });
    },
  };
}
