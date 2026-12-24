import { Button, INK, pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const [GX, GY] = [230, 70]; // 杯子左上角
const [L, R, FACE, FLOOR] = [GX + 36, GX + 424, 160, GY + 544]; // 杯內左右、水面、杯底
const REST = 96; // 湯匙尖停的高度
const TASTE = [['微酸', 34], ['剛剛好', 56], ['酸到瞇眼', 80]];
export const needs = () => ({ assets: ['lemon/bg.svg', 'lemon/glass.svg', 'lemon/slice.svg', 'lemon/squeezed.svg', 'lemon/ice.svg', 'lemon/spoon.svg', ...[1, 2, 3, 4, 5].map((i) => `kebab/guest-${i}.svg`)] });

export default function lemon(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 3, 8);
  const floats = new Floats();
  const serve = new Button(716, 604, 220, 86, '上桌');
  const spoon = { x: 450, y: REST, v: 0, mode: 'up' };
  let aim = 450;
  let slices = [];
  let ices = [];
  let order = null;
  let sour = 0;
  let shown = 0;
  let bitter = 0;
  let wait = 0;
  let total = 1;
  let served = 0;
  let lives = LIVES;
  let last = -1;
  let clean = 0;
  let clock = 0;
  let wave = 0;
  let over = false;
  const hard = () => (free ? Math.min(16, served * 0.7) : lv);
  const h9 = () => Math.min(9, hard());
  ctx.say('湯匙會晃，對準檸檬的果肉往下戳。戳到果皮會苦，戳到冰塊會噴。酸度進到綠色就按上桌。');

  const slice = () => ({ x: r.range(L + 60, R - 60), y: r.range(390, FLOOR - 56), vx: r.pick([-1, 1]) * ramp(h9(), 18, 62) * r.range(0.7, 1.2), a: r() * TAU, left: 3, id: r() * 9, hit: 0, vy: 0 });
  const ice = () => ({ x: r.range(L + 50, R - 50), y: r.range(FACE + 40, FACE + 150), vx: r.pick([-1, 1]) * ramp(h9(), 22, 74) * r.range(0.7, 1.3), a: r() * TAU, id: r() * 9, dip: 0 });
  function guest() {
    let who = r.int(1, 5);
    if (who === last) who = (who % 5) + 1;
    last = who;
    const [name, at] = r.pick(TASTE);
    const half = ramp(h9(), 10.5, 6.5) - Math.max(0, hard() - 9) * 0.25;
    order = { who, name, lo: at - half, hi: at + half };
    sour = 0; shown = 0; bitter = 0;
    total = wait = ramp(h9(), 26, 18.5) * (0.72 + at / 200) - Math.max(0, hard() - 9) * 0.5;
    slices = Array.from({ length: rampInt(h9(), 4, 3) }, slice);
    ices = Array.from({ length: rampInt(h9(), 1, 5) }, ice);
  }
  guest();
  function hurt(words, why) {
    lives--;
    clean = 0;
    ctx.audio.hurt();
    floats.add(words, 450, 250, '#FF9A8A', 42);
    if (!lives) { over = true; ctx.fail(free ? why : `${why}送出 ${served} 杯，還差 ${goal - served} 杯。`); } else guest();
  }
  function hand() {
    if (sour < order.lo) { hurt('太淡了！', '客人說這是白開水。'); return; }
    if (sour > order.hi) { hurt('太酸了！', '客人酸到五官皺在一起。'); return; }
    served++;
    clean++;
    ctx.audio.step();
    ctx.audio.coin(Math.min(12, clean * 2));
    ctx.fx.sparkle(826, 250, 10, 80);
    floats.add(bitter ? '好喝！' : '完美，一點都不苦！', 450, 250, '#FFCF33', 44);
    if (!bitter && clean >= 3) ctx.event('sourpro');
    if (free) ctx.score(served); else ctx.setProgress(served / goal);
    if (served >= goal) { over = true; ctx.finish('每一杯都酸得剛剛好。'); return; }
    guest();
  }
  // 湯匙正下方第一個碰到的東西
  function below(x) {
    const a = ices.filter((q) => Math.abs(q.x - x) < 42).map((q) => ({ q, y: q.y - 30, kind: 'ice' }));
    const b = slices.filter((q) => Math.abs(q.x - x) < 56).map((q) => ({ q, y: q.y - Math.sqrt(Math.max(0, 56 ** 2 - (q.x - x) ** 2)) * 0.5, kind: 'slice' }));
    return [...a, ...b].sort((m, n) => m.y - n.y)[0] || null;
  }
  function poke(it) {
    const { q, kind } = it;
    const x = spoon.x;
    if (kind === 'ice') {
      wave = 1;
      q.dip = 1; q.vx += (q.x > x ? 1 : -1) * 150;
      wait -= 1;
      ctx.audio.chip(); ctx.audio.hit({ f: 900, t: 0.2, gain: 0.5 });
      ctx.fx.spray(x, FACE, 16, { color: ['#F2C14E', '#BFE6F5', '#fff'], speed: 330, up: 220, r: 7 });
      floats.add('噴出來了 −1 秒', x, FACE - 40, '#fff', 30);
      return;
    }
    const off = Math.abs(q.x - x);
    q.hit = 1; q.vx = (q.x > x ? 1 : -1) * r.range(60, 130); q.vy = 90;
    if (off < ramp(h9(), 36, 27) && q.left > 0) {
      q.left--;
      const gain = off < 12 ? 11 : 7;
      sour += gain;
      ctx.audio.pluck();
      ctx.audio.hit({ f: 1500, t: 0.09, gain: 0.4 });
      ctx.fx.spray(x, q.y, 12, { color: ['#FFE24A', '#FFF6A8'], speed: 210, g: 120, r: 7 });
      floats.add(off < 12 ? '正中果肉！' : '戳到了', x, q.y - 60, '#FFCF33', off < 12 ? 36 : 28);
      if (!q.left) q.gone = 1.4;
      return;
    }
    bitter++;
    ctx.audio.thud();
    floats.add(q.left ? '戳到皮，苦了' : '戳爛了，苦了', x, q.y - 60, '#FF9A8A', 32);
    if (bitter >= 3) hurt('苦死了，重做！', '整杯都是苦味。');
  }
  return {
    timed: true,
    down(p) {
      if (over) return;
      if (serve.hit(p)) { ctx.audio.click(); hand(); return; }
      if (p.x > 690) return;
      aim = clamp(p.x, L + 14, R - 14);
      if (p.touch && Math.abs(aim - spoon.x) > 60) return; // 手機：先點位置移過去，再點一下才戳
      if (spoon.mode === 'up' && spoon.y < REST + 20) { spoon.mode = 'down'; ctx.audio.whoosh(); }
    },
    move(p) { if (p.x < 690) aim = clamp(p.x, L + 14, R - 14); },
    bot() {
      if (over) return null;
      if (sour >= order.lo && sour <= order.hi) return { tap: serve.mid };
      const room = order.hi - sour;
      if (room < 7) return { tap: serve.mid };
      if (spoon.mode !== 'up' || spoon.y > REST + 8) return null;
      const q = slices.filter((s) => s.left > 0).map((s) => ({ s, x: s.x + s.vx * 0.13, ice: ices.some((i) => Math.abs(i.x + i.vx * 0.1 - s.x) < 50) })).sort((a, b) => a.ice - b.ice || Math.abs(a.x - spoon.x) - Math.abs(b.x - spoon.x))[0];
      if (!q) return null;
      const it = below(spoon.x);
      const off = Math.abs(q.x - spoon.x);
      if (it?.q === q.s && (room >= 11 ? off < 9 : off > 14 && off < 24)) return { tap: [aim, 400] };
      return { move: [q.x + (room >= 11 ? 0 : 18), 400] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      wave = Math.max(0, wave - dt * 1.6);
      shown += (sour - shown) * Math.min(1, dt * 6);
      for (const q of slices) {
        q.x += q.vx * dt; q.y += (Math.sin(clock * 1.2 + q.id) * 9 + q.vy) * dt; q.a += q.vx * dt * 0.012;
        q.vy *= 1 - 4 * dt; q.hit = Math.max(0, q.hit - dt * 3);
        if (q.x < L + 58 || q.x > R - 58) { q.x = clamp(q.x, L + 58, R - 58); q.vx *= -1; }
        q.y = clamp(q.y, 360, FLOOR - 54);
        const pace = ramp(h9(), 18, 62);
        if (Math.abs(q.vx) > pace) q.vx *= 1 - 1.4 * dt;
        if (q.gone) { q.gone -= dt; if (q.gone <= 0) Object.assign(q, slice(), { y: 370, gone: 0 }); }
      }
      for (const q of ices) {
        q.x += q.vx * dt; q.a += q.vx * dt * 0.01; q.dip = Math.max(0, q.dip - dt * 1.6);
        if (q.x < L + 46 || q.x > R - 46) { q.x = clamp(q.x, L + 46, R - 46); q.vx *= -1; }
        if (Math.abs(q.vx) > 90) q.vx *= 1 - 1.5 * dt;
      }
      if (over) return;
      const sway = Math.sin(clock * ramp(h9(), 2.2, 3.6)) * ramp(h9(), 9, 30) + Math.sin(clock * 5.3) * ramp(h9(), 2, 7);
      if (spoon.mode === 'up') {
        spoon.x += (clamp(aim + sway, L + 8, R - 8) - spoon.x) * Math.min(1, dt * 13);
        spoon.y += (REST - spoon.y) * Math.min(1, dt * 14);
      } else {
        const to = spoon.y + 3300 * dt;
        if (spoon.y < FACE && to >= FACE) { ctx.fx.spray(spoon.x, FACE, 5, { color: '#F2C14E', speed: 150, up: 120 }); wave = Math.max(wave, 0.4); }
        spoon.y = to;
        const it = below(spoon.x);
        if (it && spoon.y >= it.y) { spoon.y = it.y + (it.kind === 'slice' ? 30 : 0); spoon.mode = 'up'; poke(it); if (over) return; } else if (spoon.y >= FLOOR) { spoon.y = FLOOR; spoon.mode = 'up'; ctx.audio.click(); floats.add('戳到杯底', spoon.x, FLOOR - 50, '#fff', 28); }
      }
      wait -= dt;
      if (wait <= 0) hurt('等太久，走了', '客人都去隔壁買了。');
    },
    draw(g) {
      g.drawImage(ctx.img('lemon/bg.svg'), 0, 0, W, H);
      // 茶愈酸愈亮
      const k = clamp(shown / 100);
      const top = (x) => FACE + Math.sin(x * 0.03 + clock * 5) * (2 + wave * 9);
      const tea = g.createLinearGradient(0, FACE, 0, FLOOR);
      tea.addColorStop(0, `rgb(${214 + k * 34},${128 + k * 74},${44 + k * 30})`);
      tea.addColorStop(1, `rgb(${168 + k * 60},${78 + k * 84},${26 + k * 24})`);
      g.fillStyle = tea;
      g.beginPath(); g.moveTo(L - 6, FLOOR + 6); g.lineTo(L - 6, top(L)); for (let x = L; x <= R; x += 10) g.lineTo(x, top(x)); g.lineTo(R + 6, FLOOR + 6); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 5; g.beginPath(); for (let x = L; x <= R; x += 10) g.lineTo(x, top(x)); g.stroke();
      for (const q of slices) { g.globalAlpha = q.gone ? clamp(q.gone) : 1; pic(g, ctx.img(`lemon/${q.left > 1 ? 'slice' : 'squeezed'}.svg`), q.x, q.y, 120 * (1 - q.hit * 0.12), { a: q.a }); g.globalAlpha = 1; }
      pic(g, ctx.img('lemon/spoon.svg'), spoon.x, spoon.y - 314, 60);
      for (const q of ices) { g.globalAlpha = 0.9; pic(g, ctx.img('lemon/ice.svg'), q.x, q.y + Math.sin(clock * 1.7 + q.id) * 6 + q.dip * 34, 92, { a: q.a * 0.4 }); }
      g.globalAlpha = 1;
      g.drawImage(ctx.img('lemon/glass.svg'), GX, GY, 460, 580);
      if (spoon.mode === 'up' && !over) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 4; g.setLineDash([6, 12]); g.beginPath(); g.moveTo(spoon.x, spoon.y + 14); g.lineTo(spoon.x, FLOOR - 10); g.stroke(); g.setLineDash([]); }
      // 酸度計
      const [bx, by, bh] = [88, 130, 470];
      const yy = (v) => by + bh * (1 - clamp(v / 100));
      tile(g, bx, by, 62, bh, '#FFF3D1', { r: 20, line: 6, shine: false });
      g.fillStyle = '#6CBF4B'; g.fillRect(bx + 4, yy(order.hi), 54, yy(order.lo) - yy(order.hi));
      g.fillStyle = 'rgba(255,214,51,.92)'; g.beginPath(); g.roundRect(bx + 15, yy(shown), 32, by + bh - 6 - yy(shown), 10); g.fill();
      g.fillStyle = INK; g.beginPath(); g.moveTo(bx + 70, yy(shown)); g.lineTo(bx + 100, yy(shown) - 15); g.lineTo(bx + 100, yy(shown) + 15); g.fill();
      text(g, '酸度', bx + 31, 104, { size: 28 });
      text(g, '苦味', 60, 640, { size: 25 });
      for (let i = 0; i < 3; i++) { g.fillStyle = i < bitter ? '#7A5A2E' : '#fff'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.arc(110 + i * 38, 640, 14, 0, TAU); g.fill(); g.stroke(); }
      // 客人
      tile(g, 712, 84, 228, 118, '#fff', { r: 20, line: 5, shine: false });
      text(g, '要一杯', 826, 118, { size: 24, fill: INK, line: null });
      text(g, order.name, 826, 162, { size: 38, fill: '#E8533F', line: null });
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(806, 200); g.lineTo(846, 200); g.lineTo(826, 226); g.fill();
      pic(g, ctx.img(`kebab/guest-${order.who}.svg`), 826, 350 + Math.sin(clock * 3) * 4, 200);
      bar(g, 726, 492, 200, 26, wait / total, wait / total < 0.3 ? '#E8533F' : '#5CC3E8');
      text(g, `${Math.ceil(Math.max(0, wait))} 秒`, 826, 542, { size: 25 });
      serve.draw(g, { fill: sour >= order.lo && sour <= order.hi ? '#6CBF4B' : '#FFCF33', size: 40 });
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 756, 14, 184, 48, free ? `${served} 杯` : `${served} / ${goal} 杯`, { size: 27, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
