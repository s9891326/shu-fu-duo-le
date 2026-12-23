import { backdrop, disc, Grid, SIDES } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { ramp, TAU } from '../js/core/util.js';

// 0 將 1 士 2 象 3 車 4 馬 5 包 6 卒
const NAMES = ['帥仕相俥傌炮兵', '將士象車馬包卒'];
const COUNT = [1, 2, 2, 2, 2, 2, 5];
const WORTH = [600, 300, 160, 110, 70, 190, 60];
const C = 8;
const N = 32;
export const needs = () => ({});

export const beats = (a, b) => (a === 5 ? false : a === 6 ? b === 0 || b === 6 : a === 0 ? b !== 6 : a <= b);
const round = Array.from({ length: N }, (_, i) => SIDES.map(([a, b]) => [i % C + a, Math.floor(i / C) + b]).filter(([x, y]) => x >= 0 && x < C && y >= 0 && y < 4).map(([x, y]) => x + y * C));

// 這一方可以走的步：[從, 到]，不含翻棋
export function moves(b, side) {
  const out = [];
  b.forEach((q, i) => {
    if (!q || !q.up || q.side !== side) return;
    for (const j of round[i]) if (!b[j] || (b[j].up && b[j].side !== side && beats(q.k, b[j].k))) out.push([i, j]);
    if (q.k !== 5) return;
    for (const d of [1, -1, C, -C]) { // 包要隔一個才能吃
      let over = 0;
      for (let j = i + d, last = i; j >= 0 && j < N && (Math.abs(d) === C || Math.floor(j / C) === Math.floor(last / C)); last = j, j += d) {
        if (!b[j]) continue;
        if (!over) { over = 1; continue; }
        if (b[j].up && b[j].side !== side) out.push([i, j]);
        break;
      }
    }
  });
  return out;
}
const rate = (b, side) => b.reduce((v, q) => v + (q ? (q.side === side ? 1 : -1) * WORTH[q.k] * (q.up ? 1 : 0.9) : 0), 0);
const play = (b, [i, j]) => { const c = [...b]; c[j] = c[i]; c[i] = null; return c; };
function look(b, side, me, depth, lo, hi) {
  if (!depth) return rate(b, me);
  let best = side === me ? -1e9 : 1e9;
  // 也可以不動這裡（去翻別的棋）
  const pass = b.some((q) => q && !q.up) ? rate(b, me) : null;
  if (pass !== null) best = pass;
  for (const m of moves(b, side)) {
    const v = look(play(b, m), 1 - side, me, depth - 1, lo, hi);
    if (side === me) { best = Math.max(best, v); lo = Math.max(lo, best); } else { best = Math.min(best, v); hi = Math.min(hi, best); }
    if (lo >= hi) break;
  }
  return best === 1e9 || best === -1e9 ? rate(b, me) : best;
}
// 回傳 [從, 到] 或 [翻哪一格]
export function decide(r, b, side, depth, slip) {
  const list = moves(b, side);
  const down = b.map((q, i) => (q && !q.up ? i : -1)).filter((i) => i >= 0);
  if (r() < slip) return r() < 0.5 && down.length ? [r.pick(down)] : list.length ? r.pick(list) : [r.pick(down)];
  const now = look(b, 1 - side, side, depth - 1, -1e9, 1e9); // 什麼都不做會怎樣
  let best = [-1e9, null];
  const foes = b.map((q, i) => (q && q.up && q.side !== side ? i : -1)).filter((i) => i >= 0);
  for (const m of r.shuffle(list)) {
    const c = play(b, m);
    // 沒東西可吃時往打得贏的對手靠近
    const chase = foes.length ? Math.min(...foes.filter((f) => c[f] && c[f].side !== side && beats(c[m[1]].k, c[f].k)).map((f) => Math.abs(f % C - m[1] % C) + Math.abs(Math.floor(f / C) - Math.floor(m[1] / C))), 12) : 0;
    const v = look(c, 1 - side, side, depth - 1, best[0], 1e9) - chase * 1.5 - (down.length ? 8 : 0);
    if (v > best[0]) best = [v, m];
  }
  if (down.length) {
    const calm = down.map((i) => [round[i].reduce((s, j) => s + (b[j]?.up ? (b[j].side === side ? 1 : -2) : 0), 0) + r(), i]).sort((p, q) => q[0] - p[0])[0];
    if (!best[1] || now + calm[0] * 6 >= best[0]) return [calm[1]];
  }
  return best[1];
}

