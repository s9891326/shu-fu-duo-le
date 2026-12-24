import { backdrop, Button, INK, tile } from '../js/core/kit.js';
import { plate } from '../js/core/hud.js';
import { clamp, lerp, rampInt } from '../js/core/util.js';

const PICS = Array.from({ length: 14 }, (_, i) => `triple/t-${i + 1}.svg`);
export const needs = () => ({ assets: PICS });
const ROOM = 7;

export default function triple(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const S = 74;
  const total = rampInt(lv, 13, 46) * 3;
  const kinds = rampInt(lv, 7, 14);
  // 一層一層疊，每層錯開半格
  const all = [];
  for (let z = 0; all.length < total; z++) {
    const spots = [];
    for (let y = z % 2; y < 13; y += 2) for (let x = z % 2; x < 21; x += 2) spots.push([x, y]);
    const cx = r.range(8, 12); const cy = r.range(5, 7);
    spots.sort((a, b) => Math.hypot((a[0] - cx) * 0.62, a[1] - cy) - Math.hypot((b[0] - cx) * 0.62, b[1] - cy));
    const many = Math.min(total - all.length, r.int(12, 20));
    for (const [x, y] of r.shuffle(spots.slice(0, many + 14)).slice(0, many)) all.push({ x, y, z, k: 0, gone: false, t: 1 });
  }
  const over1 = all.map((a) => all.filter((b) => b.z > a.z && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2));
  all.forEach((a, i) => { a.over = over1[i]; });
  const open = (a) => !a.gone && a.over.every((b) => b.gone);
  // 照一條真的拿得完的順序分配圖案
  const order = [];
  {
    const have = Array(kinds).fill(0);
    const bag = Array.from({ length: total / 3 }, (_, i) => i % kinds);
    const next = r.shuffle(bag);
    for (let left = total; left; left--) {
      const a = r.pick(all.filter(open));
      const size = have.reduce((s, q) => s + q, 0);
      const active = have.map((q, k) => (q ? k : -1)).filter((k) => k >= 0);
      const fresh = next.findIndex((k) => !have[k]);
      let k;
      if (fresh >= 0 && (!active.length || (size < 5 && r() < 0.62))) [k] = next.splice(fresh, 1);
      else k = size < 4 ? r.pick(active) : active.sort((x, y) => have[y] - have[x])[0]; // 格子快滿了就先湊完
      if (k === undefined) k = next.pop();
      have[k] = (have[k] + 1) % 3;
      a.k = k; a.gone = true;
      order.push(a);
    }
    for (const a of all) a.gone = false;
  }
  const at = (a) => [480 + (a.x - 10) * (S / 2) * 1.06, 288 + (a.y - 6) * (S / 2) * 1.06 - a.z * 3];
  let tray = []; // { a, x, y }
  let aside = [];
  const help = new Button(790, 636, 150, 54, '挪出三張');
  let helped = false;
  let tip = null;
  let clock = 0;
  let over = false;
  let left = total;
  const slot = (i) => [198 + i * 82, 662];
  const spare = (i) => [70, 440 + i * 84];
  ctx.say('點沒被壓住的方塊放進下面的格子，三個一樣就消掉。七格放滿就輸了。');
  function take(a) {
    tip = null;
    const i = tray.findLastIndex((q) => q.a.k === a.k);
    const item = { a, from: at(a), t: 0 };
    if (i < 0) tray.push(item); else tray.splice(i + 1, 0, item);
    ctx.audio.click();
    const same = tray.filter((q) => q.a.k === a.k);
    if (same.length === 3) {
      tray = tray.filter((q) => q.a.k !== a.k);
      left -= 3;
      ctx.audio.coin((total - left) / 3 % 12);
      ctx.fx.sparkle(...slot(Math.max(0, i)), 8, 50);
      ctx.setProgress(1 - left / total);
      if (!left) { over = true; ctx.finish('一整堆都收完了。'); }
    } else if (tray.length >= ROOM) { over = true; ctx.fail(`格子塞滿了，還剩 ${left} 張。`); }
  }
  // 建議：能湊成三張的先拿
  function advise() {
    const free = all.filter(open);
    const have = (k) => tray.filter((q) => q.a.k === k).length;
    const same = (k) => free.filter((q) => q.k === k).length;
    return free.map((a) => [have(a.k) * 10 + (have(a.k) + same(a.k) >= 3 ? 25 : 0) + a.over.length + a.z, a]).sort((a, b) => b[0] - a[0])[0]?.[1];
  }
  let step = 0;
  return {
    css: 'pointer',
    down(p) {
      if (over) return;
      if (!helped && tray.length && help.hit(p)) { helped = true; aside = tray.splice(0, 3); aside.forEach((q) => { q.t = 0; q.from = slot(0); }); ctx.audio.whoosh(); return; }
      const s = aside.findIndex((_, i) => Math.abs(p.x - spare(i)[0]) < 40 && Math.abs(p.y - spare(i)[1]) < 40);
      if (s >= 0) { const [q] = aside.splice(s, 1); take(q.a); return; }
      const a = all.filter((q) => !q.gone && Math.abs(at(q)[0] - p.x) < S / 2 && Math.abs(at(q)[1] - p.y) < S / 2).sort((x, y) => y.z - x.z)[0];
      if (!a) return;
      if (!open(a)) { ctx.audio.thud(); return; }
      a.gone = true;
      take(a);
    },
    undo() { const q = tray.at(-1); if (over || !q || aside.length) return; tray.pop(); q.a.gone = false; ctx.audio.chip(); ctx.event('undo'); },
    hint() { tip = advise(); if (tip) ctx.say('先拿這一張。'); },
    bot() { const a = order[step]; if (over || !a) return null; step++; return { tap: at(a) }; },
    update(dt) { clock += dt; for (const q of [...tray, ...aside]) q.t = clamp(q.t + dt * 6); },
    draw(g) {
      backdrop(g, '#A7DB8D', 'rgba(255,255,255,.18)');
      const card = (a, x, y, dim) => { tile(g, x - S / 2, y - S / 2 + 6, S, S, '#C9A26B', { r: 12, shine: false }); tile(g, x - S / 2, y - S / 2, S, S, a === tip ? '#FFCF33' : '#FFF8E6', { r: 12, shine: false }); g.drawImage(ctx.img(PICS[a.k]), x - 29, y - 29, 58, 58); if (dim) { g.fillStyle = 'rgba(18,52,59,.5)'; g.beginPath(); g.roundRect(x - S / 2, y - S / 2, S, S + 6, 12); g.fill(); } };
      for (const a of all) if (!a.gone) card(a, ...at(a), !open(a));
      tile(g, 150, 612, 588, 98, '#8A5A3A', { r: 16, shine: false });
      for (let i = 0; i < ROOM; i++) { g.fillStyle = 'rgba(18,52,59,.25)'; g.beginPath(); g.roundRect(slot(i)[0] - 38, 624, 76, 76, 10); g.fill(); }
      tray.forEach((q, i) => { const [x, y] = slot(i); card(q.a, lerp(q.from[0], x, q.t), lerp(q.from[1], y - 3, q.t)); });
      aside.forEach((q, i) => { const [x, y] = spare(i); card(q.a, lerp(q.from[0], x, q.t), lerp(q.from[1], y, q.t)); });
      if (!helped) help.draw(g, { fill: '#FFCF33', off: !tray.length });
      plate(g, 14, 12, 120, 42, `剩 ${left}`, { size: 23, color: INK });
    },
  };
}
