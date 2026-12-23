import { backdrop, COLORS, disc, Grid, SIDES } from '../js/core/kit.js';
import { plate } from '../js/core/hud.js';
import { TAU } from '../js/core/util.js';

// [邊長, 幾種顏色]
const LEVELS = [[6, 5], [6, 6], [7, 6], [7, 7], [8, 7], [8, 8], [9, 8], [9, 9], [10, 9], [10, 10]];
const PAINT = [...COLORS.slice(0, 9), '#fff'];
export const needs = () => ({});

// 先畫一條走遍全部格子的線，再剪成好幾段，保證有解而且會填滿
export function wind(r, n) {
  let path = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) path.push([y % 2 ? n - 1 - x : x, y]);
  for (let k = 0; k < n * n * 30; k++) {
    if (r() < 0.5) path.reverse();
    const [x, y] = path.at(-1);
    const [dx, dy] = r.pick(SIDES);
    const i = path.findIndex((q) => q[0] === x + dx && q[1] === y + dy);
    if (i >= 0 && i < path.length - 2) path = [...path.slice(0, i + 1), ...path.slice(i + 1).reverse()];
  }
  return path;
}

export default function flow(ctx) {
  const r = ctx.rand;
  const [n, k] = LEVELS[ctx.level];
  const grid = new Grid(n, n, [130, 20, 700, 680], 130);
  const path = wind(r, n);
  let cuts;
  do { cuts = [0, ...Array.from({ length: k - 1 }, () => r.int(3, n * n - 3)).sort((a, b) => a - b), n * n]; } while (cuts.some((c, i) => i && c - cuts[i - 1] < 3));
  const answer = cuts.slice(1).map((c, i) => path.slice(cuts[i], c));
  const lines = answer.map(() => []);
  const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
  const ends = answer.map((a) => [a[0], a.at(-1)]);
  const joined = (c) => lines[c].length > 1 && ends[c].every((e) => same(e, lines[c][0]) || same(e, lines[c].at(-1)));
  let now = -1;
  let over = false;
  ctx.say('把同樣顏色的點連起來，線不能交叉，而且每一格都要填滿。');
  function check() {
    const filled = new Set(lines.flat().map(String)).size;
    ctx.setProgress((filled / (n * n)) * 0.6 + (lines.filter((_, c) => joined(c)).length / k) * 0.4);
    if (lines.every((_, c) => joined(c))) {
      if (filled === n * n) { over = true; now = -1; ctx.finish('全部連好，一格都沒空。'); } else ctx.say(`都連上了，但還有 ${n * n - filled} 格空著，繞一下路把它填滿。`);
    }
  }
  function enter(q) {
    const line = lines[now];
    const back = line.findIndex((p) => same(p, q));
    if (back >= 0) { line.length = back + 1; return; }
    const last = line.at(-1);
    if (Math.abs(last[0] - q[0]) + Math.abs(last[1] - q[1]) !== 1 || joined(now)) return;
    if (ends.some((e, c) => c !== now && e.some((p) => same(p, q)))) return;
    // 壓到別條線，就把那條剪斷
    lines.forEach((l, c) => { const i = l.findIndex((p) => same(p, q)); if (c !== now && i >= 0) l.length = i; });
    line.push(q);
    ctx.audio.tone({ f: 330 + line.length * 24, t: 0.06, gain: 0.16, type: 'triangle' });
    if (joined(now)) ctx.audio.coin(now);
  }
  return {
    css: 'crosshair',
    down(p) {
      const q = grid.at(p);
      if (!q || over) return;
      now = ends.findIndex((e) => e.some((d) => same(d, q)));
      if (now >= 0) { lines[now] = [q]; ctx.audio.pluck(); return; }
      now = lines.findIndex((l) => l.some((d) => same(d, q)));
      if (now >= 0) enter(q);
    },
    move(p) {
      if (!p.down || now < 0 || over) return;
      // 手滑太快也要一格一格補上
      for (let i = 0; i < 20; i++) {
        const q = grid.at(p);
        const last = lines[now].at(-1);
        if (!q || !last || same(q, last)) return;
        const [dx, dy] = [q[0] - last[0], q[1] - last[1]];
        const len = lines[now].length;
        enter(Math.abs(dx) > Math.abs(dy) ? [last[0] + Math.sign(dx), last[1]] : [last[0], last[1] + Math.sign(dy)]);
        if (lines[now].length === len) return;
      }
    },
    up() { if (now >= 0) { now = -1; check(); } },
    hint() {
      if (over) return;
      const c = lines.findIndex((l, i) => l.length !== answer[i].length || !l.every((q) => answer[i].some((a) => same(a, q))));
      if (c < 0) return;
      for (const q of answer[c]) lines.forEach((l, j) => { const i = l.findIndex((p) => same(p, q)); if (j !== c && i >= 0) l.length = i; });
      lines[c] = [...answer[c]];
      ctx.audio.whoosh();
      ctx.say('幫你連好這一條。');
      check();
    },
    bot() { const c = lines.findIndex((l, i) => l.length !== answer[i].length || !joined(i)); return c < 0 ? null : { drag: answer[c].map((q) => grid.mid(...q)) }; },
    draw(g) {
      backdrop(g, '#33475B', 'rgba(255,255,255,.05)');
      grid.frame(g, '#1C2B3A', 8);
      const s = grid.s;
      for (let i = 0; i < n * n; i++) { g.strokeStyle = '#4A6078'; g.lineWidth = 2; g.strokeRect(grid.x + (i % n) * s, grid.y + Math.floor(i / n) * s, s, s); }
      lines.forEach((l, c) => {
        g.globalAlpha = 0.22;
        g.fillStyle = PAINT[c];
        for (const [x, y] of l) g.fillRect(grid.x + x * s + 1, grid.y + y * s + 1, s - 2, s - 2);
        g.globalAlpha = 1;
        if (l.length < 2) return;
        g.strokeStyle = PAINT[c];
        g.lineWidth = s * 0.34;
        g.lineCap = g.lineJoin = 'round';
        g.beginPath();
        for (const q of l) g.lineTo(...grid.mid(...q));
        g.stroke();
      });
      ends.forEach((e, c) => { for (const q of e) { disc(g, ...grid.mid(...q), s * 0.33, PAINT[c]); if (joined(c)) { g.fillStyle = '#fff'; g.beginPath(); g.arc(...grid.mid(...q), s * 0.1, 0, TAU); g.fill(); } } });
      plate(g, 14, 20, 100, 46, `${lines.filter((_, c) => joined(c)).length} / ${k}`, { size: 24 });
    },
  };
}
