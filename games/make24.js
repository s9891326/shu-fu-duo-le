import { backdrop, Button, INK, tile } from '../js/core/kit.js';
import { plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt } from '../js/core/util.js';

const OPS = ['+', '−', '×', '÷'];
export const needs = () => ({});

export default function make24(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const many = rampInt(lv, 3, 6);
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
  const frac = (n, d) => { const k = gcd(n, d) || 1; return d < 0 ? [-n / k, -d / k] : [n / k, d / k]; };
  const calc = ([a, b], [c, d], o) => (o === 0 ? frac(a * d + c * b, b * d) : o === 1 ? frac(a * d - c * b, b * d) : o === 2 ? frac(a * c, b * d) : c ? frac(a * d, b * c) : null);
  // 找到所有解的第一步，數有幾種做法；whole 只用整數
  function solve(ns, all = false) {
    if (ns.length === 1) return ns[0][0] === 24 && ns[0][1] === 1 ? { n: 1 } : { n: 0 };
    let n = 0;
    let first = null;
    let simple = false;
    for (let i = 0; i < ns.length; i++) for (let j = 0; j < ns.length; j++) {
      if (i === j) continue;
      for (let o = 0; o < 4; o++) {
        if (i > j && (o === 0 || o === 2)) continue;
        const v = calc(ns[i], ns[j], o);
        if (!v) continue;
        const sub = solve([...ns.filter((_, k) => k !== i && k !== j), v], all);
        if (!sub.n) continue;
        n += sub.n;
        if (v[1] === 1 && v[0] >= 0 && (ns.length === 2 || sub.simple !== false)) { if (!simple) first = [i, j, o]; simple = true; }
        first ||= [i, j, o];
        if (!all) return { n, first, simple };
      }
    }
    return { n, first, simple: ns.length === 2 ? simple : simple };
  }
  const hard = ramp(lv, 60, 3);
  const seen = new Set();
  function make() {
    for (let k = 0; ; k++) {
      const ns = Array.from({ length: 4 }, () => r.int(1, lv < 5 ? 10 : 13));
      const key = [...ns].sort().join();
      if (seen.has(key)) continue;
      const { n } = solve(ns.map((q) => [q, 1]), true);
      if (n && n <= hard * (1 + k / 200) && n >= hard * 0.2) { seen.add(key); return ns; }
    }
  }
  let cards;
  let done = 0;
  let pick = null;
  let op = null;
  let past = [];
  let pause = 0;
  let tip = null;
  let clock = 0;
  let over = false;
  const SPOTS = [[250, 200], [710, 200], [250, 440], [710, 440]];
  const deal = () => { cards = make().map((n, i) => ({ v: [n, 1], at: SPOTS[i], suit: r.int(0, 3), t: 0 })); past = []; pick = op = tip = null; };
  deal();
  const ops = OPS.map((q, i) => new Button(430, 128 + i * 98, 100, 84, q, i));
  const reset = new Button(405, 632, 150, 58, '重算');
  const show = ([a, b]) => (b === 1 ? `${a}` : `${a}/${b}`);
  ctx.say('點一個數字、點符號、再點另一個數字，把四張牌算成 24。每張都要用到。');
  function join(a, b) {
    const v = calc(a.v, b.v, op);
    if (!v) { ctx.audio.thud(); ctx.say('不能除以零。'); pick = op = null; return; }
    past.push(cards);
    cards = [...cards.filter((q) => q !== a && q !== b), { v, at: b.at, made: true, t: 0, suit: b.suit }];
    ctx.audio.click();
    pick = cards.length > 1 ? cards.at(-1) : null;
    op = null;
    if (cards.length > 1) return;
    if (v[0] === 24 && v[1] === 1) { done++; pause = 1.1; ctx.audio.coin(done * 2); ctx.fx.sparkle(...b.at, 14, 90); ctx.setProgress(done / many); if (done === many) { over = true; ctx.finish('全部都是 24。'); } } else { ctx.audio.thud(); ctx.say(`算出來是 ${show(v)}，不是 24。按「反悔一步」或「重算」。`); }
  }
  const step = () => solve(cards.map((q) => q.v)).first;
  return {
    css: 'pointer',
    down(p) {
      if (over || pause) return;
      tip = null;
      if (reset.hit(p)) { if (past.length) { [cards] = past; past = []; } pick = op = null; ctx.audio.chip(); return; }
      const o = ops.find((b) => b.hit(p));
      if (o) { if (pick) { op = o.value; ctx.audio.chip(); } return; }
      const c = cards.find((q) => Math.abs(q.at[0] - p.x) < 100 && Math.abs(q.at[1] - p.y) < 115);
      if (!c) return;
      if (pick && op !== null && c !== pick) join(pick, c); else { pick = c === pick && op === null ? null : c; ctx.audio.chip(); }
    },
    undo() { if (over || pause || !past.length) return; cards = past.pop(); pick = op = null; ctx.audio.chip(); ctx.event('undo'); },
    hint() { if (over || pause) return; const s = step(); if (!s) { ctx.say('這樣算不到 24 了，反悔一步。'); return; } tip = [cards[s[0]], cards[s[1]]]; ctx.say(`先算 ${show(cards[s[0]].v)} ${OPS[s[2]]} ${show(cards[s[1]].v)}。`); },
    bot() {
      if (over || pause) return null;
      const s = step();
      if (!s) return { tap: reset.mid };
      const [a, b, o] = s;
      if (pick !== cards[a]) return op !== null ? { tap: reset.mid } : { tap: cards[a].at };
      return { tap: op === null ? ops[o].mid : op === o ? cards[b].at : ops[o].mid };
    },
    update(dt) { clock += dt; for (const c of cards) c.t = clamp(c.t + dt * 5); if (pause && !over) { pause -= dt; if (pause <= 0) { pause = 0; deal(); } } },
    draw(g) {
      backdrop(g, '#2E7D5B', 'rgba(255,255,255,.07)');
      for (const c of cards) {
        const [x, y] = c.at;
        const z = 0.75 + c.t * 0.25;
        const on = c === pick;
        g.save(); g.translate(x, y - (on ? 10 : 0)); g.scale(z, z);
        const good = c.made && cards.length === 1 && c.v[0] === 24 && c.v[1] === 1;
        tile(g, -88, -108, 176, 216, good ? '#A6DD84' : on ? '#FFE27A' : tip?.includes(c) ? `rgb(255,${225 + Math.sin(clock * 8) * 25},150)` : '#fff', { r: 18, line: 5, shine: false });
        const words = show(c.v);
        const red = c.suit < 2;
        text(g, words, 0, 6, { size: Math.min(92, 280 / words.length), fill: c.made ? INK : red ? '#D8402C' : INK, line: null });
        if (!c.made) for (const [a, b] of [[-62, -80], [62, 82]]) text(g, '♥♦♠♣'[c.suit], a, b, { size: 32, fill: red ? '#D8402C' : INK, line: null });
        g.restore();
      }
      for (const b of ops) b.draw(g, { on: op === b.value, off: !pick, size: 54 });
      reset.draw(g, { off: !past.length });
      plate(g, 14, 12, 180, 44, `第 ${Math.min(many, done + 1)} / ${many} 題`, { size: 22 });
    },
  };
}
