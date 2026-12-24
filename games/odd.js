import { backdrop } from '../js/core/kit.js';
import { bar, Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, ramp, rampInt } from '../js/core/util.js';

const [BX, BY, BS] = [190, 92, 580];
export const needs = () => ({});

export default function odd(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 12, 24);
  const floats = new Floats();
  let done = 0;
  let lives = 3;
  let n;
  let base;
  let diff;
  let at;
  let left;
  let max;
  let pop = 0;
  let show = 0; // 答錯或答對後停一下，讓人看清楚
  let wrong = -1;
  let over = false;
  let wait = 0;
  let tip = 0;
  const css = ([h, s, l]) => `hsl(${h} ${s}% ${l}%)`;
  function deal() {
    const k = free ? Math.min(14, done / 4) : lv + (done / goal) * 3;
    n = Math.min(9, 4 + Math.floor(k / 2.2));
    at = r.int(0, n * n - 1);
    base = [r.int(0, 359), r.int(48, 78), r.int(44, 64)];
    // 有時差在深淺，有時差在顏色
    const d = Math.max(2.6, ramp(Math.min(9, k), 9, 3.6) - Math.max(0, k - 9) * 0.25);
    diff = r() < 0.7 || k < 1 ? [base[0], base[1], base[2] + d * r.pick([1, -1])] : [base[0] + d * 2.6 * r.pick([1, -1]), base[1], base[2]];
    max = left = Math.max(3.2, ramp(Math.min(9, k), 9, 6.5) - Math.max(0, k - 9) * 0.5);
    pop = 0; wrong = -1; wait = 22; tip = 0;
  }
  deal();
  ctx.say('有一塊的顏色跟別人不一樣，時間到之前找出來！');
  function miss(text) {
    lives--; show = 1.1; ctx.audio.wrong(); floats.add(text, 480, 380, '#FF9A8A', 44);
    if (!lives) { over = true; ctx.fail(free ? '機會用完了。' : `機會用完了，還差 ${goal - done} 題。`); }
  }
  const cell = (i) => { const s = BS / n; return [BX + (i % n) * s, BY + Math.floor(i / n) * s, s]; };
  return {
    timed: true,
    css: 'pointer',
    down(p) {
      if (over || show) return;
      const s = BS / n;
      const [c, q] = [Math.floor((p.x - BX) / s), Math.floor((p.y - BY) / s)];
      if (c < 0 || q < 0 || c >= n || q >= n) return;
      const i = q * n + c;
      if (i !== at) { wrong = i; miss('不是這塊'); return; }
      done++;
      const quick = left / max;
      ctx.audio.coin(done % 12); ctx.fx.sparkle(p.x, p.y, 10, 60);
      floats.add(quick > 0.75 ? '好眼力！' : '找到了', p.x, p.y - 30, '#FFCF33', 34);
      if (free) ctx.score(done);
      ctx.setProgress(done / goal);
      if (done >= goal) { over = true; ctx.finish(lives === 3 ? '全部一眼看穿。' : `${goal} 題都找到了。`); return; }
      deal();
    },
    hint() { if (over || show) return; tip = 1.4; ctx.say('在發亮的這一排。'); },
    bot() { if (over || show || wait-- > 0) return null; const [x, y, s] = cell(at); return { tap: [x + s / 2, y + s / 2] }; },
    update(dt) {
      floats.update(dt);
      pop = Math.min(1, pop + dt * 5);
      tip = Math.max(0, tip - dt);
      if (over) return;
      if (show) { show = Math.max(0, show - dt); if (!show) deal(); return; }
      left -= dt;
      if (left <= 0) miss('時間到');
    },
    draw(g) {
      backdrop(g, '#F4F1EA', 'rgba(18,52,59,.04)');
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(BX - 12, BY - 12, BS + 24, BS + 24, 26); g.fill(); g.strokeStyle = '#12343B'; g.lineWidth = 5; g.stroke();
      for (let i = 0; i < n * n; i++) {
        const [x, y, s] = cell(i);
        const z = 3 + (1 - pop) * s * 0.25;
        g.fillStyle = css(i === at ? diff : base);
        g.beginPath(); g.roundRect(x + z, y + z, s - z * 2, s - z * 2, Math.min(14, s * 0.18)); g.fill();
        if (show && i === at) { g.strokeStyle = '#12343B'; g.lineWidth = 7; g.stroke(); }
        if (show && i === wrong) { g.strokeStyle = '#E8533F'; g.lineWidth = 6; g.stroke(); }
      }
      if (tip) { const s = BS / n; g.strokeStyle = '#FFCF33'; g.lineWidth = 8; g.beginPath(); g.roundRect(BX - 2, BY + Math.floor(at / n) * s, BS + 4, s, 16); g.stroke(); }
      hearts(g, 40, 40, lives, 3);
      bar(g, 250, 28, 460, 28, clamp(left / max), left < 2.5 ? '#E8533F' : '#6CBF4B');
      plate(g, 800, 18, 146, 46, free ? `${done} 題` : `${done} / ${goal}`, { size: 24 });
      floats.draw(g);
    },
  };
}
