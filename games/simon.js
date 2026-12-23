import { INK } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { ramp, TAU, W, H } from '../js/core/util.js';

// [幾個燈, 要記到幾個]
const LEVELS = [[4, 7], [4, 8], [4, 9], [5, 9], [5, 10], [5, 11], [6, 11], [6, 12], [6, 13], [6, 15]];
const PAINT = ['#E8533F', '#FFCF33', '#6CBF4B', '#5CC3E8', '#B497D6', '#FF9F4A'];
const NOTES = [392, 494, 587, 659, 784, 880];
export const needs = () => ({ assets: ['simon/bg.svg'] });

export default function simon(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  const [n, goal] = free ? [4, Infinity] : LEVELS[ctx.level];
  const pace = () => (free ? Math.max(0.26, 0.56 - seq.length * 0.015) : ramp(ctx.level, 0.62, 0.34));
  const seq = [r.int(0, n - 1), r.int(0, n - 1), r.int(0, n - 1)];
  const lit = Array(n).fill(0);
  let mode = 'show';
  let t = -0.8;
  let at = 0;
  let lives = 2;
  let over = false;
  const C = [480, 370];
  const mid = (i, k = 200) => { const a = -Math.PI / 2 + ((i + 0.5) / n) * TAU; return [C[0] + Math.cos(a) * k, C[1] + Math.sin(a) * k]; };
  ctx.say(`看燈亮的順序，照著按一次。${free ? '每次多一個，看能記到幾個' : `記到 ${goal} 個就過關`}。`);
  const flash = (i, len = 0.2) => { lit[i] = 1; ctx.audio.tone({ f: NOTES[i], t: len + 0.1, gain: 0.28, type: 'triangle' }); };
  function press(i) {
    if (mode !== 'ask' || over || i < 0) return;
    if (i !== seq[at]) {
      ctx.audio.hurt();
      lives--;
      if (!lives) { over = true; mode = 'end'; ctx.fail(free ? '順序記亂了。' : `記到第 ${seq.length - 1} 個，目標是 ${goal} 個。`); return; }
      ctx.say('按錯了，再看一次，只剩一次機會。');
      mode = 'show';
      at = 0;
      t = -0.9;
      return;
    }
    flash(i);
    at++;
    if (at < seq.length) return;
    ctx.setProgress(seq.length / goal);
    if (free) ctx.score(seq.length);
    if (seq.length >= goal) { over = true; mode = 'end'; ctx.finish(`${goal} 個全部記對。`); return; }
    seq.push(r.int(0, n - 1));
    mode = 'show';
    at = 0;
    t = -0.8;
  }
  return {
    timed: true,
    css: 'pointer',
    keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'],
    key(c) { const i = Number(c[5]) - 1; if (i < n) press(i); },
    down(p) {
      const [dx, dy] = [p.x - C[0], p.y - C[1]];
      const d = Math.hypot(dx, dy);
      if (d < 95 || d > 320) return;
      press(Math.floor((((Math.atan2(dy, dx) + Math.PI / 2 + TAU) % TAU) / TAU) * n));
    },
    bot() { return mode === 'ask' && lit.every((v) => v < 0.3) ? { tap: mid(seq[at]) } : null; },
    update(dt) {
      lit.forEach((v, i) => { lit[i] = Math.max(0, v - dt / 0.32); });
      if (mode !== 'show') return;
      t += dt;
      const beat = pace();
      if (t < at * beat) return;
      if (at < seq.length) { flash(seq[at], beat * 0.5); at++; } else { mode = 'ask'; at = 0; }
    },
    draw(g) {
      g.drawImage(ctx.img('simon/bg.svg'), 0, 0, W, H);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i / n) * TAU + 0.03;
        const b = a + TAU / n - 0.06;
        const [x, y] = [C[0], C[1]];
        g.beginPath();
        g.arc(x, y, 300 + lit[i] * 12, a, b);
        g.arc(x, y, 115, b - 0.02, a + 0.02, true);
        g.closePath();
        g.fillStyle = PAINT[i];
        g.fill();
        g.fillStyle = lit[i] ? `rgba(255,255,255,${lit[i] * 0.7})` : 'rgba(18,52,59,.35)';
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 8;
        g.stroke();
      }
      g.beginPath();
      g.arc(...C, 92, 0, TAU);
      g.fillStyle = '#FFF3D1';
      g.fill();
      g.stroke();
      text(g, mode === 'ask' ? '換你' : '看好', C[0], C[1] - 18, { size: 38, fill: INK, line: null });
      text(g, `${mode === 'ask' ? at : 0} / ${seq.length}`, C[0], C[1] + 28, { size: 30, fill: '#6B7A80', line: null });
      plate(g, 24, 16, 180, 48, free ? `第 ${seq.length} 個` : `目標 ${goal} 個`);
      plate(g, 756, 16, 180, 48, `還能錯 ${lives - 1} 次`, { size: 23 });
    },
  };
}
