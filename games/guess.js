import { Button, backdrop, INK, tile } from '../js/core/kit.js';
import { text } from '../js/core/hud.js';

// [幾位數, 可以猜幾次]
const LEVELS = [[3, 12], [3, 10], [3, 8], [4, 14], [4, 12], [4, 11], [4, 10], [4, 9], [5, 12], [5, 10]];
export const needs = () => ({});

export const judge = (a, b) => { let hit = 0; let near = 0; [...a].forEach((c, i) => { if (b[i] === c) hit++; else if (b.includes(c)) near++; }); return [hit, near]; };
const every = (n) => { let out = ['']; for (let k = 0; k < n; k++) out = out.flatMap((s) => [...'0123456789'].filter((c) => !s.includes(c)).map((c) => s + c)); return out; };

export default function guess(ctx) {
  const r = ctx.rand;
  const [n, tries] = LEVELS[ctx.level];
  let pool = every(n);
  const secret = r.pick(pool);
  const past = [];
  let now = '';
  let plan = '';
  let over = false;
  const keys = [...'1234567890'].map((d, i) => new Button(590 + (i % 3) * 112 + (i === 9 ? 112 : 0), 240 + Math.floor(i / 3) * 92, 102, 82, d));
  const del = new Button(590, 516, 102, 82, '擦');
  const ok = new Button(814, 516, 102, 82, '猜');
  ctx.say(`猜一組不重複的 ${n} 位數。A 是數字和位置都對，B 是數字對、位置不對。`);
  function type(d) { if (!over && now.length < n && !now.includes(d)) { now += d; ctx.audio.click(); } }
  function go() {
    if (over) return;
    if (now.length < n) { ctx.say(`要填滿 ${n} 個數字。`); ctx.audio.thud(); return; }
    const [a, b] = judge(now, secret);
    past.push({ s: now, a, b });
    pool = pool.filter((q) => { const [x, y] = judge(now, q); return x === a && y === b; });
    ctx.setProgress((a + b * 0.5) / n);
    if (a === n) { over = true; if (past.length <= 4) ctx.event('psychic'); ctx.finish(`就是 ${secret}，猜了 ${past.length} 次。`); } else if (past.length >= tries) { over = true; ctx.fail(`答案是 ${secret}。`); } else ctx.audio.coin(a * 3);
    now = '';
  }
  return {
    css: 'pointer',
    keys: [...'0123456789'].map((d) => `Digit${d}`).concat('Enter', 'Backspace'),
    key(c) { if (c === 'Enter') go(); else if (c === 'Backspace') now = now.slice(0, -1); else type(c[5]); },
    down(p) {
      const k = keys.find((q) => q.hit(p));
      if (k) type(k.label); else if (del.hit(p)) { now = now.slice(0, -1); ctx.audio.chip(); } else if (ok.hit(p)) go();
    },
    hint() { if (!over) ctx.say(pool.length > 1 ? `照目前的線索，還有 ${pool.length} 種可能，例如 ${pool[pool.length >> 1]}。` : `只剩一種可能：${pool[0]}。`); },
    bot() {
      if (now.length === n) return { tap: ok.mid };
      if (!now) plan = r.pick(pool);
      return { tap: keys.find((k) => k.label === plan[now.length]).mid };
    },
    draw(g) {
      backdrop(g, '#3B6E8F');
      tile(g, 34, 30, 500, 660, '#FFF3D1', { shine: false, r: 16 });
      text(g, `還能猜 ${tries - past.length} 次`, 284, 62, { size: 28, fill: INK, line: null });
      const h = Math.min(56, 580 / tries);
      past.forEach((q, i) => {
        const y = 110 + i * h;
        [...q.s].forEach((c, k) => text(g, c, 80 + k * 46, y, { size: 36, fill: INK, line: null }));
        text(g, `${q.a}A${q.b}B`, 440, y, { size: 32, fill: q.a ? '#1F7A55' : q.b ? '#D9780B' : '#9AA9AD', line: null });
      });
      for (let i = 0; i < n; i++) { const w = 330 / n; tile(g, 590 + i * w, 120, w - 8, 90, i === now.length ? '#FFE79A' : '#fff', { shine: false }); if (now[i]) text(g, now[i], 590 + i * w + w / 2 - 4, 168, { size: 54, fill: INK, line: null }); }
      for (const k of keys) k.draw(g, { off: now.includes(k.label), size: 40 });
      del.draw(g);
      ok.draw(g, { on: now.length === n });
    },
  };
}
