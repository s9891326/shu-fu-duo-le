import { ARROWS, backdrop, codeOf, INK, route, SIDES, swiper } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { clamp, lerp, rampInt } from '../js/core/util.js';

export const needs = () => ({});

export default function roll(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const [cw, ch] = [rampInt(lv, 7, 11), rampInt(lv, 5, 8)];
  const want = rampInt(lv, 10, 34);
  // 狀態 [x, y, k]：k 0 直立、1 橫躺占 x 和 x+1、2 直躺占 y 和 y+1
  const cells = ([x, y, k]) => (k === 1 ? [[x, y], [x + 1, y]] : k === 2 ? [[x, y], [x, y + 1]] : [[x, y]]);
  function tip1([x, y, k], [dx, dy]) {
    if (k === 0) return dx ? [dx > 0 ? x + 1 : x - 2, y, 1] : [x, dy > 0 ? y + 1 : y - 2, 2];
    if (k === 1) return dx ? [dx > 0 ? x + 2 : x - 1, y, 0] : [x, y + dy, 1];
    return dy ? [x, dy > 0 ? y + 2 : y - 1, 0] : [x + dx, y, 2];
  }
  const kind = (m, x, y) => (x < 0 || y < 0 || x >= cw || y >= ch ? 0 : m[y * cw + x]); // 0 洞、1 地板、2 薄板
  const safe = (m, s) => cells(s).every(([x, y]) => { const t = kind(m, x, y); return t === 1 || (t === 2 && s[2] !== 0); });
  const near = (m, s) => SIDES.map((d) => tip1(s, d)).filter((q) => safe(m, q));
  let best = null;
  const end = Date.now() + 600;
  for (let t = 0; t < 5000 && (!best || (Date.now() < end && best.d)); t++) {
    const hole = r.range(0.16, 0.34);
    const m = Array.from({ length: cw * ch }, () => (r() < hole ? 0 : lv > 3 && r() < 0.14 ? 2 : 1));
    const s0 = [r.int(0, 1), r.int(0, ch - 1), 0];
    m[s0[1] * cw + s0[0]] = 1;
    const dist = new Map([[s0.join(), 0]]);
    const todo = [s0];
    for (const s of todo) for (const q of near(m, s)) if (!dist.has(q.join())) { dist.set(q.join(), dist.get(s.join()) + 1); todo.push(q); }
    for (const s of todo) {
      if (s[2]) continue;
      const steps = dist.get(s.join());
      const d = Math.abs(steps - want);
      if (steps > 4 && (!best || d < best.d)) best = { d, m, s0, goal: s, steps };
    }
  }
  const { m, s0, goal, steps } = best;
  // 走不到的地板拿掉，畫面乾淨一點
  const reach = new Set();
  { const seen = new Set([s0.join()]); const todo = [s0]; for (const s of todo) { for (const c of cells(s)) reach.add(c.join()); for (const q of near(m, s)) if (!seen.has(q.join())) { seen.add(q.join()); todo.push(q); } } }
  m.forEach((_, i) => { if (!reach.has(`${i % cw},${Math.floor(i / cw)}`)) m[i] = 0; });
  const S = Math.min(860 / cw, 600 / ch, 96);
  const X0 = 480 - (cw * S) / 2;
  const Y0 = 385 - (ch * S) / 2;
  let at = s0;
  let anim = null;
  let falls = 0;
  let moves = 0;
  let tip = null;
  let clock = 0;
  let over = false;
  const past = [];
  const box = ([x, y, k]) => ({ x, y, w: k === 1 ? 2 : 1, h: k === 2 ? 2 : 1, z: k === 0 ? 2 : 1 });
  ctx.say(`滾動積木，讓它直直立進洞裡。最少 ${steps} 步。${lv > 3 ? '橘色薄板不能直立著站，會破。' : ''}`);
  function move(d) {
    if (anim || over) return;
    const to = tip1(at, d);
    tip = null;
    moves++;
    anim = { from: at, to, t: 0, d, drop: !safe(m, to) };
    if (!anim.drop) past.push(at);
    ctx.audio.thud();
  }
  const sw = swiper(move);
  const next = () => { const w = route(at, (s) => s.join() === goal.join(), (s) => near(m, s)); if (!w || w.length < 2) return null; return SIDES.find((d) => tip1(at, d).join() === w[1].join()); };
  return {
    css: 'grab',
    keys: Object.keys(ARROWS),
    key: (c) => move(ARROWS[c]),
    ...sw,
    undo() { if (anim || over || !past.length) return; at = past.pop(); ctx.audio.chip(); ctx.event('undo'); },
    hint() { if (anim || over) return; tip = next(); if (tip) ctx.say('往箭頭的方向滾。'); },
    bot() { if (anim || over) return null; const d = next(); return d ? { key: codeOf(d) } : null; },
    update(dt) {
      clock += dt;
      if (!anim) return;
      anim.t += dt * (anim.drop && anim.t > 1 ? 1.8 : 7);
      if (anim.t < (anim.drop ? 2 : 1)) return;
      if (anim.drop) { falls++; at = s0; past.length = 0; anim = null; ctx.audio.hurt(); ctx.say('掉下去了，從頭再滾一次。'); return; }
      at = anim.to; anim = null;
      if (at.join() === goal.join()) { over = true; ctx.audio.boom(); ctx.finish(falls ? `滾了 ${moves} 步，掉下去 ${falls} 次。` : `${moves} 步，一次都沒掉。`); }
    },
    draw(g) {
      backdrop(g, '#5B7FB8', 'rgba(255,255,255,.1)', 80);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const t = kind(m, x, y);
        if (!t) continue;
        const [a, b] = [X0 + x * S, Y0 + y * S];
        const end1 = x === goal[0] && y === goal[1];
        if (!kind(m, x, y + 1)) { g.fillStyle = t === 2 ? '#A85F20' : '#6B7F88'; g.fillRect(a, b + S, S, 14); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(a, b + S, S, 14); }
        g.fillStyle = end1 ? '#1B2238' : t === 2 ? '#F5A04C' : (x + y) % 2 ? '#DCE8EA' : '#EEF5F6';
        g.fillRect(a, b, S, S); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(a, b, S, S);
        if (end1) { g.strokeStyle = '#FFCF33'; g.lineWidth = 6; g.strokeRect(a + 8, b + 8, S - 16, S - 16); }
        if (t === 2 && !end1) { g.strokeStyle = 'rgba(18,52,59,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(a + 10, b + 10); g.lineTo(a + S - 10, b + S - 10); g.moveTo(a + S - 10, b + 10); g.lineTo(a + 10, b + S - 10); g.stroke(); }
      }
      let q = box(at);
      let sink = 0;
      if (anim) { const [a, b] = [box(anim.from), box(anim.to)]; const t = Math.min(1, anim.t); q = Object.fromEntries(Object.keys(a).map((k) => [k, lerp(a[k], b[k], t)])); q.lift = Math.sin(t * Math.PI) * 0.18; sink = clamp(anim.t - 1); }
      if (over) sink = 0.55;
      const up = S * 0.52;
      const [x, y, w, h] = [X0 + q.x * S + 6, Y0 + q.y * S + 6, q.w * S - 12, q.h * S - 12];
      const z = q.z * up + (q.lift || 0) * S;
      g.save(); g.globalAlpha = 1 - sink * 0.9; g.translate(0, sink * 60);
      g.fillStyle = 'rgba(18,52,59,.25)'; g.fillRect(x + 5, y + 8, w, h);
      g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 5;
      g.fillStyle = '#B93A2A'; g.beginPath(); g.rect(x, y + h - z, w, z); g.fill(); g.stroke();
      g.fillStyle = '#E8533F'; g.beginPath(); g.rect(x, y - z, w, h); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 8, y - z + 8, w - 16, 9);
      g.restore();
      if (tip) { g.save(); g.translate(x + w / 2 + tip[0] * (w / 2 + 40), y + h / 2 - z / 2 + tip[1] * (h / 2 + 50)); g.rotate(Math.atan2(tip[1], tip[0])); text(g, '➜', Math.sin(clock * 8) * 6, 0, { size: 60, fill: '#FFCF33' }); g.restore(); }
      plate(g, 14, 12, 120, 42, `${moves} 步`, { size: 22 });
    },
  };
}
