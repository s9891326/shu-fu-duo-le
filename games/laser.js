import { backdrop, disc, Grid, INK, tile } from '../js/core/kit.js';
import { rampInt, TAU } from '../js/core/util.js';

const TINT = ['#FF5A4A', '#5CC3E8', '#8FE06B'];
const BEAMS = [1, 1, 2, 2, 2, 2, 3, 3, 3, 3];
const FLIP = [([x, y]) => [-y || 0, -x || 0], ([x, y]) => [y, x]]; // 0 是 /、1 是 \
export const needs = () => ({});

export default function laser(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const n = rampInt(lv, 7, 11);
  const many = BEAMS[lv];
  const at = (x, y) => y * n + x;
  function trace(m, [x, y, d]) {
    const path = [];
    for (let k = 0; k < 400 && x >= 0 && y >= 0 && x < n && y < n; k++) {
      const i = at(x, y);
      path.push(i);
      if (m[i] !== undefined) d = FLIP[m[i]](d);
      x += d[0]; y += d[1];
    }
    return { path, end: [x, y] };
  }
  const doors = [];
  for (let k = 0; k < n; k++) doors.push([0, k, [1, 0]], [n - 1, k, [-1, 0]], [k, 0, [0, 1]], [k, n - 1, [0, -1]]);
  const turns = (m, path) => new Set(path.filter((i) => m[i] !== undefined)).size;
  function make() {
    const sol = {};
    for (let i = 0; i < n * n; i++) if (r() < 0.3) sol[i] = r.int(0, 1);
    const from = [];
    const gems = [];
    for (const d of r.shuffle(doors).sort((a, b) => turns(sol, trace(sol, b).path) - turns(sol, trace(sol, a).path))) {
      if (from.length === many) break;
      const { path, end } = trace(sol, d);
      // 光不能射回自己或別人的砲口
      if (from.some((q) => q.end.join() === [d[0] - d[2][0], d[1] - d[2][1]].join())) continue;
      const spots = path.filter((i, k) => sol[i] === undefined && k > 1 && !gems.some((q) => q.i === i));
      const each = Math.max(2, rampInt(lv, 4, 8) - many);
      if (spots.length < each) continue;
      const c = from.length;
      from.push({ d, end });
      // 最後一顆放在光的尾巴，整條路都用得到
      const pickd = [spots.at(-1), ...r.shuffle(spots.slice(0, -1)).slice(0, each - 1)];
      for (const i of new Set(pickd)) gems.push({ i, c });
    }
    return from.length === many ? { sol, from: from.map((q) => q.d), gems } : null;
  }
  let q = null;
  let best = -1;
  for (let k = 0; k < 60 || !q; k++) { const t = make(); if (!t) continue; const v = t.from.reduce((s, d) => s + turns(t.sol, trace(t.sol, d).path), 0); if (v > best) { best = v; q = t; } }
  const { sol, from, gems } = q;
  const cells = Object.keys(sol).map(Number);
  const now = {};
  const lit = () => { const on = from.map((d) => new Set(trace(now, d).path)); return gems.map((e) => on[e.c].has(e.i)); };
  do { for (const i of cells) now[i] = r.int(0, 1); } while (lit().filter(Boolean).length > gems.length / 3);
  const used = new Set(from.flatMap((d) => trace(sol, d).path));
  const wrong = () => cells.find((i) => used.has(i) && now[i] !== sol[i]);
  const grid = new Grid(n, n, [130, 40, 700, 640], 100);
  const mid = (i) => grid.mid(i % n, Math.floor(i / n));
  const spin = {};
  const past = [];
  let had = lit().filter(Boolean).length;
  let over = false;
  let tip = null;
  let clock = 0;
  ctx.say(`點鏡子換方向，讓雷射照到每一顆${many > 1 ? '同顏色的' : ''}寶石。光會穿過寶石。`);
  function check() {
    const k = lit().filter(Boolean).length;
    if (k > had) ctx.audio.coin(k);
    had = k;
    ctx.setProgress(k / gems.length);
    if (k === gems.length) { over = true; ctx.finish('寶石全部亮了。'); }
  }
  function turn(i) { now[i] = 1 - now[i]; spin[i] = 1; tip = null; ctx.audio.click(); check(); }
  return {
    css: 'pointer',
    down(p) { const c = grid.at(p); const i = c && at(...c); if (over || c === null || now[i] === undefined) return; past.push(i); turn(i); },
    undo() { if (past.length && !over) { turn(past.pop()); ctx.event('undo'); } },
    hint() { tip = wrong(); if (tip !== undefined) ctx.say('把這面鏡子轉過來。'); },
    bot() { const i = wrong(); return over || i === undefined ? null : { tap: mid(i) }; },
    update(dt) { clock += dt; for (const i in spin) spin[i] = Math.max(0, spin[i] - dt * 6); },
    draw(g) {
      backdrop(g, '#2A2F55', 'rgba(255,255,255,.05)');
      grid.frame(g, '#1B1F3D', 12);
      const s = grid.s;
      for (let i = 0; i < n * n; i++) { const [x, y] = mid(i); g.fillStyle = (i + Math.floor(i / n) * (n % 2 ? 0 : 1)) % 2 ? '#313968' : '#2C3360'; g.fillRect(x - s / 2, y - s / 2, s, s); }
      const on = lit();
      gems.forEach((e, k) => {
        const [x, y] = mid(e.i);
        const z = s * (on[k] ? 0.32 + Math.sin(clock * 5 + k) * 0.02 : 0.27);
        g.beginPath(); for (let a = 0; a < 6; a++) g.lineTo(x + Math.cos((a / 6) * TAU) * z, y + Math.sin((a / 6) * TAU) * z); g.closePath();
        g.globalAlpha = on[k] ? 1 : 0.45; g.fillStyle = TINT[e.c]; g.fill(); g.globalAlpha = 1; g.strokeStyle = on[k] ? '#fff' : TINT[e.c]; g.lineWidth = 4; g.stroke();
      });
      from.forEach((d, c) => {
        const { path, end } = trace(now, d);
        const pts = [[d[0] - d[2][0] * 0.5, d[1] - d[2][1] * 0.5], ...path.map((i) => [i % n, Math.floor(i / n)]), end].map(([x, y]) => grid.mid(x, y));
        const last = pts.at(-1); const prev = pts.at(-2) || last;
        pts[pts.length - 1] = [(last[0] + prev[0]) / 2, (last[1] + prev[1]) / 2];
        g.lineJoin = g.lineCap = 'round';
        for (const [col, w] of [[`${TINT[c]}55`, 16], [TINT[c], 7], ['#fff', 2.5]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (const p of pts) g.lineTo(...p); g.stroke(); }
        const [x, y] = grid.mid(d[0] - d[2][0], d[1] - d[2][1]);
        disc(g, x + d[2][0] * s * 0.25, y + d[2][1] * s * 0.25, s * 0.26, TINT[c]);
      });
      for (const i of cells) {
        const [x, y] = mid(i);
        if (tip === i) { g.fillStyle = `rgba(255,207,51,${0.5 + Math.sin(clock * 7) * 0.3})`; g.fillRect(x - s / 2, y - s / 2, s, s); }
        g.save(); g.translate(x, y); g.rotate((now[i] ? 1 : -1) * (Math.PI / 4) + (spin[i] || 0) * 1.2);
        tile(g, -s * 0.42, -s * 0.09, s * 0.84, s * 0.18, '#DDF1F7', { r: s * 0.09, line: 4, shine: false });
        g.restore();
        disc(g, x, y, s * 0.07, INK, { line: 0, shine: false });
      }
    },
  };
}
