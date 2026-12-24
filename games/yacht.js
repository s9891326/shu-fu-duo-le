import { backdrop, Button } from '../js/core/kit.js';
import { die } from '../js/core/dice.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { rampInt } from '../js/core/util.js';

const NAME = ['一點', '兩點', '三點', '四點', '五點', '六點', '全部加總', '四顆一樣', '葫蘆', '小順', '大順', '快艇'];
const NOTE = ['', '', '', '', '', '', '五顆點數相加', '點數相加', '三加二，點數相加', '連續四顆，15', '連續五顆，30', '五顆一樣，50'];
const EVEN = [2.1, 4.8, 8, 11.6, 15.2, 19, 22, 14, 15, 11, 16, 12]; // 每一格平均能拿多少，給提示用
const sum = (d) => d.reduce((a, b) => a + b, 0);
function points(d, k) {
  if (k < 6) return d.filter((v) => v === k + 1).length * (k + 1);
  const n = [1, 2, 3, 4, 5, 6].map((v) => d.filter((o) => o === v).length);
  const top = Math.max(...n);
  const run = n.map((c) => (c ? 1 : 0)).join('');
  if (k === 6) return sum(d);
  if (k === 7) return top >= 4 ? sum(d) : 0;
  if (k === 8) return (top === 3 && n.includes(2)) || top === 5 ? sum(d) : 0;
  if (k === 9) return run.includes('1111') ? 15 : 0;
  if (k === 10) return run.includes('11111') ? 30 : 0;
  return top === 5 ? 50 : 0;
}
const [TX, TY, RH] = [520, 66, 48];
export const needs = () => ({});

