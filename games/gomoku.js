import { backdrop, disc } from '../js/core/kit.js';
import { duel } from '../js/core/duel.js';
import { ramp, TAU } from '../js/core/util.js';

const N = 13;
const S = 50;
const X0 = 480 - ((N - 1) * S) / 2;
const Y0 = 82;
const D = [[1, 0], [0, 1], [1, 1], [1, -1]];
export const needs = () => ({});

// 這一格放下去，連起來有多厲害
function power(b, i, who) {
  const [x, y] = [i % N, Math.floor(i / N)];
  let sum = 0;
  let threes = 0;
  for (const [dx, dy] of D) {
    let n = 1;
    let open = 0;
    let gap = 0;
    for (const f of [1, -1]) {
      let k = 1;
      const at = (q) => { const [a, c] = [x + dx * q * f, y + dy * q * f]; return a < 0 || c < 0 || a >= N || c >= N ? 9 : b[a + c * N]; };
      while (at(k) === who) { n++; k++; }
      if (at(k) === 0) { open++; if (at(k + 1) === who) gap++; }
    }
    if (n >= 5) return 1e6;
    const v = n === 4 ? (open === 2 ? 60000 : open ? 4000 : 0) : n === 3 ? (open === 2 ? 3000 : open ? 300 : 0) : n === 2 ? (open === 2 ? 200 : open ? 30 : 0) : open * 4;
    if (v >= 3000) threes++;
    sum += v + (open ? gap * n * 60 : 0);
  }
  return sum + (threes > 1 ? 20000 : 0);
}

export default function gomoku(ctx) {
  const at = (i) => [X0 + (i % N) * S, Y0 + Math.floor(i / N) * S];
  const R = {
    start: () => ({ turn: 1, b: Array(N * N).fill(0), n: 0 }),
    moves: (s) => s.b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0 && (!s.n ? i === (N * N) >> 1 : D.some(([a, c]) => [1, -1, 2, -2].some((k) => { const [x, y] = [i % N + a * k, Math.floor(i / N) + c * k]; return x >= 0 && y >= 0 && x < N && y < N && s.b[x + y * N]; })))),
    play(s, i) {
      const b = [...s.b];
      b[i] = s.turn;
      let line = null;
      for (const [dx, dy] of D) {
        const l = [i];
        for (const f of [1, -1]) for (let k = 1; ; k++) { const [x, y] = [i % N + dx * k * f, Math.floor(i / N) + dy * k * f]; if (x < 0 || y < 0 || x >= N || y >= N || b[x + y * N] !== s.turn) break; l.push(x + y * N); }
        if (l.length >= 5) line = l;
      }
      return { turn: -s.turn, b, n: s.n + 1, line, at: i };
    },
    winner: (s) => (s.line ? s.b[s.at] : s.n === N * N ? 0 : undefined),
    choose(s, depth, r, noise) {
      const care = noise ? ramp(ctx.level, 0.48, 0.78) : 0.95; // 電腦有多注意你的棋
      let best = [-1, null];
      for (const i of R.moves(s)) {
        const mine = power(s.b, i, s.turn);
        const yours = power(s.b, i, -s.turn);
        const v = (mine * 1.1 + yours * care + 6 - Math.hypot(i % N - 6, Math.floor(i / N) - 6)) * (1 + (r() - 0.5) * noise);
        if (v > best[0]) best = [v, i];
      }
      return best[1];
    },
    tap: (p, s) => { const [x, y] = [Math.round((p.x - X0) / S), Math.round((p.y - Y0) / S)]; return x >= 0 && y >= 0 && x < N && y < N && !s.b[x + y * N] ? x + y * N : null; },
    taps: (i) => [at(i)],
    draw(g, s, ui) {
      backdrop(g, '#6FA08B');
      g.fillStyle = '#E2B26B';
      g.strokeStyle = '#12343B';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(X0 - 34, Y0 - 32, (N - 1) * S + 68, (N - 1) * S + 64, 14);
      g.fill();
      g.stroke();
      g.strokeStyle = '#7A4A2E';
      g.lineWidth = 2;
      g.beginPath();
      for (let k = 0; k < N; k++) { g.moveTo(X0, Y0 + k * S); g.lineTo(X0 + (N - 1) * S, Y0 + k * S); g.moveTo(X0 + k * S, Y0); g.lineTo(X0 + k * S, Y0 + (N - 1) * S); }
      g.stroke();
      s.b.forEach((v, i) => { if (v) disc(g, ...at(i), i === s.at ? 15 + ui.t * 7 : 22, v > 0 ? '#2B3A42' : '#fff', { line: 3 }); });
      const ring = (i, c, k) => { g.strokeStyle = c; g.lineWidth = 5; g.beginPath(); g.arc(...at(i), k, 0, TAU); g.stroke(); };
      if (s.at !== undefined) ring(s.at, '#E8533F', 9);
      s.line?.forEach((i) => ring(i, '#FFCF33', 15));
      if (ui.tip !== null) ring(ui.tip, '#fff', 20);
    },
  };
  return duel(ctx, R, { depth: 1, slip: ramp(ctx.level, 0.2, 0.05), noise: ramp(ctx.level, 1.15, 0.6), words: '你下黑棋先手，先把五顆連成一線就贏。', win: '五顆連成一線。', lose: '白棋先連成五顆了。' });
}
