import { COLORS, INK, pic } from '../js/core/kit.js';
import { Floats, heart, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const FLY = 0.22;
export const needs = () => ({ assets: ['darts/bg.svg', 'darts/dart.svg'] });

export default function darts(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 12, 28);
  const floats = new Floats();
  let got = 0;
  let left = free ? 5 : goal + Math.round(ramp(lv, 7, 4));
  const hard = () => (free ? Math.min(9, got / 9) : lv);
  const R = () => ramp(Math.min(9, hard()), 44, 31);
  const speed = () => ramp(Math.min(9, hard()), 30, 150) + (free ? Math.max(0, got - 80) * 1.5 : 0);
  const rows = 4;
  const list = [];
  const make = (row, x) => ({ row, x, k: r.range(0, 6), c: COLORS[r.int(0, 6)], kind: r() < ramp(hard(), 0.02, 0.2) ? 'bomb' : r() < 0.07 ? 'gold' : 'ball', in: 0 });
  for (let row = 0; row < rows; row++) for (let i = 0; i < 6; i++) list.push(make(row, 150 + i * 122 + (row % 2) * 60));
  let aim = null;
  let shots = [];
  let stuck = [];
  let bits = [];
  let combo = 0;
  let clock = 0;
  let over = false;
  let cool = 0;
  const pos = (b) => [b.x, 120 + b.row * 122 + Math.sin(clock * 1.7 + b.k) * 6];
  const dir = (row) => (row % 2 ? -1 : 1);
  const sway = () => { const s = ramp(hard(), 9, 26) + (free ? Math.max(0, got - 80) * 0.25 : 0); return [Math.sin(clock * 2.3) * s + Math.sin(clock * 5.1) * s * 0.3, Math.cos(clock * 1.9) * s * 0.8]; };
  const point = () => { const [a, b] = sway(); return [aim[0] + a, aim[1] + b]; };
  ctx.say(`按住瞄準，手會晃，放開就射出去。${lv > 2 || free ? '黑色的是炸彈，不要射到。' : ''}金色氣球多送兩支飛鏢。`);
  function land(s) {
    const hit = list.filter((b) => b.in >= 1).map((b) => [Math.hypot(pos(b)[0] - s.x, (pos(b)[1] - s.y) * 0.88), b]).sort((a, b) => a[0] - b[0])[0];
    if (!hit || hit[0] > R() + 3) {
      combo = 0; stuck.push({ x: s.x, y: s.y, t: 0 }); ctx.audio.thud(); floats.add('沒中', s.x, s.y - 30, '#fff', 28);
      if (free) left--;
    } else {
      const b = hit[1];
      const [x, y] = pos(b);
      list.splice(list.indexOf(b), 1, { ...make(b.row, b.x), in: -0.6 });
      if (b.kind === 'bomb') { combo = 0; left = Math.max(0, left - (free ? 1 : 2)); ctx.audio.boom(); ctx.fx.spray(x, y, 24, { color: ['#E8533F', '#FFCF33', INK], speed: 380, r: 9 }); floats.add(free ? '炸彈！' : '炸彈！少兩支', x, y, '#FF9A8A', 36); } else {
        got++; combo++;
        ctx.audio.pop(); ctx.audio.hit({ f: 900, t: 0.09, gain: 0.8 });
        for (let k = 0; k < 9; k++) bits.push({ x, y, a: r.range(0, TAU), v: r.range(90, 300), c: b.kind === 'gold' ? '#FFCF33' : b.c, t: 0 });
        if (b.kind === 'gold') { left += free ? 1 : 2; if (free) left = Math.min(8, left); floats.add(free ? '多一次機會' : '飛鏢 +2', x, y, '#FFCF33', 34); ctx.audio.coin(6); } else if (combo > 2) floats.add(`連中 ${combo}`, x, y - 30, '#FFCF33', 30);
        if (free) ctx.score(got);
        ctx.setProgress(got / goal);
        if (got >= goal) { over = true; ctx.finish(`射破 ${got} 顆，老闆搬出最大隻的娃娃。`); return; }
      }
    }
    if (left <= 0 && !shots.length) { over = true; ctx.fail(free ? '機會用完了。' : `飛鏢射完了，還差 ${goal - got} 顆。`); }
  }
  return {
    timed: true,
    css: 'none',
    down(p) { if (over || cool > 0 || (!free && left <= 0)) return; aim = [p.x, p.y - (p.touch ? 90 : 0)]; },
    move(p) { if (aim && p.down) aim = [p.x, p.y - (p.touch ? 90 : 0)]; },
    up() {
      if (!aim || over) { aim = null; return; }
      const [x, y] = point();
      aim = null;
      if (!free) left--;
      shots.push({ x, y, t: 0 });
      cool = 0.18;
      ctx.audio.whoosh();
    },
    bot() {
      if (over || cool > 0 || shots.length) return null;
      const need = list.filter((b) => b.kind !== 'bomb' && b.in >= 1 && b.x > 170 && b.x < 790);
      const b = need.sort((a, c) => (c.kind === 'gold') - (a.kind === 'gold') || Math.abs(a.x - 480) - Math.abs(c.x - 480))[0];
      if (!b) return null;
      const [x, y] = pos(b);
      const s = sway();
      const to = [x + dir(b.row) * speed() * (FLY + 0.03) - s[0], y - s[1]];
      if (!aim) return { press: to };
      return { release: to };
    },
    update(dt) {
      clock += dt;
      cool -= dt;
      floats.update(dt);
      const v = speed();
      list.forEach((b) => { b.in = Math.min(1, b.in + dt * 2.2); b.x += dir(b.row) * v * dt; if (b.x > 850) b.x -= 732; if (b.x < 110) b.x += 732; });
      for (const s of shots) { s.t += dt; if (s.t >= FLY) land(s); }
      shots = shots.filter((s) => s.t < FLY);
      for (const s of stuck) s.t += dt;
      stuck = stuck.filter((s) => s.t < 2.5);
      for (const b of bits) { b.t += dt; b.x += Math.cos(b.a) * b.v * dt; b.y += Math.sin(b.a) * b.v * dt + b.t * 260 * dt; }
      bits = bits.filter((b) => b.t < 0.6);
    },
    draw(g) {
      g.drawImage(ctx.img('darts/bg.svg'), 0, 0, W, H);
      g.save(); g.beginPath(); g.rect(122, 0, 716, H); g.clip();
      for (const b of list) {
        const [x, y] = pos(b);
        const z = R() * clamp(b.in);
        if (z <= 1) continue;
        const c = b.kind === 'bomb' ? '#2B3B44' : b.kind === 'gold' ? '#FFCF33' : b.c;
        g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y + z * 1.2); g.quadraticCurveTo(x + 7, y + z * 1.5, x, y + z * 1.75); g.stroke();
        g.fillStyle = c; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y, z * 0.94, z * 1.12, 0, 0, TAU); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(x - 6, y + z * 1.26); g.lineTo(x, y + z * 1.08); g.lineTo(x + 6, y + z * 1.26); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - z * 0.34, y - z * 0.46, z * 0.15, z * 0.27, 0.5, 0, TAU); g.fill();
        if (b.kind === 'bomb') { g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = 'round'; for (const k of [1, -1]) { g.beginPath(); g.moveTo(x - 11, y - 11 * k); g.lineTo(x + 11, y + 11 * k); g.stroke(); } }
        if (b.kind === 'gold') text(g, '★', x, y + 2, { size: z * 0.9, fill: '#fff' });
      }
      g.restore();
      for (const b of bits) { g.save(); g.translate(b.x, b.y); g.rotate(b.a + b.t * 9); g.globalAlpha = 1 - b.t / 0.6; g.fillStyle = b.c; g.fillRect(-9, -5, 18, 10); g.restore(); }
      for (const s of stuck) { g.globalAlpha = clamp(2.5 - s.t); pic(g, ctx.img('darts/dart.svg'), s.x, s.y + 24, 22); g.globalAlpha = 1; }
      for (const s of shots) { const k = s.t / FLY; pic(g, ctx.img('darts/dart.svg'), s.x + (480 - s.x) * (1 - k), s.y + (760 - s.y) * (1 - k) + 24, 62 - k * 38); }
      if (aim) { const [x, y] = point(); g.lineCap = 'round'; for (const [c, w] of [[INK, 9], ['#fff', 4]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, 20, 0, TAU); g.moveTo(x - 32, y); g.lineTo(x - 10, y); g.moveTo(x + 10, y); g.lineTo(x + 32, y); g.moveTo(x, y - 32); g.lineTo(x, y - 10); g.moveTo(x, y + 10); g.lineTo(x, y + 32); g.stroke(); } }
      if (free) { for (let k = 0; k < left; k++) heart(g, 40 + k * 36, 684, 13); } else { plate(g, 14, 662, 170, 46, `飛鏢 ${left} 支`, { size: 24, fill: left < 4 ? '#FFB3A6' : '#fff' }); }
      plate(g, 776, 662, 170, 46, free ? `破 ${got} 顆` : `${got} / ${goal} 顆`, { size: 24, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
