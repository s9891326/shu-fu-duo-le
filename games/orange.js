import { backdrop, disc, INK } from '../js/core/kit.js';
import { clamp, lerp, ramp, rampInt, TAU } from '../js/core/util.js';

// 皮、皮的背面、果肉、果肉的亮色
const FRUIT = [['橘子', '#FF9F2E', '#FFE3B0', '#FFB347', '#FFD08A'], ['檸檬', '#FFD93B', '#FFF6C9', '#FFE97A', '#FFF5B8'], ['葡萄柚', '#FF8A5C', '#FFE0CF', '#F2606A', '#FF9AA0'], ['柚子', '#A9CF5A', '#F3F7D8', '#F7E9A8', '#FFF8D6'], ['血橙', '#E8632E', '#FFD9B8', '#B9283C', '#E25A66']];
const [CX, CY, R0] = [480, 365, 270];
export const needs = () => ({});

export default function orange(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const many = rampInt(lv, 1, 4);
  const slices = 10;
  const calm = ramp(lv, 2100, 950); // 拉多快會斷
  let done = 0;
  let kind = lv % FRUIT.length;
  let peel;
  let strings;
  let total;
  let drag = null;
  let fly = [];
  let gone = 0; // 換下一顆的動畫
  let enter = 0;
  let snaps = 0;
  let hint = 0;
  let clock = 0;
  let over = false;
  const rings = [0, 0.36, 0.7, 1];
  function next() {
    peel = [{ r0: 0, r1: rings[1], a0: 0, a1: TAU, ring: 0, t: 0, wob: 0 }];
    for (const ring of [1, 2]) { const n = rampInt(lv, 4, 8) + (ring - 1) * 2; const off = r.range(0, 1); for (let k = 0; k < n; k++) peel.push({ r0: rings[ring], r1: rings[ring + 1], a0: ((k + off) / n) * TAU, a1: ((k + 1 + off) / n) * TAU, ring, t: 0, wob: r.range(0, 6) }); }
    strings = Array.from({ length: rampInt(lv, 3, 13) }, (_, k) => { const a = ((k + r.range(-0.3, 0.3)) / rampInt(lv, 3, 13)) * TAU; return { a, bend: r.range(-0.5, 0.5), r0: r.range(0.12, 0.25), r1: r.range(0.7, 0.94), t: 0 }; });
    total = peel.length + strings.length;
    enter = 1;
  }
  next();
  ctx.say('從中間開始，按住果皮慢慢往外拉。拉太快會斷成兩半。');
  const mid = (q) => { const a = (q.a0 + q.a1) / 2; const d = q.ring ? ((q.r0 + q.r1) / 2) * R0 : 0; return [CX + Math.cos(a) * d, CY + Math.sin(a) * d]; };
  // 內圈的要先剝開，外圈才有邊可以抓
  const free = (q) => q.ring === 0 || !peel.some((o) => o.ring < q.ring && (o.ring === 0 || overlap(o, q)));
  const overlap = (a, b) => [-TAU, 0, TAU].some((k) => a.a0 + k < b.a1 - 0.02 && a.a1 + k > b.a0 + 0.02);
  const hit = (p) => { const [d, a] = [Math.hypot(p.x - CX, p.y - CY) / R0, Math.atan2(p.y - CY, p.x - CX)]; return peel.find((q) => d >= q.r0 && d <= q.r1 + 0.04 && [-TAU, 0, TAU, 2 * TAU].some((k) => a + k >= q.a0 && a + k <= q.a1)); };
  const line = (s, t) => { const a = s.a + s.bend * (t - 0.5); const d = lerp(s.r0, s.r1, t) * R0; return [CX + Math.cos(a) * d, CY + Math.sin(a) * d]; };
  const step = () => { const left = peel.length + strings.length; ctx.setProgress((done + 1 - left / total) / many); };
  function off(q, vx, vy) { peel.splice(peel.indexOf(q), 1); fly.push({ q, x: 0, y: 0, vx, vy: vy - 160, a: 0, va: r.range(-3, 3), t: 0 }); ctx.audio.pop(); ctx.fx.spray(...mid(q), 7, { color: [FRUIT[kind][1], FRUIT[kind][2]], speed: 200, r: 5 }); if (!peel.length) ctx.say(strings.length ? '再把白絲一條一條拉掉。' : '好漂亮。'); step(); }
  function finishOne() { done++; ctx.audio.step(); ctx.fx.sparkle(CX, CY, 12, 200); if (done >= many) { over = true; ctx.finish(snaps ? `${many} 顆都剝好了，斷了 ${snaps} 次。` : `${many} 顆都剝好了，一片都沒斷。`); } else gone = 0.8; }
  let step1 = 0;
  return {
    css: 'grab',
    down(p) {
      if (over || gone) return;
      if (peel.length) { const q = hit(p); if (!q) return; if (!free(q)) { ctx.audio.thud(); ctx.say('這片還沒有邊可以抓，先剝裡面的。'); return; } drag = { q, x: p.x, y: p.y, far: 0 }; ctx.audio.pluck(); return; }
      const s = strings.map((q) => [Math.min(...[0, 0.25, 0.5, 0.75, 1].map((t) => { const [x, y] = line(q, t); return Math.hypot(x - p.x, y - p.y); })), q]).sort((a, b) => a[0] - b[0])[0];
      if (s && s[0] < (ctx.narrow ? 60 : 42)) drag = { s: s[1], x: p.x, y: p.y };
    },
    move(p) { if (!drag || !p.down) return; const d = Math.hypot(p.x - drag.x, p.y - drag.y); if (drag.q) drag.want = clamp(d / 150); else drag.s.t = clamp(d / 110); drag.at = [p.x, p.y]; },
    up() { if (drag?.s) drag.s.t = drag.s.t < 1 ? 0 : 1; drag = null; },
    hint() { hint = 1.6; },
    bot() {
      if (over || gone || enter > 0.1 || step1-- > 0) return null;
      const q = peel.find(free);
      if (q) { const [x, y] = mid(q); const a = q.ring ? (q.a0 + q.a1) / 2 : 0; return { drag: [[x, y], [x + Math.cos(a) * 170, y + Math.sin(a) * 170]], n: 34 }; }
      const s = strings[0];
      return s ? { drag: [line(s, 0.5), [CX, 700]], n: 8 } : null;
    },
    update(dt, p) {
      clock += dt;
      hint = Math.max(0, hint - dt);
      enter = Math.max(0, enter - dt * 2.5);
      for (const f of fly) { f.t += dt; f.vy += 900 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt; }
      fly = fly.filter((f) => f.t < 1.6);
      if (gone && !over) { gone -= dt; if (gone <= 0) { gone = 0; kind = (kind + 1) % FRUIT.length; next(); } return; }
      for (const q of peel) if (q !== drag?.q) q.t = Math.max(0, q.t - dt * 1.2);
      if (drag?.q) {
        const { q } = drag;
        const before = q.t;
        q.t += clamp((drag.want || 0) - q.t, 0, dt * 4.5);
        if (q.t > before) ctx.audio.loop('peel', 0.5);
        if (p.speed > calm && q.ring && q.t > 0.12 && q.a1 - q.a0 > 0.34) { // 斷成兩半
          const m = (q.a0 + q.a1) / 2;
          peel.splice(peel.indexOf(q), 1, { ...q, a1: m, t: 0 }, { ...q, a0: m, t: 0 });
          total++; snaps++; drag = null;
          ctx.audio.hit({ f: 900, t: 0.1, gain: 0.6 }); ctx.say('啪，斷掉了。慢一點就能整片拉下來。');
          return;
        }
        if (q.t >= 1) { const a = Math.atan2(drag.at[1] - drag.y, drag.at[0] - drag.x); drag = null; off(q, Math.cos(a) * 260, Math.sin(a) * 200); if (!peel.length && !strings.length) finishOne(); }
      }
      const s = strings.find((q) => q.t >= 1);
      if (s) { strings.splice(strings.indexOf(s), 1); drag = null; ctx.audio.chip(); ctx.audio.pluck(); ctx.fx.spray(...line(s, 0.5), 4, { color: '#fff', speed: 120, kind: 'chip' }); step(); if (!strings.length) finishOne(); }
    },
    draw(g) {
      backdrop(g, ['#9CD6C2', '#8FBFE8', '#BFE0A8', '#F6B9C6', '#CDBDEB'][kind], 'rgba(255,255,255,.18)');
      const [, skin, back, meat, shine] = FRUIT[kind];
      g.fillStyle = 'rgba(18,52,59,.18)'; g.beginPath(); g.ellipse(CX, CY + R0 + 22, 230, 30, 0, 0, TAU); g.fill();
      g.save();
      g.translate(CX, CY); g.scale(1 - enter * 0.5, 1 - enter * 0.5); if (gone) g.translate((0.8 - gone) ** 2 * 1700, 0);
      // 果肉
      disc(g, 0, 0, R0 * 0.965, back, { shine: false });
      for (let k = 0; k < slices; k++) {
        g.save(); g.rotate((k / slices) * TAU);
        g.beginPath(); g.moveTo(14, 0); g.bezierCurveTo(60, -60, R0 * 0.7, -78, R0 * 0.9, -52); g.quadraticCurveTo(R0 * 0.97, 0, R0 * 0.9, 52); g.bezierCurveTo(R0 * 0.7, 78, 60, 60, 14, 0); g.fillStyle = meat; g.fill(); g.strokeStyle = back; g.lineWidth = 7; g.stroke();
        g.fillStyle = shine; g.beginPath(); g.ellipse(R0 * 0.66, -22, 46, 11, 0.14, 0, TAU); g.fill();
        g.restore();
      }
      g.lineCap = 'round';
      for (const s of strings) {
        g.beginPath();
        for (let t = 0; t <= 1.001; t += 0.1) { const [x, y] = line(s, t); const pull = s === drag?.s && drag.at ? [(drag.at[0] - drag.x) * Math.sin(t * Math.PI), (drag.at[1] - drag.y) * Math.sin(t * Math.PI)] : [0, 0]; g.lineTo(x - CX + pull[0], y - CY + pull[1]); }
        g.strokeStyle = 'rgba(18,52,59,.35)'; g.lineWidth = 13; g.stroke(); g.strokeStyle = hint && !peel.length ? '#FFCF33' : '#FFFDF2'; g.lineWidth = 8; g.stroke();
      }
      const shape = (q, lift) => {
        g.beginPath();
        if (!q.ring) g.arc(0, 0, q.r1 * R0, 0, TAU); else { g.arc(0, 0, q.r1 * R0, q.a0, q.a1); for (let k = 8; k >= 0; k--) { const a = lerp(q.a0, q.a1, k / 8); const z = q.r0 * R0 + Math.sin(k * 2.4 + q.wob) * 6; g.lineTo(Math.cos(a) * z, Math.sin(a) * z); } g.closePath(); }
        g.fillStyle = lift ? back : skin; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
      };
      for (const q of peel) {
        const a = (q.a0 + q.a1) / 2;
        g.save();
        if (q.t) { const d = q.t * 70; const [px, py] = q.ring ? [Math.cos(a) * d, Math.sin(a) * d] : [((drag?.at?.[0] || 0) - (drag?.x || 0)) * 0.4 * q.t, -q.t * 40]; g.translate(px, py); g.save(); g.translate(-px * 0.35, -py * 0.35); shape(q, true); g.restore(); }
        shape(q);
        g.clip();
        g.fillStyle = 'rgba(18,52,59,.13)'; for (let k = 0; k < 9; k++) { const b = q.ring ? lerp(q.a0, q.a1, (k * 0.37 + 0.13) % 1) : k * 0.7; const z = lerp(q.r0, q.r1, (k * 0.61 + 0.2) % 1) * R0; g.beginPath(); g.arc(Math.cos(b) * z, Math.sin(b) * z, 5, 0, TAU); g.fill(); }
        if (hint && free(q)) { g.fillStyle = `rgba(255,255,255,${0.3 + Math.sin(clock * 10) * 0.25})`; g.fillRect(-300, -300, 600, 600); }
        g.restore();
      }
      if (peel.length) { g.globalAlpha = 0.35; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-R0 * 0.45, -R0 * 0.55, 70, 34, -0.7, 0, TAU); g.fill(); g.globalAlpha = 1; }
      if (peel[0]?.ring === 0 && !peel[0].t) { g.fillStyle = '#6CBF4B'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); for (let k = 0; k < 10; k++) { const z = k % 2 ? 12 : 30; g.lineTo(Math.cos((k / 10) * TAU) * z, Math.sin((k / 10) * TAU) * z); } g.closePath(); g.fill(); g.stroke(); }
      for (const f of fly) { const [x, y] = mid(f.q); g.save(); g.translate(f.x + x - CX, f.y + y - CY); g.rotate(f.a); g.scale(1, Math.cos(f.t * 6)); g.translate(CX - x, CY - y); shape(f.q, Math.cos(f.t * 6) < 0); g.restore(); }
      g.restore();
      for (let k = 0; k < many; k++) disc(g, 40 + k * 42, 684, 15, k < done ? FRUIT[(lv + k) % 5][3] : FRUIT[(lv + k) % 5][1], { line: 3 });
    },
  };
}
