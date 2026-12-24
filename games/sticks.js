import { backdrop, Button, INK } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { TAU } from '../js/core/util.js';

// 七段：上、右上、右下、下、左下、左上、中
const DIGITS = [0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110, 0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111];
// 幾題、幾位數、移幾根
const LEVELS = [[3, 1, 1], [4, 1, 1], [3, 2, 1], [4, 2, 1], [5, 2, 1], [3, 1, 2], [4, 1, 2], [3, 2, 2], [4, 2, 2], [5, 2, 2]];
export const needs = () => ({});

export default function sticks(ctx) {
  const r = ctx.rand;
  const [many, wide, k] = LEVELS[ctx.level];
  // 算式攤平成一串 0/1：每個數字 7 段，加減號 1 段（直的那根，有就是加號）
  let shape; // 每個數字幾位
  const flat = (ns, plus) => [...ns.flatMap((n, i) => [...String(n).padStart(shape[i], '0')].flatMap((c) => Array.from({ length: 7 }, (_, b) => (DIGITS[c] >> b) & 1))), plus];
  function read(v) {
    const ns = [];
    let p = 0;
    for (const w of shape) {
      let n = 0;
      for (let i = 0; i < w; i++, p += 7) {
        const d = DIGITS.indexOf(v.slice(p, p + 7).reduce((s, q, b) => s | (q << b), 0));
        if (d < 0 || (!i && w > 1 && !d)) return null;
        n = n * 10 + d;
      }
      ns.push(n);
    }
    return { ns, plus: v[p] };
  }
  const truth = (q) => q && (q.plus ? q.ns[0] + q.ns[1] : q.ns[0] - q.ns[1]) === q.ns[2];
  const swaps = (v) => { const out = []; v.forEach((a, i) => { if (a) v.forEach((b, j) => { if (!b) { const t = [...v]; t[i] = 0; t[j] = 1; out.push(t); } }); }); return out; };
  function make() {
    for (;;) {
      const plus = r.int(0, 1);
      const top = wide === 1 ? 9 : 99;
      let [a, b] = [r.int(1, top), r.int(1, wide === 1 ? 9 : r() < 0.5 ? 9 : 60)];
      if (!plus && a < b) [a, b] = [b, a];
      const c = plus ? a + b : a - b;
      if (c > 99 || (wide === 2 && a < 10)) continue;
      shape = [a, b, c].map((n) => String(n).length);
      const sol = flat([a, b, c], plus);
      let v = sol;
      for (let t = 0; t < k; t++) { const list = swaps(v).filter((q) => (t < k - 1 ? true : read(q))); if (!list.length) { v = null; break; } v = r.pick(list); }
      if (!v || truth(read(v)) || v.filter((q, i) => q && !sol[i]).length !== k) continue;
      if (k > 1 && swaps(v).some((q) => truth(read(q)))) continue;
      return { start: v, sol, shape };
    }
  }
  let q;
  let v;
  let held = null; // 從哪一格拿起來的
  let done = 0;
  let tip = null;
  let flash = 0;
  let clock = 0;
  let over = false;
  let pause = 0;
  let where = [];
  const back = new Button(405, 610, 150, 60, '擺回去');
  // 每一段的位置：[x, y, 直的嗎]
  function place() {
    where = [];
    const widths = shape.map((w) => w * 118);
    const total = widths.reduce((a, b) => a + b, 0) + 200;
    const z = Math.min(1.15, 900 / total);
    let x = 480 - (total * z) / 2;
    const Y = 350;
    const L = 88 * z;
    let op;
    shape.forEach((w, i) => {
      for (let d = 0; d < w; d++) {
        const cx = x + 59 * z;
        const [h, t] = [L * 0.5 + 2, L + 8 * z];
        where.push([cx, Y - t, 0], [cx + h, Y - t / 2, 1], [cx + h, Y + t / 2, 1], [cx, Y + t, 0], [cx - h, Y + t / 2, 1], [cx - h, Y - t / 2, 1], [cx, Y, 0]);
        x += 118 * z;
      }
      if (i === 0) op = [x + 50 * z, Y, 1];
      if (i === 1) where.eq = [x + 50 * z, Y];
      x += 100 * z;
    });
    where.push(op);
    where.L = L;
  }
  function deal() { q = make(); shape = q.shape; v = [...q.start]; held = null; tip = null; place(); }
  deal();
  const used = () => q.start.filter((s, i) => s && !v[i]).length;
  ctx.say(`移動 ${k} 根火柴棒，讓算式變成對的。先點要拿起來的，再點要放的空位。`);
  return {
    css: 'pointer',
    down(p) {
      if (over || pause) return;
      if (back.hit(p)) { v = [...q.start]; held = null; ctx.audio.chip(); return; }
      const near = where.map((w, i) => [Math.hypot((p.x - w[0]) * (w[2] ? 1.3 : 0.75), (p.y - w[1]) * (w[2] ? 0.75 : 1.3)), i]).filter(([, i]) => (held === null ? v[i] : !v[i])).sort((a, b) => a[0] - b[0])[0];
      if (!near || near[0] > where.L * 0.5) return;
      const i = near[1];
      tip = null;
      if (held === null) {
        if (q.start[i] && used() >= k) { ctx.audio.thud(); ctx.say(`只能移 ${k} 根，先按「擺回去」。`); return; }
        held = i; v[i] = 0; ctx.audio.pluck();
        return;
      }
      v[i] = 1; held = null; ctx.audio.click();
      if (truth(read(v))) {
        done++; flash = 1; pause = 1.1; ctx.audio.coin(done * 2); ctx.fx.sparkle(480, 350, 12, 260); ctx.setProgress(done / many);
        if (done === many) { over = true; ctx.finish('每一題都算對了。'); }
      } else if (used() >= k) ctx.say(read(v) ? '算出來不對，按「擺回去」再想想。' : '有數字不成形，按「擺回去」再想想。');
    },
    hint() { if (over || pause) return; v = [...q.start]; held = null; tip = v.findIndex((s, i) => s && !q.sol[i]); ctx.say('亮起來的這根可以拿走。'); },
    bot() {
      if (over || pause) return null;
      const i = held === null ? v.findIndex((s, j) => s && !q.sol[j]) : v.findIndex((s, j) => !s && q.sol[j] && j !== held);
      return i < 0 ? null : { tap: where[i].slice(0, 2) };
    },
    update(dt) { clock += dt; flash = Math.max(0, flash - dt); if (pause && !over) { pause -= dt; if (pause <= 0) { pause = 0; deal(); } } },
    draw(g) {
      backdrop(g, '#F6E3BE', 'rgba(201,139,78,.18)');
      const stick = (x, y, up, col, a = 1) => {
        const L = where.L;
        g.save(); g.translate(x, y); if (up) g.rotate(-Math.PI / 2); g.globalAlpha = a;
        g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = 3.5; g.beginPath(); g.roundRect(-L / 2 + 4, -6, L - 8, 12, 4); g.fill(); g.stroke();
        g.fillStyle = '#E8533F'; g.beginPath(); g.ellipse(L / 2 - 8, 0, 11, 9, 0, 0, TAU); g.fill(); g.stroke();
        g.restore();
      };
      const good = flash > 0 || over;
      where.forEach(([x, y, up], i) => {
        if (v[i]) stick(x, y, up, tip === i ? `rgb(255,${200 + Math.sin(clock * 8) * 50},60)` : good ? '#A6DD84' : '#F2CE94');
        else { g.strokeStyle = held !== null ? 'rgba(46,143,208,.6)' : 'rgba(18,52,59,.1)'; g.lineWidth = 4; g.setLineDash([6, 7]); const h = where.L / 2 - 8; g.beginPath(); g.moveTo(x - (up ? 0 : h), y - (up ? h : 0)); g.lineTo(x + (up ? 0 : h), y + (up ? h : 0)); g.stroke(); g.setLineDash([]); }
      });
      const op = where.at(-1);
      stick(op[0], op[1], 0, '#D9B98A'); if (v.at(-1)) stick(op[0], op[1], 1, good ? '#A6DD84' : '#F2CE94');
      stick(where.eq[0], where.eq[1] - 16, 0, '#D9B98A'); stick(where.eq[0], where.eq[1] + 16, 0, '#D9B98A');
      if (held !== null) { text(g, '拿著一根，要放哪？', 480, 540, { size: 28, fill: '#2B6FB0', line: '#fff' }); }
      plate(g, 14, 12, 180, 44, `第 ${Math.min(many, done + 1)} / ${many} 題`, { size: 22 });
      plate(g, 780, 12, 166, 44, `移動 ${k} 根`, { size: 22, fill: '#FFCF33' });
      back.draw(g, { off: !used() && held === null });
    },
  };
}
