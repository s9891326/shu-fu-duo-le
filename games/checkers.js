import { backdrop, disc, Grid } from '../js/core/kit.js';
import { duel } from '../js/core/duel.js';
import { plate, text } from '../js/core/hud.js';
import { rampInt, TAU } from '../js/core/util.js';

const N = 8;
export const needs = () => ({});
const has = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

export default function checkers(ctx) {
  const grid = new Grid(N, N, [165, 56, 630, 650], 80);
  // 1、2 是玩家的兵和王，負的是電腦
  const steps = (v) => (Math.abs(v) === 2 ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : v > 0 ? [[1, -1], [-1, -1]] : [[1, 1], [-1, 1]]);
  const jumps = (b, i) => steps(b[i]).map(([dx, dy]) => { const [x, y] = [i % N, Math.floor(i / N)]; const m = x + dx + (y + dy) * N; const t = x + 2 * dx + (y + 2 * dy) * N; return has(x + 2 * dx, y + 2 * dy) && b[m] * b[i] < 0 && !b[t] ? [i, t, m] : null; }).filter(Boolean);
  const list = (b, who, only) => {
    const mine = only !== undefined ? [only] : [...b.keys()].filter((i) => b[i] * who > 0);
    const eat = mine.flatMap((i) => jumps(b, i));
    if (eat.length || only !== undefined) return eat;
    return mine.flatMap((i) => steps(b[i]).map(([dx, dy]) => [i % N + dx, Math.floor(i / N) + dy]).filter(([x, y]) => has(x, y) && !b[x + y * N]).map(([x, y]) => [i, x + y * N]));
  };
  const count = (b, who) => b.reduce((n, v) => n + (v * who > 0 ? 1 : 0), 0);
  const R = {
    cap: 16000,
    start(_, first) { const b = Array(64).fill(0); for (let i = 0; i < 64; i++) if ((i % 8 + Math.floor(i / 8)) % 2) { if (i < 24) b[i] = -1; if (i >= 40) b[i] = 1; } return { turn: first, b, list: list(b, first), quiet: 0 }; },
    moves: (s) => s.list,
    play(s, [from, to, eat]) {
      const b = [...s.b];
      b[to] = b[from];
      b[from] = 0;
      if (eat !== undefined) b[eat] = 0;
      const crown = Math.abs(b[to]) === 1 && Math.floor(to / N) === (b[to] > 0 ? 0 : 7);
      if (crown) b[to] *= 2;
      const quiet = eat === undefined ? s.quiet + 1 : 0;
      if (eat !== undefined && !crown) { const more = list(b, s.turn, to); if (more.length) return { turn: s.turn, b, list: more, quiet, chain: true, to, from }; }
      return { turn: -s.turn, b, list: list(b, -s.turn), quiet, to, from };
    },
    // 沒棋可走就輸；太久沒吃子就比誰剩得多
    winner: (s) => (!s.list.length ? -s.turn : s.quiet >= 50 ? Math.sign(s.b.reduce((a, v) => a + v, 0)) : undefined),
    score: (s, me) => s.b.reduce((v, q, i) => { if (!q) return v; const side = Math.sign(q); const y = Math.floor(i / N); return v + me * (Math.abs(q) === 2 ? side * (170 - Math.abs(3.5 - y) * 4 - Math.abs(3.5 - (i % N)) * 4) : side * (100 + (side > 0 ? 7 - y : y) * 4 + (y === (side > 0 ? 7 : 0) ? 12 : 0))); }, 0),
    after(s) { if (s.chain && s.turn > 0) ctx.say('還可以再跳一次！'); },
    progress: (s) => 1 - count(s.b, -1) / 12,
    tap(p, s, ui) {
      const q = grid.at(p);
      if (!q) return null;
      const i = grid.i(...q);
      const m = s.list.find((k) => k[0] === ui.sel && k[1] === i);
      if (m) return m;
      if (s.b[i] > 0) { const ok = s.list.some((k) => k[0] === i); ui.sel = ok ? i : null; ctx.audio[ok ? 'pluck' : 'thud'](); if (!ok && s.list[0]?.length === 3) ctx.say('有子可以吃的時候一定要吃。'); }
      return null;
    },
    taps: (m) => [grid.mid(m[0] % N, Math.floor(m[0] / N)), grid.mid(m[1] % N, Math.floor(m[1] / N))],
    advise: () => '亮起來的這顆，走到圈起來的格子。',
    draw(g, s, ui) {
      backdrop(g, '#5E7F9C');
      grid.frame(g, '#6E4526', 12);
      for (let i = 0; i < 64; i++) { g.fillStyle = (i % 8 + Math.floor(i / 8)) % 2 ? '#A9714B' : '#F3DDB3'; g.fillRect(grid.x + (i % 8) * grid.s, grid.y + Math.floor(i / 8) * grid.s, grid.s + 0.5, grid.s + 0.5); }
      s.b.forEach((v, i) => {
        if (!v) return;
        let [x, y] = grid.mid(i % N, Math.floor(i / N));
        if (i === s.to && ui.t < 1) { const [a, c] = grid.mid(s.from % N, Math.floor(s.from / N)); x = a + (x - a) * ui.t; y = c + (y - c) * ui.t; }
        const can = s.turn > 0 && v > 0 && !ui.over && s.list.some((m) => m[0] === i);
        if (can || i === ui.tip?.[0]) disc(g, x, y, 37, i === ui.sel || i === ui.tip?.[0] ? '#FFCF33' : 'rgba(255,255,255,.55)', { line: 0, shine: false });
        disc(g, x, y, 30, v > 0 ? '#E8533F' : '#3A4A58');
        disc(g, x, y, 19, v > 0 ? '#F27B6B' : '#566878', { line: 2, shine: false });
        if (Math.abs(v) === 2) text(g, '王', x, y + 2, { size: 27, fill: '#FFCF33' });
      });
      for (const m of s.list) if (m[0] === ui.sel) { g.fillStyle = '#FFCF33'; g.beginPath(); g.arc(...grid.mid(m[1] % N, Math.floor(m[1] / N)), 13, 0, TAU); g.fill(); }
      if (ui.tip) { g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(...grid.mid(ui.tip[1] % N, Math.floor(ui.tip[1] / N)), 24, 0, TAU); g.stroke(); }
      plate(g, 14, 300, 130, 56, `你 ${count(s.b, 1)}`, { fill: '#F27B6B' });
      plate(g, 816, 300, 130, 56, `電腦 ${count(s.b, -1)}`, { size: 23 });
    },
  };
  return duel(ctx, R, { depth: rampInt(ctx.level, 2, 4), slip: [0.28, 0.24, 0.21, 0.18, 0.15, 0.13, 0.1, 0.08, 0.06, 0.03][ctx.level], strong: 7, words: '你是紅棋，斜著往前走。跳過對方就吃掉，能吃一定要吃；走到最上面會變成王。', win: '對方沒棋可走了。', lose: '紅棋沒棋可走了。' });
}
