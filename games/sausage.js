import { INK } from '../js/core/kit.js';
import { clock as timeBar, Floats, hearts, plate, shadow } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const [DONE, BURN] = [0.6, 1];
export const needs = () => ({ assets: ['sausage/bg.svg'] });

export default function sausage(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 10, 30);
  const time = free ? Infinity : rampInt(lv, 58, 80);
  const cols = lv < 2 && !free ? 3 : lv < 6 ? 4 : 5;
  const n = cols * 2;
  const floats = new Floats();
  let left = time;
  let sold = 0;
  let burnt = 0;
  let clock = 0;
  let over = false;
  let combo = 0;
  let quiet = 0;
  let flare = { c: -1, t: 6, on: 0 }; // 會竄火的一欄
  const spot = (i) => [480 + ((i % cols) - (cols - 1) / 2) * Math.min(200, 740 / cols), i < cols ? 250 : 470];
  // 愈中間火愈大
  const heat = (i) => 1.25 - Math.abs((i % cols) - (cols - 1) / 2) / cols * 0.9;
  const pace = () => (free ? Math.min(0.3, 0.125 + sold * 0.0016) : ramp(lv, 0.125, 0.225));
  const fresh = (d = 0) => ({ s: [0, 0], up: 0, flip: 0, wait: d, a: r.range(-0.1, 0.1), out: 0 });
  const list = Array.from({ length: n }, (_, i) => fresh(i * 0.35));
  ctx.say('兩面都要烤到金黃。冒白煙就點一下翻面，兩面都好了再點一下就賣出去。冒黑煙快要焦了！');
  function lose(q, i) { burnt++; combo = 0; list[i] = fresh(1); ctx.audio.hurt(); ctx.fx.spray(...spot(i), 14, { color: ['#3A3230', '#6E6552'], speed: 180, g: -200, r: 10 }); floats.add('烤焦了', ...spot(i), '#FF9A8A', 34); if (burnt >= 3) { over = true; ctx.fail(free ? '三條都焦了。' : `焦了三條，還差 ${goal - sold} 條。`); } }
  function tapAt(i) {
    const q = list[i];
    if (q.wait > 0 || q.flip) return;
    if (q.s.every((k) => k >= DONE)) {
      const nice = Math.min(...q.s) > 0.72 && Math.max(...q.s) < 0.92;
      sold++; combo++;
      const [x, y] = spot(i);
      floats.add(nice ? '完美！' : '好吃', x, y - 40, nice ? '#FFCF33' : '#fff', nice ? 38 : 30);
      ctx.audio.coin(Math.min(12, combo)); ctx.fx.sparkle(x, y, nice ? 7 : 3, 50);
      if (nice && !free) left = Math.min(time, left + 0.8);
      list[i] = fresh(0.5);
      ctx.setProgress(sold / goal);
      if (free) ctx.score(sold);
      if (sold >= goal) { over = true; ctx.finish(`賣了 ${sold} 條，香到隔壁攤都來買。`); }
      return;
    }
    q.up = 1 - q.up; q.flip = 1;
    ctx.audio.hit({ f: 3200, q: 0.8, t: 0.25, gain: 0.4 });
  }
  return {
    timed: true,
    css: 'pointer',
    down(p) { if (over) return; const i = list.map((_, k) => [Math.max(Math.abs(spot(k)[0] - p.x) / 95, Math.abs(spot(k)[1] - p.y) / 105), k]).sort((a, b) => a[0] - b[0])[0]; if (i[0] <= 1) tapAt(i[1]); },
    bot() {
      if (over || quiet-- > 0) return null;
      const need = list.map((q, i) => { const d = q.s[1 - q.up]; if (q.wait > 0 || q.flip) return [-1, i]; if (q.s.every((k) => k >= DONE + 0.04)) return [d + 1, i]; return [d >= 0.68 && q.s[q.up] < DONE + 0.04 ? d : -1, i]; }).sort((a, b) => b[0] - a[0])[0];
      if (need[0] < 0) return null;
      quiet = 14;
      return { tap: spot(need[1]) };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      left -= dt;
      if (left <= 0) { over = true; ctx.fail(`收攤時間到了，還差 ${goal - sold} 條。`); return; }
      if (lv > 2 || free) { flare.t -= dt; if (flare.t <= 0) flare = flare.on ? { c: flare.c, t: r.range(3.5, 6), on: 0 } : { c: r.int(0, cols - 1), t: 3, on: 1 }; }
      let sizzle = 0;
      list.forEach((q, i) => {
        if (q.wait > 0) { q.wait -= dt; return; }
        q.flip = Math.max(0, q.flip - dt * 5);
        const side = 1 - q.up; // 朝下的那面在烤
        q.s[side] += dt * pace() * heat(i) * (flare.on && flare.c === i % cols ? 1.8 : 1);
        sizzle++;
        const k = q.s[side];
        if (k > DONE && Math.random() < 0.12) { const [x, y] = spot(i); ctx.fx.add({ x: x + r.range(-50, 50), y: y - 20, vy: -70, vx: r.range(-10, 10), r: 9 + k * 6, life: 0.9, color: k > 0.86 ? 'rgba(40,34,32,.75)' : 'rgba(255,255,255,.6)' }); }
        if (k >= BURN) lose(q, i);
      });
      ctx.audio.loop('foam', 0.12 + (sizzle / n) * 0.2);
    },
    draw(g) {
      g.drawImage(ctx.img('sausage/bg.svg'), 0, 0, W, H);
      if (flare.on) { const [x] = spot(flare.c); g.globalAlpha = 0.75; for (let k = 0; k < 7; k++) { const y = 170 + k * 62; const z = 26 + Math.sin(clock * 14 + k * 2) * 9; for (const [c, m] of [['#E8533F', 1.5], ['#FFCF33', 0.8]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - z * m, y + 16); g.quadraticCurveTo(x - z * m * 0.6, y - z, x + Math.sin(clock * 10 + k) * 10, y - z * 1.8 * m); g.quadraticCurveTo(x + z * m * 0.6, y - z, x + z * m, y + 16); g.fill(); } } g.globalAlpha = 1; }
      const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], clamp(k)))).join()})`;
      const tone = (k) => (k < DONE ? mix([244, 160, 160], [226, 120, 60], k / DONE) : k < 0.86 ? mix([226, 120, 60], [176, 74, 36], (k - DONE) / 0.26) : mix([176, 74, 36], [58, 40, 34], (k - 0.86) / 0.14));
      list.forEach((q, i) => {
        if (q.wait > 0.35) return;
        const [x, y] = spot(i);
        const drop = Math.max(0, q.wait) * 200;
        const jump = Math.sin(q.flip * Math.PI) * 46;
        const face = q.flip > 0.5 ? 1 - q.up : q.up;
        const k = q.s[face];
        const len = Math.min(82, 330 / cols);
        shadow(g, x, y + 28, len, 13);
        g.save(); g.translate(x, y - jump - drop); g.rotate(-0.35 + q.a); g.scale(1, q.flip ? Math.max(0.35, Math.abs(Math.cos(q.flip * Math.PI))) : 1);
        g.lineCap = 'round';
        const body = (c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-len + 22, 6); g.quadraticCurveTo(0, -14, len - 22, 6); g.stroke(); };
        body(INK, 60); body(tone(k), 50);
        g.globalAlpha = 0.35; g.translate(0, -12); body('#fff', 7); g.translate(0, 12); g.globalAlpha = 1;
        if (k > 0.3) { g.strokeStyle = `rgba(70,34,22,${clamp((k - 0.3) * 1.4)})`; g.lineWidth = 6; for (const d of [-0.5, -0.1, 0.3]) { g.beginPath(); g.moveTo(len * d - 8, 14); g.lineTo(len * d + 12, -18); g.stroke(); } }
        if (q.s.every((v) => v >= DONE) && !q.flip) { g.strokeStyle = '#FFCF33'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, len + 12, 44 + Math.sin(clock * 8) * 3, 0, 0, TAU); g.stroke(); }
        g.restore();
      });
      if (!free) { timeBar(g, 300, 20, 360, left, time); plate(g, 780, 12, 166, 44, `${sold} / ${goal} 條`, { size: 23 }); } else plate(g, 780, 12, 166, 44, `賣了 ${sold} 條`, { size: 23 });
      hearts(g, 40, 36, 3 - burnt, 3);
      floats.draw(g);
    },
  };
}
