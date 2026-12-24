import { INK, pic } from '../js/core/kit.js';
import { Floats, plate, shadow, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

const [SKY, LINE] = [190, 600]; // 地平線、隊伍跑在哪一條線
const SEE = 2100;
const DEEP = 330;
export const needs = () => ({ assets: ['gates/bg.svg', 'gates/me.svg', 'gates/foe.svg', 'gates/castle.svg'] });

const run = (n, ops) => ops.reduce((v, [k, a]) => (k === '+' ? v + a : k === '−' ? v - a : k === '×' ? v * a : k === '÷' ? Math.floor(v / a) : a), n);
const name = (ops) => ops.map(([k, a]) => (k === '=' ? `變成${a}` : `${k}${a}`)).join(' ');

export default function gates(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const rows = free ? Infinity : rampInt(lv, 8, 19);
  const floats = new Floats();
  let n = 10;
  let par = 10; // 每次都選對會有多少人
  let x = 0;
  let aim = 0;
  let things = [];
  let made = 0;
  let passed = 0;
  let right = 0;
  let clock = 0;
  let far = 1500;
  let fight = 0;
  let puffs = 0;
  let closed = false;
  let over = false;
  const hard = () => (free ? Math.min(24, passed / 2.2) : lv);
  const h9 = () => Math.min(9, hard());
  const gap = () => Math.max(1.05, ramp(h9(), 3.1, 2.1) - Math.max(0, hard() - 9) * 0.08);
  const speed = 560;
  ctx.say('左右移動帶隊伍穿過門，算算看哪一邊人會比較多。路上有辣椒兵，人比他們少就輸了。');

  function op() {
    const h = h9();
    const big = par > 260;
    const kinds = big ? ['+', '−', '÷', '×÷', '÷+', '='] : ['+', '+', '×', '−', ...(h >= 2 ? ['×−', '='] : []), ...(h >= 4 ? ['÷+', '+×'] : [])];
    const some = (a, b) => Math.max(1, Math.round(par * r.range(a, b)));
    switch (r.pick(kinds)) {
      case '+': return [['+', some(0.3, 1.6)]];
      case '−': return [['−', some(0.1, 0.5)]];
      case '×': return [['×', r.int(2, 3)]];
      case '÷': return [['÷', 2]];
      case '×−': return [['×', r.int(2, 4)], ['−', some(0.5, 1.8)]];
      case '×÷': return [['×', 3], ['÷', r.pick([2, 4])]];
      case '÷+': return [['÷', r.int(2, 3)], ['+', some(0.3, 1.4)]];
      case '+×': return [['+', some(0.1, 0.4)], ['×', 2]];
      default: return [['=', some(0.6, 2)]];
    }
  }
  function pair() {
    const h = h9();
    // 兩邊要差得出來，又不能一眼看穿
    for (let i = 0; i < 200; i++) {
      const [a, b] = [op(), op()];
      const [u, v] = [run(par, a), run(par, b)];
      const [hi, lo] = [Math.max(u, v), Math.min(u, v)];
      if (lo > 1 && hi !== lo && hi / lo > 1.12 && hi / lo < ramp(h, 2.6, 1.7) && hi < 900 && name(a) !== name(b)) return [a, b];
    }
    return [[['+', Math.ceil(par * 0.5)]], [['+', Math.ceil(par * 0.2)]]];
  }
  function spawn() {
    if (closed) return;
    made++;
    const h = h9();
    if (made > rows) { closed = true; things.push({ kind: 'castle', d: far + 500, n: Math.max(2, Math.floor(par * ramp(lv, 0.5, 0.84))) }); return; }
    if (made % 3 === 0) {
      const k = free ? Math.min(1.05, 0.34 + made * 0.012) : ramp(h, 0.24, 0.42);
      const m = Math.max(2, Math.floor(par * k));
      par = Math.max(4, par - m);
      things.push({ kind: 'foe', d: far, n: m, all: m });
    } else {
      const ops = pair();
      par = Math.max(...ops.map((o) => run(par, o)));
      things.push({ kind: 'gate', d: far, ops, swap: h >= 3 && r() < ramp(h, 0.1, 0.5) ? r.range(900, 1300) : 0, flip: 0, hide: h >= 6 && r() < 0.4 });
    }
    far += speed * gap();
  }
  // 離隊伍 d 遠的地方，畫在哪裡、多大
  const zoom = (d) => DEEP / (DEEP + Math.max(-DEEP * 0.45, d));
  const yOf = (d) => SKY + (LINE - SKY) * zoom(d);
  const half = (d) => 50 + (yOf(d) - SKY) * (370 / 530);
  const bodies = (m, cap) => Math.min(cap, m);
  const wide = (m, cap) => Math.sqrt(bodies(m, cap)) * 13;
  const at = (q) => (q.kind === 'gate' && q.flip >= 0.5 ? [q.ops[1], q.ops[0]] : q.ops);
  function pass(q) {
    q.done = true;
    if (q.kind === 'gate') {
      const [a, b] = at(q);
      const mine = x < 0 ? a : b;
      const other = x < 0 ? b : a;
      const [to, alt] = [run(n, mine), run(n, other)];
      const good = to >= alt;
      const up = to >= n;
      passed++;
      right = good ? right + 1 : 0;
      ctx.audio[good ? 'coin' : 'thud'](Math.min(12, right));
      floats.add(`${n} → ${Math.max(0, to)}`, 480 + x * 300, 450, up ? '#FFCF33' : '#FF9A8A', 44);
      if (!good) floats.add('另一邊比較多', 480, 380, '#fff', 28);
      ctx.fx.spray(480 + x * 330, LINE - 30, 14, { color: up ? ['#FFCF33', '#fff'] : ['#E8533F', '#fff'], speed: 260 });
      if (right === 8) ctx.event('mathwiz');
      n = to;
      if (free) ctx.score(passed);
      if (n <= 0) { n = 0; lose('隊伍一隻都不剩了。'); }
      return;
    }
    fight = 1.1;
    puffs = 0;
    if (n <= q.n) { lose(q.kind === 'castle' ? `城門要 ${q.n + 1} 隻才撞得開，你帶了 ${n} 隻。` : `辣椒兵有 ${q.n} 隻，你只剩 ${n} 隻。`); n = 0; return; }
    n -= q.kind === 'foe' ? q.n : 0;
    ctx.audio.boom();
    floats.add(q.kind === 'castle' ? '城門撞開了！' : `打贏了，剩 ${n} 隻`, 480, 420, '#FFCF33', 42);
    if (q.kind === 'castle') { over = true; ctx.finish(`帶著 ${n} 隻小雞攻下城堡。`); }
  }
  function lose(words) { over = true; ctx.fail(words); }
  return {
    timed: true,
    css: 'ew-resize',
    keys: ['ArrowLeft', 'ArrowRight'],
    down(p) { aim = clamp((p.x - 480) / 330, -1, 1); },
    move(p) { aim = clamp((p.x - 480) / 330, -1, 1); },
    bot() {
      const q = things.find((o) => o.kind === 'gate' && !o.done);
      if (!q || over) return null;
      const [a, b] = q.swap && q.d > q.swap - 400 && q.flip < 0.5 ? [q.ops[1], q.ops[0]] : at(q);
      return { move: [run(n, a) >= run(n, b) ? 300 : 660, 600] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      fight = Math.max(0, fight - dt);
      if (fight > 0.3 && (puffs -= dt) <= 0) { puffs = 0.05; ctx.fx.spray(480 + x * 300 + r.range(-90, 90), LINE - r.range(0, 70), 3, { color: ['#fff', '#E8533F', '#FFCF33'], speed: 190, r: 8, g: 0 }); }
      if (over) return;
      if (ctx.keys.has('ArrowLeft')) aim = -0.6; else if (ctx.keys.has('ArrowRight')) aim = 0.6;
      x += clamp(aim - x, -3.4 * dt, 3.4 * dt);
      const step = speed * dt;
      far -= step;
      while (far < SEE && !closed) spawn();
      for (const q of things) {
        q.d -= step;
        if (q.kind === 'gate' && q.swap && q.d < q.swap && q.flip < 1) { if (!q.flip) ctx.audio.whoosh(); q.flip = Math.min(1, q.flip + dt * 1.9); }
        if (!q.done && q.d <= 0) { pass(q); if (over) return; }
      }
      things = things.filter((q) => q.d > -140);
      if (!free) ctx.setProgress(Math.min(0.98, passed / Math.max(1, rows - Math.floor(rows / 3))));
      if (Math.floor(clock * 7) !== Math.floor((clock - dt) * 7)) ctx.audio.hit({ f: 420, t: 0.03, gain: 0.12 });
    },
    draw(g) {
      g.drawImage(ctx.img('gates/bg.svg'), 0, 0, W, H);
      // 地上的橫線跟著跑，才有往前的感覺
      for (let i = 0; i < 16; i++) { const d = ((i * 150 - clock * (over ? 0 : speed)) % 2400 + 2400) % 2400 - 120; const y = yOf(d); g.fillStyle = 'rgba(18,52,59,.07)'; g.fillRect(480 - half(d), y, half(d) * 2, 15 * zoom(d)); }
      const crowd = (img, cx, d, m, cap, flip) => {
        const z = zoom(d);
        const list = Array.from({ length: bodies(m, cap) }, (__, i) => { const a = i * 2.39996; const q = Math.sqrt(i) * 13; return [Math.cos(a) * q * 1.55, Math.sin(a) * q * 0.55, i]; }).sort((a, b) => a[1] - b[1]);
        for (const [a, b, i] of list) pic(g, img, cx + a * z, yOf(d) + (b - 24 - Math.abs(Math.sin(clock * 11 + i)) * 8) * z, 50 * z, { flip: flip && i % 2 ? -1 : 1 });
      };
      const mine = () => {
        const cx = 480 + x * half(0) * 0.86;
        if (n > 0) { shadow(g, cx, LINE + 4, wide(n, 110) * 1.6 + 24, 22); crowd(ctx.img('gates/me.svg'), cx, 0, n, 110, true); }
        text(g, String(n), cx, LINE - 78 - wide(n, 110) * 0.55, { size: 54, fill: '#FFCF33' });
      };
      let drawn = false;
      for (const q of [...things].sort((a, b) => b.d - a.d)) {
        if (q.d > SEE) continue;
        if (!drawn && q.d < 0) { mine(); drawn = true; }
        const [z, y, w] = [zoom(q.d), yOf(q.d), half(q.d)];
        g.globalAlpha = clamp((SEE - q.d) / 300);
        if (q.kind === 'gate') {
          const s = q.flip * q.flip * (3 - 2 * q.flip);
          q.ops.forEach((ops, i) => {
            const side = (i ? 1 : -1) * (1 - 2 * s);
            const [cx, hw, tall] = [480 + side * w * 0.5, w * 0.46, 190 * z];
            const lift = i ? Math.sin(s * Math.PI) * 60 * z : 0;
            g.fillStyle = i ? 'rgba(242,120,159,.66)' : 'rgba(92,195,232,.66)';
            g.fillRect(cx - hw, y - tall - lift, hw * 2, tall);
            g.strokeStyle = INK; g.lineWidth = 9 * z + 1; g.strokeRect(cx - hw, y - tall - lift, hw * 2, tall);
            const words = q.hide && q.d > 760 ? '？' : name(ops);
            text(g, words, cx, y - tall * 0.55 - lift, { size: Math.min(72 * z, (hw * 2.5) / Math.max(2, words.length * 0.72)) + 3 });
          });
        } else if (q.kind === 'foe') {
          if (!q.done) { crowd(ctx.img('gates/foe.svg'), 480, q.d, q.n, 80, false); text(g, String(q.n), 480, y - (90 + wide(q.n, 80) * 0.5) * z, { size: 60 * z + 6, fill: '#FF9A8A' }); }
        } else { pic(g, ctx.img('gates/castle.svg'), 480, y - 150 * z, 470 * z); text(g, `要超過 ${q.n}`, 480, y - 350 * z, { size: 54 * z + 8, fill: '#FFCF33' }); }
        g.globalAlpha = 1;
      }
      if (!drawn) mine();
      plate(g, 20, 14, 230, 48, free ? `第 ${passed} 道門` : `${Math.min(made, rows)} / ${rows}`, { size: 27, fill: '#FFCF33' });
      if (right > 1) plate(g, 740, 14, 200, 48, `連續選對 ${right}`, { size: 25 });
      floats.draw(g);
    },
  };
}
