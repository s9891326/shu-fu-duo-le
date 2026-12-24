import { backdrop, COLORS, Grid, INK } from '../js/core/kit.js';
import { hearts, plate } from '../js/core/hud.js';
import { rampInt } from '../js/core/util.js';

const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const needs = () => ({});

export default function arrows(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  let round = 0;
  let n;
  let grid;
  let list;
  let who; // 每一格是哪一支箭
  let total = 0;
  let lives = 3;
  let done = 0;
  let over = false;
  let tip = null;
  let clock = 0;
  const ray = (a) => { const out = []; let [x, y] = a.cells.at(-1); for (;;) { x += a.d[0]; y += a.d[1]; if (!grid.has(x, y)) return out; out.push([x, y]); } };
  const block = (a) => ray(a).map(([x, y]) => who.get(`${x},${y}`)).find((q) => q && q !== a);
  function build() {
    n = free ? Math.min(13, 6 + round) : rampInt(ctx.level, 7, 13);
    grid = new Grid(n, n, [130, 20, 700, 680], 96);
    list = [];
    who = new Map();
    const long = Math.round(3 + n * 0.45);
    // 一支一支放：放的時候前方不能有先放的箭，倒著拿就一定拿得完
    for (let miss = 0; miss < 900;) {
      const d = r.pick(DIR);
      const head = [r.int(0, n - 1), r.int(0, n - 1)];
      const a = { cells: [head], d, c: COLORS[r.int(0, 7)], out: 0, bump: 0 };
      const front = new Set(ray(a).map((q) => q.join()));
      const free1 = ([x, y]) => grid.has(x, y) && !who.has(`${x},${y}`) && !front.has(`${x},${y}`) && !a.cells.some((q) => q[0] === x && q[1] === y);
      if (who.has(head.join()) || [...front].some((q) => who.has(q))) { miss++; continue; }
      let at = [head[0] - d[0], head[1] - d[1]];
      const want = r.int(2, long);
      while (a.cells.length < want && free1(at)) {
        a.cells.unshift(at);
        const next = DIR.map(([x, y]) => [at[0] + x, at[1] + y]).filter(free1);
        if (!next.length) break;
        const keep = [2 * at[0] - a.cells[1][0], 2 * at[1] - a.cells[1][1]];
        at = r() < 0.5 && free1(keep) ? keep : r.pick(next);
      }
      if (a.cells.length < 2) { miss++; continue; }
      for (const q of a.cells) who.set(q.join(), a);
      list.push(a);
      miss = 0;
    }
    total = list.length;
  }
  build();
  ctx.say('點一支箭，它就往箭頭的方向飛走。前面有東西擋住就會撞到，撞三次就輸了。');
  function shoot(a) {
    tip = null;
    if (block(a)) {
      a.bump = 1; block(a).bump = 0.6; lives--;
      ctx.audio.hurt();
      if (!lives) { over = true; ctx.fail(free ? '撞太多次了。' : `前面被擋住了，還剩 ${list.filter((q) => !q.out).length} 支。`); } else ctx.say('前面有東西擋住，先移開它。');
      return;
    }
    a.out = 0.01;
    for (const q of a.cells) who.delete(q.join());
    done++;
    ctx.audio.whoosh(); ctx.audio.tone({ f: 400 + (done % 14) * 40, t: 0.12, type: 'triangle', gain: 0.2 });
    if (free) ctx.score(done);
    const left = list.filter((q) => !q.out).length;
    if (!free) ctx.setProgress(1 - left / total);
    if (left) return;
    if (!free) { over = true; ctx.finish('一支箭都不剩，清空了。'); } else { round++; if (lives < 3) lives++; build(); ctx.audio.step(); ctx.say('下一盤，更大的來了。'); }
  }
  const good = () => list.find((a) => !a.out && !block(a));
  const near = (p) => { const q = grid.at(p); return q && who.get(q.join()); };
  return {
    css: 'pointer',
    down(p) { if (over) return; const a = near(p); if (a) shoot(a); },
    hint() { tip = good(); ctx.say('這一支前面是空的。'); },
    bot() { if (over || (free && done > 260 && lives)) { const b = !over && list.find((a) => !a.out && block(a)); return b ? { tap: grid.mid(...b.cells[0]) } : null; } const a = good(); return a ? { tap: grid.mid(...a.cells[0]) } : null; },
    update(dt) { clock += dt; for (const a of list) { if (a.out) a.out += dt * (14 + a.out * 5); a.bump = Math.max(0, a.bump - dt * 2.5); } },
    draw(g) {
      backdrop(g, '#F3F0E4', 'rgba(18,52,59,.05)');
      const s = grid.s;
      g.fillStyle = 'rgba(18,52,59,.14)';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = grid.mid(x, y); g.beginPath(); g.arc(...q, 3, 0, 7); g.fill(); }
      g.lineCap = g.lineJoin = 'round';
      for (const a of list) {
        if (a.out > n + a.cells.length + 8) continue;
        // 沿著自己的身體往前鑽出去
        const last = a.cells.at(-1);
        const path = [...a.cells, ...Array.from({ length: Math.ceil(a.out) + 1 }, (_, k) => [last[0] + a.d[0] * (k + 1), last[1] + a.d[1] * (k + 1)])];
        const pos = (t) => { const k = Math.min(path.length - 2, Math.floor(t)); const f = t - k; return grid.mid(path[k][0] + (path[k + 1][0] - path[k][0]) * f, path[k][1] + (path[k + 1][1] - path[k][1]) * f); };
        const len = a.cells.length - 1;
        const pts = [pos(a.out)];
        for (let k = Math.floor(a.out) + 1; k < a.out + len; k++) pts.push(pos(k));
        pts.push(pos(a.out + len));
        const jolt = Math.sin(a.bump * 22) * a.bump * 6;
        const [hx, hy] = pts.at(-1);
        g.save(); g.translate(a.d[0] * jolt, a.d[1] * jolt);
        const col = a.bump ? '#E8533F' : a === tip ? `rgba(255,170,20,${0.7 + Math.sin(clock * 8) * 0.3})` : a.c;
        for (const [c, w] of [[INK, s * 0.36], [col, s * 0.22]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const q of pts) g.lineTo(...q); g.stroke(); }
        g.translate(hx, hy); g.rotate(Math.atan2(a.d[1], a.d[0]));
        g.beginPath(); g.moveTo(s * 0.46, 0); g.lineTo(-s * 0.08, -s * 0.36); g.lineTo(-s * 0.08, s * 0.36); g.closePath(); g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = s * 0.07; g.fill(); g.stroke();
        g.restore();
      }
      hearts(g, 40, 34, lives, 3);
      plate(g, 836, 12, 112, 42, free ? `${done} 支` : `剩 ${list.filter((q) => !q.out).length}`, { size: 22 });
    },
  };
}
