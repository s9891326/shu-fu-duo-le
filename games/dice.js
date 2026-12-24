import { backdrop, Button, INK } from '../js/core/kit.js';
import { bestKeep, die } from '../js/core/dice.js';
import { Floats, hearts, plate, text } from '../js/core/hud.js';
import { TAU } from '../js/core/util.js';

// [要贏幾次, 你能重擲幾次, 老闆能重擲幾次]
const LEVELS = [[3, 3, 0], [4, 3, 0], [4, 2, 0], [4, 3, 1], [5, 3, 1], [5, 2, 0], [5, 3, 1], [6, 3, 1], [6, 3, 1], [7, 3, 1]];
// 幾點：一對加另外兩顆；兩對比大的那對；四顆一樣最大；沒有對子或三顆一樣是 0
export function points(d) {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const q of d) c[q]++;
  if (c.includes(4)) return 20 + c.indexOf(4);
  const pairs = [1, 2, 3, 4, 5, 6].filter((q) => c[q] === 2);
  if (!pairs.length) return 0;
  if (pairs.length === 2) return pairs[1] * 2;
  return d.reduce((a, b) => a + b, 0) - pairs[0] * 2;
}
const call = (v) => (v > 20 ? '豹子！' : v === 12 ? '十八啦！' : v === 3 ? '才三點' : v ? `${v} 點` : '沒有點');
export const needs = () => ({ assets: ['cups/fox.svg'] });