export default function darkchess(ctx) {
  const r = ctx.rand;
  const grid = new Grid(C, 4, [40, 170, 880, 440], 110);
  let b = r.shuffle([0, 1].flatMap((side) => COUNT.flatMap((n, k) => Array.from({ length: n }, () => ({ side, k, up: false })))));
  const depth = [1, 1, 2, 2, 2, 3, 3, 3, 3, 4][ctx.level];
  const slip = ramp(ctx.level, 0.45, 0.04);
  let my = null; // 第一次翻到什麼顏色就是哪一邊
  let turn = 1;
  let wait = 0;
  let sel = -1;
  let last = [];
  let quiet = 0;
  let over = false;
  let tip = null;
  let t = 1;
  let plan = [];
  ctx.say('先翻一顆棋，翻到什麼顏色你就是哪一邊。');
  const left = (side) => b.filter((q) => q && q.side === side).length;
  function end(side) { // 輪到 side，看他輸了沒
    const lost = !left(side) || (!moves(b, side).length && !b.some((q) => q && !q.up));
    if (!lost && quiet < 40) return;
    over = true;
    const won = lost ? side !== my : rate(b, my) > 0;
    const words = lost ? '' : '太久沒人吃子，比剩下的棋。';
    if (won) ctx.finish(`${words}你贏了，還剩 ${left(my)} 顆棋。`); else ctx.fail(`${words}對方還有 ${left(1 - my)} 顆棋。`);
  }
  function act(m) {
    t = 0;
    sel = -1;
    tip = null;
    last = m;
    quiet++;
    if (m.length === 1) {
      b = [...b];
      b[m[0]] = { ...b[m[0]], up: true };
      quiet = 0;
      ctx.audio.hit({ f: 900, q: 3, t: 0.08, gain: 0.45 });
      if (my === null) { my = b[m[0]].side; ctx.say(`你是${my ? '黑' : '紅'}棋。大的吃小的，兵卒可以吃將帥，炮要隔一顆才能吃。`); }
    } else {
      if (b[m[1]]) { quiet = 0; ctx.audio.boom(); const [x, y] = grid.mid(m[1] % C, Math.floor(m[1] / C)); ctx.fx.spray(x, y, 12, { color: ['#E2B26B', '#fff'], speed: 220 }); if (turn > 0 && b[m[1]].k === 0 && b[m[0]].k === 6) ctx.event('pawn'); } else ctx.audio.thud();
      b = play(b, m);
    }
    ctx.setProgress(1 - left(1 - my) / 16);
    turn = -turn;
    wait = 0.7;
    end(turn > 0 ? my : 1 - my);
  }
  const best = () => (my === null ? [r.int(0, N - 1)] : decide(r, b, my, 4, 0));
  return {
    css: 'pointer',
    down(p) {
      const q = grid.at(p);
      if (!q || over || turn < 0) return;
      const i = grid.i(...q);
      if (sel >= 0) { const m = moves(b, my).find(([a, c]) => a === sel && c === i); if (m) { act(m); return; } }
      if (b[i] && !b[i].up) { act([i]); return; }
      if (b[i] && b[i].side === my) { sel = i; ctx.audio.pluck(); } else { sel = -1; ctx.audio.thud(); }
    },
    hint() { if (over || turn < 0) return; tip = best(); ctx.say(tip.length === 1 ? '翻這一顆。' : '亮起來的這顆，走到圈起來的地方。'); },
    bot() { if (over || turn < 0) { plan = []; return null; } if (!plan.length) plan = [...best()]; const i = plan.shift(); return { tap: grid.mid(i % C, Math.floor(i / C)) }; },
    update(dt) { t = Math.min(1, t + dt * 6); if (over || turn > 0) return; wait -= dt; if (wait <= 0) act(decide(r, b, 1 - my, depth, slip)); },
    draw(g) {
      backdrop(g, '#A33A2C', 'rgba(255,207,51,.08)');
      grid.frame(g, '#E8C07A', 14);
      const s = grid.s;
      g.strokeStyle = '#7A4A2E';
      g.lineWidth = 3;
      for (let i = 0; i < N; i++) g.strokeRect(grid.x + (i % C) * s, grid.y + Math.floor(i / C) * s, s, s);
      const can = sel >= 0 ? moves(b, my).filter((m) => m[0] === sel).map((m) => m[1]) : [];
      b.forEach((q, i) => {
        let [x, y] = grid.mid(i % C, Math.floor(i / C));
        if (can.includes(i) || i === tip?.at(-1)) { g.fillStyle = '#FFCF33'; g.beginPath(); g.arc(x, y, s * 0.47, 0, TAU); g.fill(); }
        if (!q) return;
        if (last.length === 2 && i === last[1] && t < 1) { const [a, c] = grid.mid(last[0] % C, Math.floor(last[0] / C)); x = a + (x - a) * t; y = c + (y - c) * t; }
        const k = last.length === 1 && i === last[0] ? Math.max(0.06, Math.abs(t * 2 - 1)) : 1;
        g.save();
        g.translate(x, y);
        g.scale(k, 1);
        disc(g, 0, 0, s * 0.42, i === sel || i === tip?.[0] ? '#fff' : q.up ? '#F7DDA6' : '#B9793F', { shine: !q.up });
        if (q.up) { const c = q.side ? '#22343B' : '#D8402C'; g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, s * 0.35, 0, TAU); g.stroke(); text(g, NAMES[q.side][q.k], 0, 4, { size: s * 0.46, fill: c, line: null }); }
        g.restore();
      });
      const label = (side) => (my === null ? '？' : `${side ? '黑' : '紅'} ${left(side)}`);
      plate(g, 40, 60, 200, 60, `你 ${label(my)}`, { fill: '#FFCF33' });
      plate(g, 720, 60, 200, 60, `電腦 ${label(1 - my)}`);
      plate(g, 380, 60, 200, 60, over ? '結束' : turn > 0 ? '換你' : '電腦在想');
      if (quiet > 20 && !over) text(g, `再 ${40 - quiet} 步沒人吃子就比剩下的棋`, 480, 660, { size: 26 });
    },
  };
}
