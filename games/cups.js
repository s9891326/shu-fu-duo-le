import { disc } from '../js/core/kit.js';
import { Floats, hearts, plate, shadow } from '../js/core/hud.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

const CUPS = [3, 3, 3, 4, 4, 4, 5, 5, 5, 5];
export const needs = () => ({ assets: ['cups/bg.svg', 'cups/fox.svg', 'cups/cup.svg'] });
const Y = 610;

export default function cups(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 3, 7);
  const floats = new Floats();
  let round = 0;
  let lives = 3;
  let n;
  let cups_; // 每個杯子：在第幾個位置
  let ball; // 哪個杯子有球
  let phase = 'show'; // show 給你看、mix 換位置、pick 選、open 掀開
  let t = 0;
  let swaps = []; // 正在換的 [a, b, 高低]
  let left = 0;
  let pickd = null;
  let clock = 0;
  let over = false;
  const slotX = (k) => 480 + (k - (n - 1) / 2) * Math.min(230, 820 / n);
  const pace = () => (free ? Math.max(0.15, 0.52 - round * 0.022) : ramp(lv, 0.52, 0.2) * (1 - round * 0.03));
  function next() {
    n = free ? Math.min(5, 3 + Math.floor(round / 5)) : CUPS[lv];
    cups_ = Array.from({ length: n }, (_, i) => i);
    ball = r.int(0, n - 1);
    phase = 'show'; t = 0; swaps = []; pickd = null;
    left = free ? 6 + round : rampInt(lv, 7, 17) + round;
    ctx.say('看清楚，球在這個杯子裡。');
  }
  next();
  function mix() {
    const order = r.shuffle([...Array(n).keys()]);
    swaps = [[order[0], order[1], r.pick([1, -1])]];
    // 杯子多的時候，兩對一起換
    if (n > 3 && r() < (free ? 0.4 : ramp(lv, 0, 0.8))) swaps.push([order[2], order[3], r.pick([1, -1])]);
    t = 0;
    ctx.audio.hit({ f: 1500, q: 1, t: 0.08, gain: 0.3 });
  }
  const at = (i) => {
    const s = phase === 'mix' && swaps.find((q) => q[0] === i || q[1] === i);
    if (!s) return [slotX(cups_[i]), Y, 0];
    const k = clamp(t / pace());
    const e = k * k * (3 - 2 * k);
    const [a, b] = [slotX(cups_[i]), slotX(cups_[s[0] === i ? s[1] : s[0]])];
    const up = Math.sin(e * Math.PI) * 58 * (s[0] === i ? 1 : -1) * s[2];
    return [a + (b - a) * e, Y + up, up];
  };
  return {
    timed: true,
    css: 'pointer',
    down(p) {
      if (phase !== 'pick' || over) return;
      const i = [...Array(n).keys()].find((k) => Math.abs(at(k)[0] - p.x) < 82 && p.y > 420 && p.y < 660);
      if (i === undefined) return;
      pickd = i; phase = 'open'; t = 0;
      ctx.audio.whoosh();
    },
    // 無限模式玩久了會看錯，測試才有結束的時候
    bot() { if (phase !== 'pick' || over || t < 0.2) return null; const miss = free && round > 24; return { tap: [slotX(cups_[miss ? (ball + 1) % n : ball]), 560] }; },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (over) { t += dt; return; }
      t += dt;
      if (phase === 'show' && t > (free ? 1.3 : 1.7)) { phase = 'mix'; mix(); ctx.say('開始換了，眼睛跟緊。'); } else if (phase === 'mix' && t >= pace()) {
        for (const [a, b] of swaps) [cups_[a], cups_[b]] = [cups_[b], cups_[a]];
        if (--left <= 0) { phase = 'pick'; swaps = []; t = 0; ctx.say('球在哪個杯子？點一下。'); } else mix();
      } else if (phase === 'open' && t > 0.35 && t - dt <= 0.35) {
        const ok = pickd === ball;
        const [x] = at(ball);
        if (ok) { round++; ctx.audio.coin(round); ctx.fx.sparkle(x, Y - 20, 10, 70); floats.add('猜對了！', at(pickd)[0], 380, '#FFCF33', 46); ctx.setProgress(round / goal); if (free) ctx.score(round); } else { lives--; ctx.audio.hurt(); floats.add('在那邊', x, 380, '#fff', 40); }
      } else if (phase === 'open' && t > 1.7) {
        if (round >= goal) { over = true; ctx.finish('狐狸的手再快，也快不過你的眼睛。'); return; }
        if (!lives) { over = true; ctx.fail(free ? '眼睛花了。' : `看丟三次了，還差 ${goal - round} 回。`); return; }
        next();
      }
    },
    draw(g) {
      g.drawImage(ctx.img('cups/bg.svg'), 0, 0, W, H);
      const busy = phase === 'mix';
      g.save(); g.translate(480 + (busy ? Math.sin(clock * 9) * 10 : 0), 440); g.rotate(busy ? Math.sin(clock * 9) * 0.03 : 0); g.drawImage(ctx.img('cups/fox.svg'), -140, -270, 280, 280); g.restore();
      const lift = (i) => { if (phase === 'show') return i === ball ? Math.sin(clamp((t - 0.15) / 1.35) * Math.PI) ** 0.5 * 120 : 0; if (phase === 'open' || over) { const up = clamp((t - 0.1) * 5) * 130; return i === pickd || (i === ball && t > 0.35) || over ? up : 0; } return 0; };
      const order = [...Array(n).keys()].sort((a, b) => at(a)[1] - at(b)[1]);
      for (const i of order) {
        const [x, y] = at(i);
        const up = lift(i) || 0;
        const z = 1 + (y - Y) / 700;
        shadow(g, x, y + 8, 70 * z, 16);
        if (i === ball && up > 1) disc(g, x, y - 22, 27, '#E8533F');
        g.drawImage(ctx.img('cups/cup.svg'), x - 72 * z, y - 160 * z - up, 144 * z, 163 * z);
      }
      if (!free) plate(g, 780, 14, 166, 44, `${round} / ${goal} 回`, { size: 23 }); else plate(g, 780, 14, 166, 44, `連看 ${round} 回`, { size: 23 });
      hearts(g, 40, 36, lives, 3);
      floats.draw(g);
    },
  };
}
