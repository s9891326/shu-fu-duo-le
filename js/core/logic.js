// 填格子的邏輯題共用：點一下換狀態或選數字、反悔、提示、標出違規、自動玩家。
// o：sol 答案、fixed 不能改的、order 點一下輪流出現的值、mark 只是記號（當作沒填）、pad 用數字鍵盤時的 Button
//   at(p) 點到哪一格、mid(i) 格子中心、allow(i, x, v) 能不能放、bad(v) 違規的格子、rules(v) 解開了沒（不填就和答案比）
//   paint 可以拖著連續塗、draw(g, v, ui)、advise(i, x) 提示的句子
import { clamp } from './util.js';

export function puzzle(ctx, o) {
  const { sol, fixed = [], order = [0, 1], mark = -1, pad = null } = o;
  const v = sol.map((x, i) => (fixed[i] ? x : 0));
  const vals = () => v.map((x) => (x === mark ? 0 : x));
  const ui = { sel: null, tip: null, last: null, t: 1, clock: 0, over: false, bad: new Set() };
  const past = [];
  const need = Math.max(1, sol.filter((x, i) => x && !fixed[i]).length);
  let brush = null;
  ctx.say(o.words);
  // 先找填錯的，再找還沒填的
  function off() {
    const now = vals();
    const wrong = sol.findIndex((x, i) => !fixed[i] && now[i] && now[i] !== x);
    return wrong >= 0 ? wrong : sol.findIndex((x, i) => !fixed[i] && now[i] !== x);
  }
  function look() {
    const now = vals();
    ui.bad = new Set(o.bad?.(now) || []);
    ctx.setProgress(Math.min(0.99, now.filter((x, i) => x && !fixed[i]).length / need));
    if (o.rules ? o.rules(now) && !ui.bad.size : now.every((x, i) => x === sol[i])) { ui.over = true; ui.sel = null; ctx.finish(o.win); }
  }
  function set(i, x) {
    if (v[i] === x) return;
    if (x && x !== mark && o.allow && !o.allow(i, x, v)) { ctx.audio.thud(); return; }
    past.push([i, v[i]]);
    v[i] = x;
    Object.assign(ui, { last: i, t: 0, tip: null });
    if (x === mark || !x) ctx.audio.chip(); else ctx.audio.tone({ f: 420 + (i % 9) * 45, t: 0.09, type: 'triangle', gain: 0.25 });
    look();
  }
  return {
    css: 'pointer',
    keys: pad ? ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Backspace'] : undefined,
    key(c) { if (pad && ui.sel !== null && !ui.over) { const x = c === 'Backspace' ? 0 : Number(c.slice(5)); if (pad.some((b) => b.value === x)) set(ui.sel, x); } },
    get state() { return { v, sol, ui }; },
    down(p) {
      if (ui.over) return;
      const b = pad?.find((q) => q.hit(p));
      if (b) { if (ui.sel !== null) set(ui.sel, b.value); return; }
      const i = o.at(p);
      if (i === null || i === undefined || i < 0) return;
      if (fixed[i]) { ctx.audio.thud(); return; }
      if (pad) { ui.sel = i; ctx.audio.chip(); return; }
      const x = order[(order.indexOf(v[i]) + 1) % order.length];
      brush = o.paint ? [v[i], x] : null;
      set(i, x);
    },
    move(p) {
      if (!p.down || !brush || ui.over) return;
      const i = o.at(p);
      if (i !== null && i >= 0 && !fixed[i] && v[i] === brush[0]) set(i, brush[1]);
    },
    up() { brush = null; },
    undo() { const q = past.pop(); if (!q || ui.over) return; v[q[0]] = q[1]; ui.tip = null; ctx.audio.chip(); look(); ctx.event('undo'); },
    hint() { const i = off(); if (i < 0 || ui.over) return; ui.tip = i; ctx.say(vals()[i] ? '亮起來的這裡填錯了。' : o.advise?.(i, sol[i]) || '看亮起來的這裡。'); },
    bot() {
      const i = off();
      if (i < 0 || ui.over) return null;
      return { tap: pad && ui.sel === i ? pad.find((b) => b.value === sol[i]).mid : o.mid(i) };
    },
    update(dt) { ui.clock += dt; ui.t = clamp(ui.t + dt * 6); },
    draw(g) { o.draw(g, v, ui); if (pad && !ui.over) for (const b of pad) b.draw(g, { on: ui.sel !== null && v[ui.sel] === b.value, off: ui.sel === null }); },
  };
}

// 出題：反覆產生到只有一個答案為止，試太多次就用最後一題（遊戲用規則判斷過關，還是解得開）
export function unique(make, tries = 60, ms = 900) {
  const end = Date.now() + ms;
  let last = null;
  for (let i = 0; i < tries && (!last || Date.now() < end); i++) { last = make() || last; if (last?.unique) return last; }
  while (!last) last = make();
  return last;
}
export const pulse = (ui) => 0.55 + Math.sin(ui.clock * 7) * 0.35;
