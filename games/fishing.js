import { INK, pic } from '../js/core/kit.js';
import { clock as dial, Floats, plate, text } from '../js/core/hud.js';
import { clamp, ramp, W, H } from '../js/core/util.js';

// 名字、圖、寬、分數、深度、速度
const KIND = [
  ['小黃魚', 2, 52, 10, [215, 360], 70], ['河豚', 3, 66, 20, [300, 480], 60], ['石斑', 4, 92, 40, [420, 600], 85], ['旗魚', 5, 124, 80, [500, 660], 190],
];
const [TIP, SEA] = [92, 150]; // 釣竿尖端離船中心多遠、海面
export const needs = () => ({ assets: ['fishing/bg.svg', 'fishing/boat.svg', 'fishing/junk.svg', 'fishing/chest.svg', ...[2, 3, 4, 5, 6].map((k) => `bigfish/f-${k}.svg`)] });

export default function fishing(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : Math.round(ramp(lv, 400, 1000) / 10) * 10;
  const cap = 3;
  const floats = new Floats();
  let time = free ? 45 : 60;
  let boat = 400;
  let to = 400;
  let hook = { x: 492, y: SEA, vy: 0 };
  let hold = false;
  let caught = [];
  let things = [];
  let score = 0;
  let clock = 0;
  let next = 0;
  let over = false;
  let cut = 0;
  let bot = null;
  let trips = 0;
  const hard = () => (free ? Math.min(9, clock / 20) : lv);
  const sharks = () => (hard() < 2 ? 0 : hard() < 6 ? 1 : 2);
  ctx.say(`左右移動小船，按住放線、放開收線，一次最多勾 ${cap} 個。小心鯊魚會咬斷線。${free ? '釣到的分數會變成時間。' : ''}`);
  function spawn(first) {
    const d = r.pick([1, -1]);
    const sharksNow = things.filter((q) => q.shark).length;
    let q;
    const u = r();
    if (sharksNow < sharks() && u < 0.3) q = { shark: true, w: 190, y: r.range(330, 580), v: ramp(hard(), 120, 190) };
    else if (u < ramp(hard(), 0.1, 0.24)) q = { junk: true, w: 54, y: r.range(260, 640), v: 26, v0: 0 };
    else if (u > 0.965 && !things.some((o) => o.chest)) q = { chest: true, w: 74, y: 660, v: 18, pay: 120 };
    else { const k = r.pick([0, 0, 0, 1, 1, 2, 2, 3]); const [, i, w, pay, [a, b], v] = KIND[k]; q = { i, w, pay, y: r.range(a, b), v: v * r.range(0.8, 1.25) * (1 + hard() * 0.04) }; }
    things.push({ ...q, d, k: r.range(0, 6), x: first ? r.range(60, 900) : d > 0 ? -q.w : W + q.w });
  }
  for (let k = 0; k < 9; k++) { spawn(true); if (things.at(-1).shark) things.pop(); }
  function land() { // 收回船上
    let sum = 0;
    for (const q of caught) sum += q.pay || 0;
    if (caught.length) {
      trips++;
      if (caught.length === cap && caught.every((q) => q.pay)) { sum = Math.round(sum * 1.5); floats.add('滿載 ×1.5', hook.x - 60, 60, '#8FE06B', 30); }
      if (sum) { score += sum; ctx.audio.coin(6); floats.add(`+${sum}`, hook.x, 110, '#FFCF33', 40); if (free) { time = Math.min(60, time + (sum * 0.17) / (1 + trips * 0.05)); ctx.score(score); } ctx.setProgress(score / goal); } else { ctx.audio.wrong(); floats.add('只有破靴子…', hook.x, 110, '#fff', 30); }
    }
    caught = [];
    if (score >= goal) { over = true; ctx.finish(`釣到 ${score} 元的魚，還剩 ${Math.ceil(time)} 秒。`); }
  }
  return {
    timed: true,
    css: 'pointer',
    down(p) { to = p.x; if (!over) hold = true; },
    move(p) { to = p.x; },
    up() { hold = false; },
    bot() {
      if (over) return null;
      const y0 = 500;
      const bad = (q) => q.junk || q.shark;
      if (hold) { // 正在放線：到了深度就收
        if (caught.length >= cap || cut || !bot || hook.y > bot.deep || things.some((q) => q.shark && Math.abs(q.x + q.v * q.d * 0.3 - hook.x) < 170 && q.y > hook.y - 60 && q.y < hook.y + 190)) { bot = null; return { release: [to, y0] }; }
        const q = bot.q;
        return { move: [clamp(q.x + q.v * q.d * Math.max(0, (q.y - hook.y) / 330) - TIP, 20, 900), y0] };
      }
      if (hook.y > SEA + 6) { // 收線時順路多勾幾條
        const q = things.filter((o) => !bad(o) && o.y < hook.y - 20 && Math.abs(o.x - hook.x) < 200).sort((a, b) => b.y - a.y)[0];
        return caught.length < cap && q ? { move: [clamp(q.x + q.v * q.d * ((hook.y - q.y) / 400) - TIP, 20, 900), y0] } : null;
      }
      let best = [0, null];
      for (const q of things) {
        if (bad(q)) continue;
        const t = (q.y - SEA) / 330;
        const x = q.x + q.v * q.d * t;
        if (x < 60 || x > 900) continue;
        const near = things.filter((o) => !bad(o) && o !== q && o.y < q.y + 30 && Math.abs(o.x + o.v * o.d * t - x) < 130).reduce((s, o) => s + o.pay * 0.5, 0);
        const v = (q.pay + near) / (1 + t * 1.8 + Math.abs(x - hook.x) / 420) - (things.some((o) => o.shark && Math.abs(o.x + o.v * o.d * t - x) < 200 && o.y < q.y + 130) ? 100 : 0);
        if (v > best[0]) best = [v, q, x];
      }
      if (!best[1]) return null;
      bot = { q: best[1], deep: best[1].y + 14 };
      if (Math.abs(best[2] - TIP - boat) > 60) return { move: [clamp(best[2] - TIP, 20, 900), y0] };
      return { press: [clamp(best[2] - TIP, 20, 900), y0] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      const slow = 1 - caught.length * 0.1;
      boat += clamp(clamp(to, 60, 860) - boat, -420 * dt * slow, 420 * dt * slow);
      const tip = boat + TIP;
      hook.x += (tip - hook.x) * clamp(dt * (hook.y > SEA + 5 ? 7 : 30));
      const v = over ? -420 : cut ? 0 : hold && caught.length < cap ? 330 : -400 * slow;
      hook.vy += (v - hook.vy) * clamp(dt * 12);
      const was = hook.y;
      hook.y = clamp(hook.y + hook.vy * dt, SEA - 26, 690);
      if (cut) { cut = Math.max(0, cut - dt); hook.y = SEA; }
      for (const q of things) { q.x += q.v * q.d * dt; q.yy = q.y + Math.sin(clock * 1.6 + q.k) * 6; }
      things = things.filter((q) => (q.d > 0 ? q.x < W + q.w + 20 : q.x > -q.w - 20) && !q.got);
      next -= dt;
      if (next <= 0 && things.length < 13) { spawn(); next = 0.7; }
      if (over) return;
      if (hook.y > SEA + 12 && !cut) for (const q of things) {
        if (q.shark) {
          // 鯊魚碰到線或鉤子就咬斷
          if (Math.abs(q.x + q.d * 50 - hook.x) < 34 && hook.y > q.y - 24) { const n = caught.length; caught = []; cut = 1.1; ctx.audio.hurt(); ctx.fx.spray(hook.x, q.y, 14, { color: ['#fff', '#A9D8EC'], speed: 260 }); floats.add(n ? '線被咬斷，魚跑光了！' : '線被咬斷！', clamp(hook.x, 200, 760), q.y - 50, '#FF9A8A', 32); break; }
          continue;
        }
        if (caught.length >= cap || q.got || Math.abs(q.x - hook.x) > q.w * 0.34 + 12 || Math.abs(q.yy - hook.y - 8) > q.w * 0.22 + 14) continue;
        q.got = true; caught.push(q); ctx.audio.pop(); ctx.fx.sparkle(hook.x, hook.y, 3, 20);
      }
      if (was > SEA + 8 && hook.y <= SEA + 8) land();
      if (over) return;
      time -= dt;
      if (time <= 0) { time = 0; over = true; ctx.fail(free ? '天黑了，該回港了。' : `天黑了，還差 ${goal - score} 元。`); }
    },
    draw(g) {
      g.drawImage(ctx.img('fishing/bg.svg'), 0, 0, W, H);
      const imgOf = (q) => ctx.img(q.junk ? 'fishing/junk.svg' : q.chest ? 'fishing/chest.svg' : `bigfish/f-${q.shark ? 6 : q.i}.svg`);
      for (const q of things) if (!q.got) pic(g, imgOf(q), q.x, q.yy ?? q.y, q.w, { flip: q.junk || q.chest ? 1 : q.d, a: q.junk ? Math.sin(clock + q.k) * 0.4 : 0 });
      const by = 92 + Math.sin(clock * 1.8) * 4;
      if (!cut) {
        g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(boat + TIP + 9, by - 60); g.quadraticCurveTo((boat + TIP + hook.x) / 2 + 9, (hook.y + 60) / 2, hook.x, hook.y); g.stroke();
        caught.forEach((q, i) => { g.save(); g.translate(hook.x, hook.y + 14 + i * 24); g.rotate(q.pay && !q.chest ? -1.3 : 0); pic(g, imgOf(q), 0, 0, q.w * 0.8); g.restore(); });
        for (const [c, w] of [[INK, 9], ['#E3E9EF', 4]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(hook.x, hook.y); g.lineTo(hook.x, hook.y + 16); g.arc(hook.x - 9, hook.y + 16, 9, 0, Math.PI * 0.95); g.stroke(); }
      }
      pic(g, ctx.img('fishing/boat.svg'), boat, by, 220);
      plate(g, 14, 14, 190, 48, free ? `${score} 元` : `${score} / ${goal}`, { size: 24 });
      plate(g, 14, 70, 110, 38, `勾到 ${caught.length}/${cap}`, { size: 18, fill: caught.length === cap ? '#8FE06B' : '#fff' });
      dial(g, 620, 22, 220, time, 60); text(g, `${Math.ceil(time)} 秒`, 900, 34, { size: 26 });
      floats.draw(g);
    },
  };
}