export default function yacht(ctx) {
  const r = ctx.rand;
  const goal = rampInt(ctx.level, 115, 165);
  const floats = new Floats();
  const roll = new Button(130, 560, 240, 84, '擲骰子');
  let dice = [1, 2, 3, 4, 5];
  let keep = [false, false, false, false, false];
  let left = 3;
  let spin = [0, 0, 0, 0, 0];
  const card = Array(12).fill(null);
  let tip = null;
  let over = false;
  let calm = 0;
  const upper = () => card.slice(0, 6).reduce((a, b) => a + (b || 0), 0);
  const total = () => card.reduce((a, b) => a + (b || 0), 0) + (upper() >= 63 ? 35 : 0);
  ctx.say(`擲三次，點骰子把要留的留下來，再選右邊一格填分數。十二格填完要有 ${goal} 分。`);
  const spot = (i) => [[105, 200], [250, 200], [395, 200], [178, 345], [323, 345]][i];
  // 這把骰子最划算的一格：拿到的分數減掉那格平均的分數
  const memo = new Map();
  function worth(d) {
    const key = id(d);
    if (memo.has(key)) return memo.get(key);
    let best = [-Infinity, 0];
    for (let k = 0; k < 12; k++) { if (card[k] !== null) continue; const p = points(d, k); const v = p - EVEN[k] + (k < 6 ? (p - (k + 1) * 3) * 0.35 : 0); if (v > best[0]) best = [v, k]; }
    memo.set(key, best);
    return best;
  }
  // 還能擲幾次的期望值：手上留幾顆，剩下的每一種點數平均起來
  let tables = {};
  const id = (d) => [...d].sort().join('');
  function mean(kept, n) {
    const t = (tables[n] ||= new Map());
    const k = id(kept);
    if (!t.has(k)) { let v = 0; if (kept.length === 5) v = n === 1 ? worth(kept)[0] : Math.max(worth(kept)[0], stay(kept, n - 1)[0]); else for (let q = 1; q <= 6; q++) v += mean([...kept, q], n) / 6; t.set(k, v); }
    return t.get(k);
  }
  function stay(d, n) { let best = [-Infinity, null]; for (let m = 0; m < 31; m++) { const v = mean(d.filter((_, i) => m & (1 << i)), n); if (v > best[0]) best = [v, d.map((_, i) => Boolean(m & (1 << i)))]; } return best; }
  function advise() { // 要留哪幾顆，或填哪一格
    if (left === 3) return { roll: true };
    const now = worth(dice);
    if (left) { const [v, k] = stay(dice, left); if (v > now[0] + 0.05) return { keep: k }; }
    return { cell: now[1] };
  }
  function toss() {
    if (!left || over || calm > 0) return;
    left--; tip = null;
    dice = dice.map((v, i) => (keep[i] && left < 2 ? v : r.int(1, 6)));
    spin = keep.map((k, i) => (k && left < 2 ? 0 : 0.5 + i * 0.07));
    calm = 0.85;
    ctx.audio.chip(); ctx.audio.hit({ f: 1500, q: 2, t: 0.12, gain: 0.5 });
  }
  function fill(k) {
    if (card[k] !== null || left === 3 || calm > 0 || over) return;
    const was = upper();
    card[k] = points(dice, k);
    const [x, y] = [TX + 210, TY + k * RH + 22];
    floats.add(card[k] ? `+${card[k]}` : '0', x + 110, y, card[k] ? '#FFCF33' : '#fff', 34);
    if (card[k]) ctx.audio.coin(Math.min(12, card[k] / 4)); else ctx.audio.thud();
    if (k === 11 && card[k]) { ctx.audio.boom(); ctx.fx.sparkle(480, 300, 30, 200); }
    if (was < 63 && upper() >= 63) { floats.add('上半滿 63，加 35！', 480, 340, '#8FE06B', 40); ctx.audio.good(); }
    memo.clear(); tables = {};
    left = 3; keep = keep.map(() => false); tip = null;
    ctx.setProgress(total() / goal);
    if (card.some((v) => v === null)) return;
    over = true;
    if (total() >= goal) ctx.finish(`十二格填完，拿了 ${total()} 分。`); else ctx.fail(`${total()} 分，還差 ${goal - total()} 分。`);
  }
  return {
    css: 'pointer',
    keys: ['Space'],
    key: toss,
    down(p) {
      if (over || calm > 0) return;
      if (roll.hit(p)) { toss(); return; }
      if (left < 3) for (let i = 0; i < 5; i++) { const [x, y] = spot(i); if (Math.abs(p.x - x) < 62 && Math.abs(p.y - y) < 62) { keep[i] = !keep[i]; tip = null; ctx.audio.click(); return; } }
      const k = Math.floor((p.y - TY) / RH);
      if (p.x > TX && k >= 0 && k < 12) { if (left === 3) ctx.say('先擲骰子，再選要填哪一格。'); else fill(k); }
    },
    hint() { if (over || calm > 0) return; tip = advise(); ctx.say(tip.roll ? '先擲骰子。' : tip.keep ? '留下亮起來的骰子再擲一次。' : `填「${NAME[tip.cell]}」這一格。`); },
    bot() {
      if (over || calm > 0) return null;
      const a = advise();
      if (a.keep) { const i = a.keep.findIndex((v, k) => v !== keep[k]); if (i >= 0) return { tap: spot(i) }; }
      if (a.cell !== undefined) return { tap: [TX + 120, TY + a.cell * RH + 22] };
      return { tap: [250, 600] };
    },
    update(dt) { calm = Math.max(0, calm - dt); spin = spin.map((t) => Math.max(0, t - dt)); floats.update(dt); },
    draw(g) {
      backdrop(g, '#2C6FA6', 'rgba(255,255,255,.06)');
      g.fillStyle = '#1F7A55'; g.strokeStyle = '#12343B'; g.lineWidth = 7; g.beginPath(); g.roundRect(24, 104, 452, 336, 40); g.fill(); g.stroke();
      const fresh = left === 3;
      for (let i = 0; i < 5; i++) { const [x, y] = spot(i); g.globalAlpha = fresh ? 0.45 : 1; die(g, dice[i], x, y, 100, { t: spin[i], on: keep[i], tip: Boolean(tip?.keep?.[i]) }); g.globalAlpha = 1; if (keep[i]) plate(g, x - 32, y + 54, 64, 28, '留', { size: 18, fill: '#FFCF33' }); }
      roll.label = fresh ? '擲骰子' : left ? `再擲（剩 ${left} 次）` : '選一格填分';
      roll.draw(g, { on: left > 0, off: !left, fill: tip?.roll ? '#8FE06B' : left ? '#FFCF33' : '#fff' });
      text(g, fresh ? '擲出五顆骰子' : left ? '點骰子可以留下來' : '右邊選一格', 250, 484, { size: 24 });
      for (let k = 0; k < 12; k++) {
        const y = TY + k * RH;
        const used = card[k] !== null;
        const v = used ? card[k] : fresh || calm > 0 ? null : points(dice, k);
        g.fillStyle = used ? '#C9D4DA' : tip?.cell === k ? '#8FE06B' : v ? '#FFF3C4' : '#fff';
        g.strokeStyle = '#12343B'; g.lineWidth = 3; g.beginPath(); g.roundRect(TX, y, 420, RH - 6, 9); g.fill(); g.stroke();
        text(g, NAME[k], TX + 16, y + 22, { size: 23, align: 'left', fill: '#12343B', line: 0 });
        if (NOTE[k]) text(g, NOTE[k], TX + 128, y + 22, { size: 16, align: 'left', fill: '#5B7480', line: 0 });
        if (v !== null) text(g, `${v}`, TX + 388, y + 22, { size: 25, fill: used ? '#12343B' : '#B9802A', line: 0 });
      }
      const u = upper();
      plate(g, TX, TY + 12 * RH + 4, 420, 40, u >= 63 ? '上面六格滿 63，已加 35 分' : `上面六格 ${u} / 63，滿了加 35 分`, { size: 19, fill: u >= 63 ? '#8FE06B' : '#fff' });
      plate(g, 24, 28, 220, 50, `${total()} / ${goal} 分`, { size: 27, fill: '#FFCF33' });
      plate(g, 330, 32, 146, 42, `第 ${Math.min(12, card.filter((v) => v !== null).length + 1)} / 12 回`, { size: 20 });
      floats.draw(g);
    },
  };
}
