import { backdrop } from '../js/core/kit.js';
import { card, deck, rank, red } from '../js/core/cards.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { lerp, rampInt } from '../js/core/util.js';

// 撿紅點：A～9 兩張湊成十、10 J Q K 找一樣的。只有紅色的牌有分數。
const [CW, CH] = [82, 115];
const worth = (c) => { if (!red(c)) return 0; const k = rank(c) + 1; return k === 1 ? 20 : k > 8 ? 10 : k; };
const fits = (a, b) => (rank(a) < 9 ? rank(a) + rank(b) === 8 : rank(a) === rank(b));
export const needs = () => ({});

export default function redten(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const rounds = 2;
  const goal = rampInt(lv, 176, 202); // 兩局一共 420 分
  const brain = lv / 9; // 電腦有多精
  const floats = new Floats();
  const pos = new Map();
  let round = 0;
  let mine; let foe; let table; let stock;
  let won = [0, 0]; // 你、電腦
  let seen;
  let turn = 1;
  let sel = null;
  let tip = null;
  let over = false;
  let wait = 0;
  let acts = [];
  let shown = null; // 正在翻的牌
  let gone = [];
  function deal() {
    const all = r.shuffle(deck());
    mine = all.splice(0, 12).sort((a, b) => rank(a) - rank(b) || a - b);
    foe = all.splice(0, 12); table = all.splice(0, 4); stock = all;
    seen = new Set(table);
    turn = round % 2 ? -1 : 1; wait = 1; round++; sel = null; tip = null;
    for (const c of stock) pos.set(c, [30, 300]);
    ctx.say(`第 ${round} 局。出一張牌跟桌上湊成十，紅色的牌才有分，兩局拿 ${goal} 分就贏。`);
  }
  const slot = (i, n = table.length) => { const per = 7; const row = Math.floor(i / per); const many = Math.min(per, n - row * per); return [480 - (many * 94 - 12) / 2 + (i % per) * 94 + 40, 190 + row * 126 + (n <= per ? 50 : 0)]; };
  const hand = (i) => { const g = Math.min(78, 900 / mine.length); return [480 - ((mine.length - 1) * g + CW) / 2 + i * g, 584]; };
  // 出這張牌划不划算：撿到的分數，沒得撿就看會不會送分給對方
  const rest = (own) => deck().filter((c) => !seen.has(c) && !own.includes(c));
  function value(c, own, t = table) {
    const hits = t.filter((q) => fits(c, q));
    if (hits.length) { const best = Math.max(...hits.map(worth)); return worth(c) + best + 6 + (rank(c) >= 9 ? 1 : 0); }
    const left = rest(own);
    const pals = left.filter((q) => fits(c, q));
    const keep = own.some((q) => q !== c && fits(q, c)) ? 7 : 0; // 自己手上有另一張可以下次撿
    return keep - (worth(c) + 2) * Math.min(1, pals.length * 0.42) - worth(c) * 0.3;
  }
  const best = (own, smart = 1) => { let top = [-Infinity, null]; for (const c of own) { const v = value(c, own) + r() * (1 - smart) * 14; if (v > top[0]) top = [v, c]; } return top[1]; };
  const pickOf = (c) => table.filter((q) => fits(c, q)).sort((a, b) => worth(b) - worth(a))[0];
  function take(who, c, q) {
    table = table.filter((o) => o !== q);
    const v = worth(c) + worth(q);
    won[who > 0 ? 0 : 1] += v;
    for (const o of [c, q]) gone.push({ c: o, t: 0, who });
    ctx.audio.chip();
    if (v) { floats.add(`+${v}`, 480, who > 0 ? 500 : 120, who > 0 ? '#FFCF33' : '#FF9A8A', 44); if (who > 0) ctx.audio.coin(Math.min(12, v / 2)); }
    ctx.setProgress(won[0] / goal);
  }
  function lay(who, c, q = pickOf(c)) { seen.add(c); if (q !== undefined) take(who, c, q); else { table.push(c); ctx.audio.click(); } }
  function play(who, c, q) {
    if (who > 0) mine = mine.filter((o) => o !== c); else foe = foe.filter((o) => o !== c);
    sel = tip = null;
    acts = [
      [0.12, () => lay(who, c, q)],
      [0.6, () => { shown = stock.pop(); pos.set(shown, [30, 300]); ctx.audio.whoosh(); }],
      [0.75, () => { const s = shown; shown = null; if (s !== undefined) { pos.set(s, [140, 300]); lay(who, s); } }],
      [0.55, () => { turn = -who; if (mine.length || foe.length) return; if (won[0] >= goal) win(); else if (round < rounds) deal(); else { over = true; ctx.fail(`${won[0]} 分，還差 ${goal - won[0]} 分。`); } }],
    ];
    wait = acts[0][0];
  }
  function win() { over = true; ctx.finish(`撿到 ${won[0]} 分，電腦只有 ${won[1]} 分。`); }
  deal();
  const busy = () => over || acts.length || wait > 0;
  return {
    css: 'pointer',
    down(p) {
      if (busy() || turn < 0) return;
      if (sel !== null) { // 選桌上要撿哪一張
        const i = table.findIndex((c, k) => { const [x, y] = slot(k); return p.x > x && p.x < x + CW && p.y > y && p.y < y + CH; });
        if (i >= 0 && fits(sel, table[i])) { play(1, sel, table[i]); return; }
      }
      let c = null;
      mine.forEach((q, i) => { const [x, y] = hand(i); if (p.x > x && p.x < x + CW && p.y > y - 24) c = q; });
      if (c === null) { sel = null; return; }
      const list = table.filter((q) => fits(c, q));
      if (list.length > 1 && new Set(list.map(worth)).size > 1 && sel !== c) { sel = c; ctx.audio.click(); ctx.say('桌上有好幾張可以撿，點你要的那張。'); return; }
      if (!list.length && sel !== c) { sel = c; ctx.audio.click(); ctx.say('桌上沒有可以湊的，再點一次就把它放到桌上。'); return; }
      play(1, c, pickOf(c));
    },
    hint() { if (busy() || turn < 0) return; tip = best(mine); ctx.say('出亮起來的這張。'); },
    bot() {
      if (busy() || turn < 0) return null;
      if (sel !== null) { const q = pickOf(sel); if (q !== undefined) { const [x, y] = slot(table.indexOf(q)); return { tap: [x + 30, y + 40] }; } }
      const [x, y] = hand(mine.indexOf(sel ?? best(mine)));
      return { tap: [x + 20, y + 60] };
    },
    update(dt) {
      floats.update(dt);
      for (const q of gone) q.t += dt * 2.2;
      gone = gone.filter((q) => q.t < 1);
      const go = (c, [x, y]) => { const o = pos.get(c) || pos.set(c, [480, 760]).get(c); o[0] += (x - o[0]) * Math.min(1, dt * 13); o[1] += (y - o[1]) * Math.min(1, dt * 13); };
      table.forEach((c, i) => go(c, slot(i)));
      mine.forEach((c, i) => go(c, [hand(i)[0], hand(i)[1] - (c === sel ? 24 : 0)]));
      foe.forEach((c, i) => { pos.set(c, [250 + i * 36, 10]); });
      if (shown !== null) go(shown, [140, 300]);
      if (over) return;
      wait -= dt;
      if (wait > 0) return;
      if (acts.length) { acts.shift()[1](); if (acts.length) wait = acts[0][0]; else wait ||= 0.1; return; }
      if (turn < 0) play(-1, best(foe, brain));
    },
    draw(g) {
      backdrop(g, '#1F7A55', 'rgba(255,255,255,.05)');
      for (let i = 0; i < Math.min(5, stock.length); i++) card(g, 100, 30 - i * 2, 300 - i * 3, CW);
      text(g, `${stock.length} 張`, 71, 444, { size: 20 });
      foe.forEach((c, i) => card(g, 100, 250 + i * 36, 6, 58));
      const hot = sel ?? tip;
      for (const c of table) { const [x, y] = pos.get(c) || [480, 760]; card(g, c, x, y, CW, { glow: hot !== null && fits(hot, c) ? '#FFCF33' : null }); if (worth(c)) text(g, `${worth(c)}`, x + CW - 14, y + CH - 12, { size: 17 }); }
      mine.forEach((c) => { const [x, y] = pos.get(c) || [480, 760]; const can = !busy() && turn > 0 && table.some((q) => fits(c, q)); card(g, c, x, y, CW, { glow: c === tip ? '#F2789F' : c === sel ? '#FFCF33' : null, dim: !busy() && turn > 0 && !can }); });
      if (shown !== null) { const [x, y] = pos.get(shown); card(g, shown, x, y, CW, { glow: '#FFCF33' }); }
      for (const q of gone) { const [x, y] = pos.get(q.c) || [480, 360]; const k = q.t * q.t; g.globalAlpha = 1 - k; card(g, q.c, lerp(x, 800, k), lerp(y, q.who > 0 ? 500 : 20, k), CW); g.globalAlpha = 1; }
      plate(g, 14, 14, 200, 44, `你 ${won[0]} / ${goal}`, { size: 23, fill: '#FFCF33' });
      plate(g, 746, 14, 200, 44, `電腦 ${won[1]}`, { size: 23 });
      plate(g, 396, 530, 168, 36, over ? '結束' : turn > 0 ? '換你出牌' : '電腦出牌', { size: 20, fill: turn > 0 ? '#FFCF33' : '#fff' });
      plate(g, 840, 530, 106, 36, `第 ${round}/${rounds} 局`, { size: 18 });
      floats.draw(g);
    },
  };
}
