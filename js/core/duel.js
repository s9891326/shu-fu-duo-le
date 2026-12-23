// 跟電腦輪流下的棋共用：換手、電腦思考、輸贏、提示。
// 規則 R：start(r, first)、moves(s)、play(s, m)（回傳新局面，s.turn 是換誰，1 是玩家、-1 是電腦）、
//   winner(s)（1、-1、0 平手、undefined 還沒完）、score(s, me)、tap(p, s, ui)、taps(m)、draw(g, s, ui)
import { plate } from './hud.js';

let nodes = 0;
function value(R, s, depth, me, lo, hi) {
  const w = R.winner(s);
  if (w !== undefined) return w * me * 1e6 * (1 + depth * 0.01);
  if (!depth || ++nodes > R.cap) return R.score(s, me);
  const mine = s.turn === me;
  let best = mine ? -Infinity : Infinity;
  for (const m of R.moves(s)) {
    const v = value(R, R.play(s, m), depth - 1, me, lo, hi);
    if (mine) { best = Math.max(best, v); lo = Math.max(lo, v); } else { best = Math.min(best, v); hi = Math.min(hi, v); }
    if (lo >= hi) break;
  }
  return best;
}
export function think(R, s, depth, r, noise = 0) {
  if (R.choose) return R.choose(s, depth, r, noise);
  nodes = 0;
  let best = [-Infinity, null];
  for (const m of r.shuffle(R.moves(s))) {
    const v = value(R, R.play(s, m), depth - 1, s.turn, best[0] - noise, Infinity) + r() * noise;
    if (v > best[0]) best = [v, m];
  }
  return best[1];
}

// depth：電腦想幾步；slip：電腦隨便下的機率；noise：判斷的雜訊；strong：提示和自動玩家想幾步
export function duel(ctx, R, { depth, slip = 0, noise = 0, strong = depth + 2, words, win, lose }) {
  R.cap ||= 30000;
  const r = ctx.rand;
  let first = 1;
  let s = R.start(r, first);
  const past = [];
  const ui = { sel: null, tip: null, last: null, t: 1, clock: 0, over: false };
  let wait = 0.5;
  let plan = [];
  let again = 0;
  ctx.say(words);
  function make(m) {
    const who = s.turn;
    if (who === 1) past.push(s);
    s = R.play(s, m);
    Object.assign(ui, { sel: null, tip: null, last: m, t: 0, who });
    wait = 0.55;
    ctx.audio.hit({ f: who === 1 ? 900 : 650, q: 3, t: 0.07, gain: 0.45 });
    R.after?.(s, m, who);
    if (R.progress) ctx.setProgress(R.progress(s));
    const w = R.winner(s);
    if (w === undefined) return;
    if (!w && R.redraw) { again = 1.2; ctx.say(R.next?.(s) || '平手，再來一盤。'); return; }
    ui.over = true;
    ui.won = w;
    if (w > 0) ctx.finish(R.ending?.(s) || win); else ctx.fail(w ? lose : '平手，差一點就贏了。');
  }
  const best = () => think(R, s, strong, r, 0);
  return {
    css: 'pointer',
    get state() { return { s, ui }; },
    down(p) {
      if (ui.over || again || s.turn !== 1) return;
      const m = R.tap(p, s, ui);
      if (m !== undefined && m !== null) make(m);
    },
    undo: R.noundo ? undefined : () => { if (!past.length || ui.over || again || s.turn !== 1) return; s = past.pop(); Object.assign(ui, { sel: null, tip: null, last: null }); ctx.audio.chip(); ctx.event('undo'); },
    hint() { if (ui.over || again || s.turn !== 1) return; ui.tip = best(); ctx.say(R.advise?.(ui.tip) || '下這裡不錯。'); },
    bot() {
      if (ui.over || again || s.turn !== 1) { plan = []; return null; }
      if (!plan.length) plan = R.taps(best(), s);
      return { tap: plan.shift() };
    },
    update(dt) {
      ui.t = Math.min(1, ui.t + dt * 5);
      ui.clock += dt;
      if (again) { again -= dt; if (again <= 0) { again = 0; first = -first; s = R.start(r, first); past.length = 0; ui.last = null; } return; }
      if (ui.over || s.turn === 1) return;
      wait -= dt;
      if (wait > 0) return;
      const list = R.moves(s);
      make(r() < slip ? r.pick(list) : think(R, s, depth, r, noise));
    },
    draw(g) {
      R.draw(g, s, ui);
      if (!R.quiet) plate(g, 396, 6, 168, 38, ui.over ? (ui.won > 0 ? '你贏了' : ui.won ? '電腦贏了' : '平手') : s.turn === 1 ? '換你下' : '電腦在想', { size: 21, fill: s.turn === 1 && !ui.over ? '#FFCF33' : '#fff' });
    },
  };
}
