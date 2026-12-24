import { backdrop, INK, tile } from '../js/core/kit.js';
import { seek } from '../js/core/cards.js';
import { plate } from '../js/core/hud.js';
import { clamp } from '../js/core/util.js';

// 櫃子的欄、列、前後幾層、空格
const LEVELS = [[3, 2, 2, 6], [3, 3, 2, 6], [3, 3, 2, 3], [3, 3, 3, 6], [3, 4, 2, 3], [3, 4, 3, 6], [3, 4, 3, 6], [3, 4, 3, 3], [3, 4, 4, 6], [3, 4, 4, 3]];
const PICS = Array.from({ length: 14 }, (_, i) => `triple/t-${i + 1}.svg`);
export const needs = () => ({ assets: PICS });

export default function goods(ctx) {
  const r = ctx.rand;
  const [cols, rows, deep, gaps] = LEVELS[ctx.level];
  const n = cols * rows;
  // 狀態：每個櫃子是一疊 [最前面一層, 第二層…]，每層三格，-1 是空的
  const tidy = (shelf) => { let q = shelf; while (q.length > 1 && q[0].every((k) => k < 0)) q = q.slice(1); return q; };
  const R = {
    moves(s) {
      const out = [];
      s.forEach((a, i) => a[0].forEach((k, x) => { if (k >= 0 && a[0].indexOf(k) === x) s.forEach((b, j) => { if (i === j) return; const y = b[0].indexOf(-1); if (y >= 0) out.push([i, x, j, y]); }); }));
      return out;
    },
    play(s, [i, x, j, y]) {
      const t = [...s];
      const a = [...s[i][0]]; const b = [...s[j][0]];
      b[y] = a[x]; a[x] = -1;
      t[i] = tidy([a, ...s[i].slice(1)]);
      t[j] = b.every((k) => k === b[0]) ? tidy([[-1, -1, -1], ...s[j].slice(1)]) : [b, ...s[j].slice(1)];
      return t;
    },
    id: (s) => s.map((a) => a.map((l) => [...l].sort().join()).join('/')).join('|'),
    score: (s) => { let v = 0; for (const a of s) { for (const l of a) for (const k of l) if (k >= 0) v -= 10; const [x, y, z] = a[0]; if ((x >= 0 && (x === y || x === z)) || (y >= 0 && y === z)) v += 4; if (a[0].every((k) => k < 0)) v += 3; } return v; },
    done: (s) => s.every((a) => a.every((l) => l.every((k) => k < 0))),
  };
  function deal() {
    const total = n * deep * 3 - gaps;
    const bag = r.shuffle(Array.from({ length: total / 3 }, (_, i) => i % 14).flatMap((k) => [k, k, k]));
    const holes = new Set(r.shuffle([...Array(n * 3).keys()]).slice(0, gaps));
    const s = Array.from({ length: n }, (_, i) => Array.from({ length: deep }, (__, z) => Array.from({ length: 3 }, (___, x) => (z === 0 && holes.has(i * 3 + x) ? -1 : bag.pop()))));
    return s.some((a) => a.some((l) => l[0] >= 0 && l[0] === l[1] && l[1] === l[2]) || a[0].every((k) => k < 0)) ? null : s;
  }
  // 先當每件貨都不一樣，實際搬一遍：每次挑三件拿得到的湊在一起，再給它們同一種圖案，這樣一定賣得完
  function route() {
    const start = deal();
    if (!start) return null;
    let id = 0;
    let q = start.map((a) => a.map((l) => l.map((k) => (k < 0 ? -1 : id++))));
    const first = q;
    const kind = Array(id);
    const bag = r.shuffle(Array.from({ length: id / 3 }, (_, i) => i % 14));
    const way = [];
    const find = (k) => { for (let i = 0; i < n; i++) { const x = q[i][0].indexOf(k); if (x >= 0) return [i, x]; } return null; };
    const go = (from, j) => { const y = q[j][0].indexOf(-1); if (y < 0) return false; way.push([...from, j, y]); const t = [...q]; const a = [...q[from[0]][0]]; const b = [...q[j][0]]; b[y] = a[from[1]]; a[from[1]] = -1; t[j] = [b, ...q[j].slice(1)]; t[from[0]] = tidy([a, ...q[from[0]].slice(1)]); q = t; return true; };
    while (bag.length) {
      const three = r.shuffle(q.flatMap((a) => a[0]).filter((k) => k >= 0)).slice(0, 3);
      if (three.length < 3) return null;
      const [home] = find(three[0]);
      for (const k of q[home][0]) if (k >= 0 && !three.includes(k)) { const to = q.findIndex((a, i) => i !== home && a[0].includes(-1)); if (to < 0 || !go(find(k), to)) return null; }
      for (const k of three) { const at = find(k); if (at[0] !== home && !go(at, home)) return null; }
      const c = bag.pop();
      for (const k of three) kind[k] = c;
      q = q.map((a, i) => (i === home ? tidy([[-1, -1, -1], ...a.slice(1)]) : a));
    }
    const real = first.map((a) => a.map((l) => l.map((k) => (k < 0 ? -1 : kind[k]))));
    if (real.some((a) => a.some((l) => l[0] >= 0 && l[0] === l[1] && l[1] === l[2]))) return null;
    let t = real;
    for (const m of way) { if (t[m[0]][0][m[1]] < 0 || t[m[2]][0][m[3]] >= 0) return null; t = R.play(t, m); }
    return R.done(t) ? { s: real, plan: way } : null;
  }
  let made = null;
  while (!made) made = route();
  let { s, plan } = made;
  const total = s.flat(2).filter((k) => k >= 0).length;
  const [SW, SH] = [292, Math.min(210, 660 / rows)];
  const Z = Math.min(84, SH * 0.62);
  const box = (i) => [480 - (cols * (SW + 10)) / 2 + (i % cols) * (SW + 10) + 5, 372 - (rows * (SH + 6)) / 2 + Math.floor(i / cols) * (SH + 6)];
  const spot = (i, x) => { const [a, b] = box(i); return [a + SW * (0.19 + x * 0.31), b + SH - 20 - Z / 2]; };
  const past = [];
  let drag = null;
  let sel = null;
  let tip = null;
  let pops = [];
  let clock = 0;
  let over = false;
  ctx.say('把三個一樣的放在同一格櫃子就會賣掉，後面的會往前補。可以拖，也可以先點貨品再點空位。');
  const left = () => s.flat(2).filter((k) => k >= 0).length;
  function make(m) {
    past.push(s);
    plan = plan && plan[0]?.join() === m.join() ? plan.slice(1) : null;
    const k = s[m[0]][0][m[1]];
    const before = left();
    s = R.play(s, m);
    sel = tip = null;
    ctx.audio.click();
    if (left() < before) { for (let x = 0; x < 3; x++) { const [a, b] = spot(m[2], x); pops.push({ k, x: a, y: b, t: 0 }); ctx.fx.sparkle(a, b, 3, 26); } ctx.audio.coin(((total - left()) / 3) % 12); }
    ctx.setProgress(1 - left() / total);
    if (!left()) { over = true; ctx.finish('整間店賣光光，收工。'); } else if (!R.moves(s).length) ctx.say('沒有空位了，反悔幾步。');
  }
  const lead = () => { if (!plan) plan = seek(s, R, 12000); return plan?.[0]; };
  const hit = (p) => { for (let i = 0; i < n; i++) { const [a, b] = box(i); if (p.x > a && p.x < a + SW && p.y > b && p.y < b + SH) return [i, clamp(Math.floor((p.x - a) / (SW / 3)), 0, 2)]; } return null; };
  // 丟到櫃子上，就放進最近的空格
  function drop(from, q) { if (!q || q[0] === from[0]) return false; const free = [0, 1, 2].filter((x) => s[q[0]][0][x] < 0).sort((a, b) => Math.abs(a - q[1]) - Math.abs(b - q[1])); if (!free.length) return false; make([...from, q[0], free[0]]); return true; }
  return {
    css: 'grab',
    down(p) {
      if (over) return;
      const q = hit(p);
      if (!q) return;
      const k = s[q[0]][0][q[1]];
      if (sel && k < 0) { if (!drop(sel, q)) sel = null; return; }
      if (k < 0) return;
      sel = q; drag = { q, x: p.x, y: p.y, x0: p.x, y0: p.y, far: false };
      ctx.audio.pluck();
    },
    move(p) { if (!drag) return; drag.x = p.x; drag.y = p.y; if (Math.hypot(p.x - drag.x0, p.y - drag.y0) > 14) drag.far = true; },
    up(p) { const d = drag; drag = null; if (!d?.far) return; sel = null; if (!drop(d.q, hit(p))) ctx.audio.thud(); },
    undo() { if (!past.length || over) return; s = past.pop(); plan = null; sel = tip = null; ctx.audio.chip(); ctx.event('undo'); ctx.setProgress(1 - left() / total); },
    hint() { if (over) return; tip = lead(); ctx.say(tip ? '把亮起來的那個，放到亮起來的空位。' : '這樣會卡住，反悔幾步看看。'); },
    bot() { const m = lead(); return over || !m ? null : { drag: [spot(m[0], m[1]), spot(m[2], m[3])] }; },
    update(dt) { clock += dt; for (const q of pops) q.t += dt * 2.4; pops = pops.filter((q) => q.t < 1); },
    draw(g) {
      backdrop(g, '#F2789F', 'rgba(255,255,255,.14)');
      const pic1 = (k, x, y, z = Z) => g.drawImage(ctx.img(PICS[k]), x - z / 2, y - z / 2, z, z);
      s.forEach((a, i) => {
        const [x, y] = box(i);
        tile(g, x, y, SW, SH, '#FFF3D1', { r: 12, line: 5, shine: false });
        g.fillStyle = 'rgba(201,139,78,.25)'; g.fillRect(x + 5, y + 5, SW - 10, SH - 28);
        g.fillStyle = '#C98B4E'; g.strokeStyle = INK; g.lineWidth = 3; g.fillRect(x + 2, y + SH - 22, SW - 4, 19); g.strokeRect(x + 2, y + SH - 22, SW - 4, 19);
        // 後面一層露出一點點影子
        a[1]?.forEach((k, c) => { if (k < 0) return; const [px, py] = spot(i, c); g.save(); g.globalAlpha = 0.32; pic1(k, px + 7, py - 14, Z * 0.86); g.restore(); });
        if (a.length > 1) plate(g, x + SW - 42, y + 5, 36, 26, `+${a.length - 1}`, { size: 16 });
        a[0].forEach((k, c) => {
          const [px, py] = spot(i, c);
          const lit = tip && ((tip[0] === i && tip[1] === c) || (tip[2] === i && tip[3] === c));
          if (lit) { g.fillStyle = `rgba(255,190,30,${0.6 + Math.sin(clock * 8) * 0.3})`; g.beginPath(); g.roundRect(px - Z / 2 - 3, py - Z / 2 - 3, Z + 6, Z + 6, 12); g.fill(); }
          if (k < 0 || (drag?.far && drag.q[0] === i && drag.q[1] === c)) return;
          const on = sel && sel[0] === i && sel[1] === c;
          pic1(k, px, py - (on ? 9 : 0), on ? Z * 1.1 : Z);
        });
      });
      for (const q of pops) { g.globalAlpha = 1 - q.t; pic1(q.k, q.x, q.y - q.t * 60, Z * (1 + q.t * 0.4)); g.globalAlpha = 1; }
      if (drag?.far) pic1(s[drag.q[0]][0][drag.q[1]], drag.x, drag.y - 14, Z * 1.15);
    },
  };
}