export default function dice(ctx) {
  const r = ctx.rand;
  const { free } = ctx;
  const [goal, tries, bossTries] = free ? [Infinity, 3, 0] : LEVELS[ctx.level];
  const floats = new Floats();
  const roll = () => r.int(1, 6);
  let boss = [];
  let mine = [];
  let keep = [false, false, false, false];
  let spin = [0, 0, 0, 0];
  let bossSpin = 0;
  let left = 0;
  let won = 0;
  let lives = free ? 3 : 4;
  let phase = 'boss';
  let t = 0;
  let tip = null;
  let think = 0;
  let over = false;
  const go = new Button(250, 628, 220, 72, '再擲');
  const stay = new Button(490, 628, 220, 72, '就這樣');
  const spot = (i) => [318 + i * 108, 470 + (i % 2) * 34];
  const fox = (i) => [560 + i * 88, 118 + (i % 2) * 14];
  function start() {
    boss = Array.from({ length: 4 }, roll);
    // 老闆的手氣：難的關卡他也會重擲；無限模式愈後面愈常重擲
    const more = free ? (r() < won / 26 ? (won > 26 ? 2 : 1) : 0) : bossTries;
    for (let k = 0; k < more; k++) if (points(boss) < 8) { const [, q] = bestKeep(boss, points); boss = boss.map((d, i) => (q[i] ? d : roll())); }
    if (!points(boss)) { while (!points(boss)) boss = boss.map(roll); }
    mine = []; keep = keep.map(() => false); left = tries; phase = 'boss'; bossSpin = 1; t = 0; tip = null;
    ctx.say('老闆先擲。');
    ctx.audio.hit({ f: 1800, q: 3, t: 0.3, gain: 0.5 });
  }
  function throwDice() {
    const first = !mine.length;
    mine = Array.from({ length: 4 }, (_, i) => (keep[i] && !first ? mine[i] : roll()));
    spin = spin.map((_, i) => (keep[i] && !first ? 0 : 0.8 + i * 0.08));
    if (!first) left--;
    keep = keep.map(() => false);
    tip = null; phase = 'roll';
    for (let k = 0; k < 7; k++) ctx.audio.hit({ f: 2200 + k * 170, q: 6, t: 0.04, gain: 0.5, delay: k * 0.09 });
  }
  start();
  function judge() {
    const [a, b] = [points(mine), points(boss)];
    phase = 'end'; t = 0;
    if (a > b) { won++; ctx.audio.coin(won * 2); ctx.fx.sparkle(480, 480, 12, 220); floats.add(a === 12 ? '十八啦！' : '贏了！', 480, 330, '#FFCF33', 64); ctx.setProgress(won / goal); if (free) ctx.score(won); } else if (a < b) { lives--; ctx.audio.hurt(); floats.add('老闆贏', 480, 330, '#FF9A8A', 54); } else floats.add('平手', 480, 330, '#fff', 54);
  }
  const chance = (d) => { const b = points(boss); const a = points(d); return a > b ? 1 : a === b ? 0.4 : 0; };
  const wants = () => { const [v, q] = bestKeep(mine, chance); return left && v > chance(mine) + 1e-4 ? q : null; };
  return {
    css: 'pointer',
    down(p) {
      if (over || phase !== 'pick') return;
      if (go.hit(p)) { if (!left) return; if (keep.every(Boolean)) { ctx.say('四顆都留著，沒有骰子可以擲。'); return; } throwDice(); return; }
      if (stay.hit(p)) { judge(); return; }
      const i = mine.findIndex((_, k) => Math.hypot(p.x - spot(k)[0], p.y - spot(k)[1]) < 58);
      if (i >= 0) { keep[i] = !keep[i]; ctx.audio.click(); }
    },
    hint() { if (over || phase !== 'pick') return; const q = wants(); tip = q || 'stay'; ctx.say(q ? '留下紅框的，其他重擲。' : '這樣就夠好了，不用再擲。'); },
    bot() {
      if (over || phase !== 'pick' || think-- > 0) return null;
      think = 3;
      const q = wants();
      if (!q) return { tap: stay.mid };
      const i = q.findIndex((k, j) => k !== keep[j]);
      return { tap: i < 0 ? go.mid : spot(i) };
    },
    update(dt) {
      floats.update(dt);
      t += dt;
      bossSpin = Math.max(0, bossSpin - dt);
      spin = spin.map((q) => Math.max(0, q - dt));
      if (over) return;
      if (phase === 'boss' && t > 1.7) throwDice();
      if (phase === 'roll' && spin.every((q) => !q)) { phase = 'pick'; ctx.say(left ? `你是${call(points(mine)).replace('！', '')}。點骰子留下來，其他重擲，還能擲 ${left} 次。` : `你是${call(points(mine)).replace('！', '')}，不能再擲了。`); if (!left) judge(); }
      if (phase === 'end' && t > 1.6) {
        if (won >= goal) { over = true; ctx.finish(`贏了 ${won} 次，香腸拿不完。`); } else if (!lives) { over = true; ctx.fail(free ? '手氣用完了。' : `輸了四次，還差 ${goal - won} 條香腸。`); } else start();
      }
    },
    draw(g) {
      backdrop(g, '#7A2E3A', 'rgba(255,207,51,.09)', 70);
      g.fillStyle = '#5A1F2A'; g.fillRect(0, 0, 960, 210); g.fillStyle = INK; g.fillRect(0, 206, 960, 6);
      g.drawImage(ctx.img('cups/fox.svg'), 250, 6, 200, 200);
      boss.forEach((v, i) => die(g, v, ...fox(i), 66, { t: bossSpin, a: (i - 1.5) * 0.12 }));
      if (!bossSpin) plate(g, 590, 162, 210, 42, `老闆 ${call(points(boss))}`, { size: 22 });
      // 大碗公
      for (const [rx, ry, c] of [[330, 172, INK], [324, 166, '#F4FAFA'], [292, 142, '#C9DADB'], [284, 134, '#E9F2F3']]) { g.fillStyle = c; g.beginPath(); g.ellipse(480, 440, rx, ry, 0, 0, TAU); g.fill(); }
      g.strokeStyle = '#2E8FD0'; g.lineWidth = 6; g.beginPath(); g.ellipse(480, 440, 307, 154, 0, 0, TAU); g.stroke();
      mine.forEach((v, i) => die(g, v, spot(i)[0], spot(i)[1] - 26, 88, { t: spin[i], on: keep[i], tip: Array.isArray(tip) && tip[i], a: (i - 1.5) * 0.13 }));
      if (mine.length && phase !== 'roll') plate(g, 375, 556, 210, 46, `你 ${call(points(mine))}`, { size: 25, fill: '#FFCF33' });
      if (phase === 'pick') { go.draw(g, { off: !left, on: left > 0 && keep.some(Boolean) }); stay.draw(g, { on: tip === 'stay' }); text(g, `還能擲 ${left} 次`, 120, 664, { size: 26 }); }
      hearts(g, 40, 36, lives, free ? 3 : 4);
      plate(g, 14, 68, 190, 44, free ? `贏 ${won} 次` : `香腸 ${won} / ${goal}`, { size: 23 });
      floats.draw(g);
    },
  };
}
