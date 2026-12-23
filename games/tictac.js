import { backdrop, Grid, tile } from '../js/core/kit.js';
import { duel } from '../js/core/duel.js';
import { plate } from '../js/core/hud.js';
import { ramp, TAU } from '../js/core/util.js';

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const needs = () => ({});

export default function tictac(ctx) {
  const vanish = ctx.level > 3; // 後面的關卡，第四個記號落下時最舊的會消失
  const need = ctx.level < 2 ? 1 : ctx.level < 7 ? 2 : 3; // 要贏幾盤
  const grid = new Grid(3, 3, [180, 70, 600, 600], 200);
  let wins = 0;
  let losses = 0;
  const R = {
    redraw: true,
    noundo: true,
    start: (_, first) => ({ turn: first, a: [], b: [] }),
    cells: (s) => { const c = Array(9).fill(0); s.a.forEach((i) => { c[i] = 1; }); s.b.forEach((i) => { c[i] = -1; }); return c; },
    moves: (s) => R.cells(s).map((v, i) => (v ? -1 : i)).filter((i) => i >= 0),
    play(s, m) {
      const add = (l) => (vanish ? [...l, m].slice(-3) : [...l, m]);
      return s.turn > 0 ? { turn: -1, a: add(s.a), b: s.b } : { turn: 1, a: s.a, b: add(s.b) };
    },
    line: (s) => LINES.find((l) => l.every((i) => s.a.includes(i)) || l.every((i) => s.b.includes(i))),
    winner(s) { const l = R.line(s); return l ? (s.a.includes(l[0]) ? 1 : -1) : s.a.length + s.b.length === 9 ? 0 : undefined; },
    score(s, me) { const c = R.cells(s); return LINES.reduce((v, l) => { const t = l.reduce((n, i) => n + c[i], 0); return v + (Math.abs(t) === 2 ? t * 3 : t) * me; }, 0); },
    tap: (p, s) => { const q = grid.at(p); return q && !R.cells(s)[grid.i(...q)] ? grid.i(...q) : null; },
    taps: (m) => [grid.mid(m % 3, Math.floor(m / 3))],
    draw(g, s, ui) {
      backdrop(g, '#F2A65A');
      grid.frame(g, '#FFF3D1', 12);
      const c = R.cells(s);
      const line = R.line(s);
      const old = vanish && !line ? [s.a, s.b].map((l, k) => (l.length === 3 && (s.turn > 0) === !k ? l[0] : -1)) : [];
      for (let i = 0; i < 9; i++) {
        const [x, y] = grid.mid(i % 3, Math.floor(i / 3));
        tile(g, x - 92, y - 92, 184, 184, i === ui.tip ? '#FFE79A' : line?.includes(i) ? '#BFE3A8' : '#fff', { shine: false, r: 18 });
        if (!c[i]) continue;
        const k = i === ui.last ? 0.4 + ui.t * 0.6 : 1;
        g.save();
        if (old.includes(i)) g.globalAlpha = 0.35;
        g.lineCap = 'round';
        for (const [col, w] of [['#12343B', 34], [c[i] > 0 ? '#E8533F' : '#2E8FD0', 22]]) {
          g.strokeStyle = col;
          g.lineWidth = w;
          g.beginPath();
          if (c[i] > 0) g.arc(x, y, 52 * k, 0, TAU); else { const d = 46 * k; g.moveTo(x - d, y - d); g.lineTo(x + d, y + d); g.moveTo(x + d, y - d); g.lineTo(x - d, y + d); }
          g.stroke();
        }
        g.restore();
      }
      if (need > 1) { plate(g, 20, 100, 130, 56, `你 ${wins}`, { fill: '#FFCF33' }); plate(g, 810, 100, 130, 56, `電腦 ${losses}`, { size: 24 }); plate(g, 20, 170, 130, 46, `先贏 ${need}`, { size: 22 }); }
    },
  };
  // 要贏好幾盤：一盤結束先當平手重開，贏夠了才算過關
  const real = R.winner;
  let counted = null;
  const over = (s) => {
    const w = real(s);
    if (!w || need === 1) return w;
    return (w > 0 ? wins : losses) >= need ? w : 0;
  };
  const game = duel(ctx, R, {
    depth: vanish ? Math.round(ramp(ctx.level, 1, 5)) : 2, slip: [0.6, 0.5, 0.45, 0.35, 0.45, 0.36, 0.3, 0.26, 0.2, 0.15][ctx.level], strong: 7,
    words: vanish ? '連成三個就贏。場上每人最多三個，再放第四個，最舊的（變淡的）會消失。' : '你是圈圈，連成三個就贏。',
    win: '三個連成一線。', lose: '被電腦連成一線了。',
  });
  R.next = (s) => { const w = real(s); return w ? (w > 0 ? '這盤你贏，再來。' : '這盤電腦贏，再來。') : ''; };
  // 真的下在盤面上的那一步才計分，電腦在腦中推演的不算
  R.after = (s) => {
    const w = real(s);
    if (w && counted !== s) {
      counted = s;
      if (w > 0) wins++; else losses++;
      ctx.setProgress(wins / need);
      if (w > 0) ctx.audio.coin(4); else ctx.audio.hurt();
      const [x, y] = grid.mid(1, 1);
      ctx.fx.sparkle(x, y, 6, 200);
    }
    R.winner = over;
    queueMicrotask(() => { R.winner = real; });
  };
  return game;
}
