import { backdrop, disc, Grid, tile } from '../js/core/kit.js';
import { duel } from '../js/core/duel.js';
import { rampInt, TAU } from '../js/core/util.js';

const N = 7;
const M = 6;
const ROWS4 = [];
for (let y = 0; y < M; y++) for (let x = 0; x < N; x++) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) if (x + 3 * a >= 0 && x + 3 * a < N && y + 3 * b < M) ROWS4.push([0, 1, 2, 3].map((k) => x + a * k + (y + b * k) * N));
export const needs = () => ({});

export default function connect4(ctx) {
  const grid = new Grid(N, M, [120, 100, 720, 600], 98);
  const R = {
    start: (_, first) => ({ turn: first, b: Array(N * M).fill(0), n: 0 }),
    moves: (s) => [3, 2, 4, 1, 5, 0, 6].filter((x) => !s.b[x]),
    low: (b, x) => { let y = M - 1; while (y >= 0 && b[x + y * N]) y--; return x + y * N; },
    play(s, x) { const b = [...s.b]; const i = R.low(b, x); b[i] = s.turn; return { turn: -s.turn, b, n: s.n + 1, at: i, line: ROWS4.find((l) => l.includes(i) && l.every((k) => b[k] === s.turn)) }; },
    winner: (s) => (s.line ? s.b[s.at] : s.n === N * M ? 0 : undefined),
    score(s, me) { let v = 0; for (const l of ROWS4) { let a = 0; let b = 0; for (const i of l) { if (s.b[i] === me) a++; else if (s.b[i]) b++; } if (!b) v += [0, 1, 6, 30][a]; if (!a) v -= [0, 1, 6, 34][b]; } return v; },
    tap: (p, s) => { const x = Math.floor((p.x - grid.x) / grid.s); return x >= 0 && x < N && !s.b[x] ? x : null; },
    taps: (x) => [grid.mid(x, 2)],
    draw(g, s, ui) {
      backdrop(g, '#F6C453');
      grid.frame(g, '#2E6FB7', 14);
      for (let i = 0; i < N * M; i++) {
        const [x, y] = grid.mid(i % N, Math.floor(i / N));
        disc(g, x, y, 40, '#1D4C80', { shine: false });
        if (!s.b[i]) continue;
        const drop = i === s.at ? (1 - ui.t) ** 2 * (y - 60) : 0;
        disc(g, x, y - drop, 39, s.b[i] > 0 ? '#E8533F' : '#FFCF33');
        if (s.line?.includes(i)) { g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(x, y, 26, 0, TAU); g.stroke(); }
      }
      if (ui.tip !== null && ui.tip !== undefined) { const [x] = grid.mid(ui.tip, 0); tile(g, x - 20, 58 + Math.sin(ui.clock * 6) * 5, 40, 26, '#fff'); }
    },
  };
  return duel(ctx, R, { depth: rampInt(ctx.level, 2, 4), slip: [0.24, 0.21, 0.19, 0.17, 0.15, 0.13, 0.12, 0.1, 0.08, 0.06][ctx.level], strong: 7, words: '點一排，棋子就掉到最下面。先把四顆紅的連成一線就贏，直的橫的斜的都可以。', win: '四顆連成一線。', lose: '電腦先連成四顆了。' });
}
