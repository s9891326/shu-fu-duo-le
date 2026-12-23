import { backdrop, disc, Grid } from '../js/core/kit.js';
import { duel } from '../js/core/duel.js';
import { plate } from '../js/core/hud.js';
import { rampInt, TAU } from '../js/core/util.js';

const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
export const needs = () => ({});

export default function reversi(ctx) {
  const N = ctx.level < 3 ? 6 : 8;
  const grid = new Grid(N, N, [170, 56, 620, 650], 100);
  const flips = (b, i, who) => {
    if (b[i]) return [];
    const out = [];
    for (const [dx, dy] of D) {
      const run = [];
      for (let k = 1; ; k++) {
        const [x, y] = [i % N + dx * k, Math.floor(i / N) + dy * k];
        if (x < 0 || y < 0 || x >= N || y >= N || !b[x + y * N]) break;
        if (b[x + y * N] === who) { out.push(...run); break; }
        run.push(x + y * N);
      }
    }
    return out;
  };
  const list = (b, who) => [...b.keys()].filter((i) => flips(b, i, who).length);
  // 角落最好，角落旁邊最糟
  const worth = Array.from({ length: N * N }, (_, i) => {
    const [x, y] = [Math.min(i % N, N - 1 - (i % N)), Math.min(Math.floor(i / N), N - 1 - Math.floor(i / N))];
    if (!x && !y) return 100;
    if (x + y === 1) return -20;
    if (x === 1 && y === 1) return -40;
    return !x || !y ? 10 : 1;
  });
  const sum = (b, who) => b.reduce((n, v) => n + (v === who ? 1 : 0), 0);
  const R = {
    cap: 5000,
    start(_, first) { const b = Array(N * N).fill(0); const m = N / 2; b[m - 1 + (m - 1) * N] = b[m + m * N] = -1; b[m + (m - 1) * N] = b[m - 1 + m * N] = 1; return { turn: first, b, list: list(b, first) }; },
    moves: (s) => [...s.list].sort((a, b) => worth[b] - worth[a]),
    play(s, i) {
      const b = [...s.b];
      const turned = flips(b, i, s.turn);
      for (const k of turned) b[k] = s.turn;
      b[i] = s.turn;
      const other = list(b, -s.turn);
      if (other.length) return { turn: -s.turn, b, list: other, turned, at: i };
      const same = list(b, s.turn);
      return { turn: s.turn, b, list: same, turned, at: i, pass: same.length ? -s.turn : 0, end: !same.length };
    },
    winner: (s) => (s.end ? Math.sign(sum(s.b, 1) - sum(s.b, -1)) : undefined),
    score(s, me) { const full = s.b.filter(Boolean).length / s.b.length; return s.b.reduce((v, q, i) => v + q * me * (worth[i] * (1 - full * 0.6) + full * full * 6), 0) + s.list.length * s.turn * me * 4; },
    after(s) { if (s.pass) ctx.say(s.pass > 0 ? '你沒地方下，電腦再下一步。' : '電腦沒地方下，換你再下一步。'); },
    ending: (s) => `${sum(s.b, 1)} 比 ${sum(s.b, -1)}，黑棋贏了。`,
    progress: (s) => sum(s.b, 1) / (N * N),
    tap: (p, s) => { const q = grid.at(p); return q && s.list.includes(grid.i(...q)) ? grid.i(...q) : null; },
    taps: (i) => [grid.mid(i % N, Math.floor(i / N))],
    draw(g, s, ui) {
      backdrop(g, '#A9714B');
      grid.frame(g, '#2F7D4F', 12);
      s.b.forEach((v, i) => {
        const [x, y] = grid.mid(i % N, Math.floor(i / N));
        g.strokeStyle = '#1D5736';
        g.lineWidth = 3;
        g.strokeRect(x - grid.s / 2, y - grid.s / 2, grid.s, grid.s);
        if (v) {
          const turning = s.turned?.includes(i) && ui.t < 1;
          g.save();
          g.translate(x, y);
          if (turning) g.scale(Math.max(0.05, Math.abs(ui.t * 2 - 1)), 1);
          disc(g, 0, 0, grid.s * 0.4, (turning && ui.t < 0.5 ? -v : v) > 0 ? '#2B3A42' : '#fff');
          g.restore();
        } else if (s.turn > 0 && s.list.includes(i) && !ui.over) { g.fillStyle = i === ui.tip ? '#FFCF33' : 'rgba(18,52,59,.28)'; g.beginPath(); g.arc(x, y, i === ui.tip ? 20 : 10, 0, TAU); g.fill(); }
        if (i === s.at) { g.fillStyle = '#E8533F'; g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); }
      });
      plate(g, 14, 300, 130, 60, `黑 ${sum(s.b, 1)}`, { fill: '#2B3A42', color: '#fff' });
      plate(g, 816, 300, 130, 60, `白 ${sum(s.b, -1)}`);
    },
  };
  return duel(ctx, R, { depth: rampInt(ctx.level, 1, 3), slip: [0.5, 0.35, 0.25, 0.35, 0.28, 0.22, 0.16, 0.12, 0.08, 0.04][ctx.level], strong: 5, words: '你是黑棋。下在能夾住白棋的位置，夾到的都會翻成黑色，最後比誰多。', win: '黑棋比較多。', lose: '白棋比較多。' });
}
