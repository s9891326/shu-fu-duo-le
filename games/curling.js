import { INK, pic } from '../js/core/kit.js';
import { Floats, plate, shadow, text } from '../js/core/hud.js';
import { Sling } from '../js/core/sling.js';
import { clamp, ramp, TAU, W, H } from '../js/core/util.js';

// 從左邊往右邊丟，圓心在右邊
const [SX, SY, HX, HY] = [110, 370, 752, 370];
const [R, ICE, LO, HI, RING] = [23, 92, 150, 590, 172];
const HOG = 430; // 沒過這條線不算
export const needs = () => ({ assets: ['curling/stone-1.svg', 'curling/stone-2.svg'] });
const dist = (q) => Math.hypot(q.x - HX, q.y - HY);
// 推進一小步；回傳有沒有撞到
function move(list, dt, sweep) {
  let hit = 0;
  for (const q of list) {
    const v = Math.hypot(q.vx, q.vy);
    if (!v) continue;
    const n = Math.max(0, v - ICE * (sweep === q ? 0.62 : 1) * dt);
    q.vx *= n / v; q.vy *= n / v; q.x += q.vx * dt; q.y += q.vy * dt; q.a += v * dt * 0.003;
  }
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [a, b] = [list[i], list[j]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const d = Math.hypot(dx, dy);
    if (d >= R * 2 || !d) continue;
    const [nx, ny] = [dx / d, dy / d];
    const fix = (R * 2 - d) / 2;
    a.x -= nx * fix; a.y -= ny * fix; b.x += nx * fix; b.y += ny * fix;
    const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (v <= 0) continue;
    const p = v * 0.95; a.vx -= p * nx; a.vy -= p * ny; b.vx += p * nx; b.vy += p * ny;
    hit = Math.max(hit, v);
  }
  for (const q of list) if (q.x > 948 || q.y < LO - 8 || q.y > HI + 8) q.out = true;
  return hit;
}
function count(list) { // 1 玩家領先幾分、負的是電腦
  const s = list.filter((q) => !q.out && dist(q) < RING + R).sort((a, b) => dist(a) - dist(b));
  if (!s.length) return 0;
  let n = 0;
  while (n < s.length && s[n].who === s[0].who) n++;
  return n * s[0].who;
}

export default function curling(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const EACH = lv < 5 ? 3 : 4;
  const ENDS = 2;
  const sling = new Sling({ far: 200, power: 2.15 });
  const floats = new Floats();
  let stones = [];
  let end = 1;
  let score = [0, 0];
  let first = -1; // 後手比較有利，第一局讓玩家後手
  let thrown = 0;
  let now = null;
  let state = 'aim';
  let wait = 0;
  let over = false;
  let sweep = false;
  const who = () => (thrown % 2 ? -first : first);
  ctx.say(`往後拉再放開，把冰壺推到圓心。滑行時按住畫面可以刷冰，讓它滑遠一點。兩局比總分。`);
  function put() { now = { x: SX, y: SY, vx: 0, vy: 0, a: 0, who: who() }; state = 'aim'; wait = 0.9; }
  put();
  function launch(vx, vy) { Object.assign(now, { vx, vy }); stones.push(now); thrown++; state = 'run'; ctx.audio.whoosh(); }
  function test(vx, vy, side) { // 試丟一次，看結果好不好
    const list = [...stones.map((q) => ({ ...q })), { x: SX, y: SY, vx, vy, a: 0, who: side }];
    const mine = list.at(-1);
    for (let k = 0; k < 260 && list.some((q) => q.vx || q.vy); k++) { move(list, 1 / 30); for (let i = list.length - 1; i >= 0; i--) if (list[i].out) list.splice(i, 1); }
    if (!mine.out && mine.x < HOG) return -9;
    let v = count(list) * side * 3;
    for (const q of list) v += (q.who === side ? 1 : -1) * Math.max(0, 1 - dist(q) / 260);
    return v;
  }
  function best(side, fine) {
    let top = [-Infinity, 260, 0];
    const need = Math.sqrt(2 * ICE * (HX - SX));
    for (let a = -7; a <= 7; a++) for (const s of fine ? [0.93, 0.97, 1, 1.03, 1.08, 1.2] : [0.95, 1, 1.05, 1.2]) {
      const [vx, vy] = [Math.cos(a * 0.034) * need * s, Math.sin(a * 0.034) * need * s];
      const v = test(vx, vy, side);
      if (v > top[0]) top = [v, vx, vy];
    }
    if (fine) for (let k = 0; k < 24; k++) { const [vx, vy] = [top[1] * r.range(0.985, 1.015), top[2] + r.range(-7, 7)]; const v = test(vx, vy, side); if (v > top[0]) top = [v, vx, vy]; }
    return top;
  }
  function close() { // 這一局結束，算分
    const n = count(stones);
    if (n) score[n > 0 ? 0 : 1] += Math.abs(n);
    floats.add(n ? `${n > 0 ? '你' : '電腦'}拿 ${Math.abs(n)} 分` : '沒有人得分', 480, 300, n > 0 ? '#FFCF33' : '#fff', 52);
    if (n > 0) ctx.audio.good(); else ctx.audio.chip();
    first = n > 0 ? 1 : n < 0 ? -1 : first;
    const lead = score[0] - score[1];
    ctx.setProgress(end / ENDS);
    if (end >= ENDS && lead) { over = true; if (lead > 0) ctx.finish(`${score[0]} 比 ${score[1]}，冰上很穩。`); else ctx.fail(`${score[0]} 比 ${score[1]}，電腦贏了。`); return; }
    end++;
    state = 'next'; wait = 1.7;
    if (end > ENDS) ctx.say('平手，加賽一局！');
  }
  return {
    timed: true,
    css: 'pointer',
    get state() { return { stones, state }; },
    down(p) { if (over) return; if (state === 'aim' && now.who > 0) sling.down(p); else if (state === 'run' && now.who > 0) sweep = true; },
    move(p) { if (state === 'aim') sling.move(p); },
    up(p) { sweep = false; if (state !== 'aim' || over || now.who < 0) return; const v = sling.up(p); if (!v) return; if (v[0] < 60) { ctx.say('要往左邊拉，冰壺才會往右滑。'); return; } launch(...v); },
    keys: ['Space'],
    hint() { if (state !== 'aim' || now.who < 0 || over) return; const [, vx, vy] = best(1, true); sling.from = [0, 0]; sling.pull = [vx, vy]; ctx.say('照箭頭這個方向和力道。'); },
    bot() { if (state !== 'aim' || now.who < 0 || over || wait > 0.2) return null; const [, vx, vy] = best(1, true); return sling.drag(vx, vy, 480, 360); },
    update(dt) {
      floats.update(dt);
      wait -= dt;
      if (over) return;
      if (state === 'next') { if (wait <= 0) { stones = []; thrown = 0; put(); } return; }
      if (state === 'aim') {
        if (now.who > 0 || wait > 0) return;
        const [, vx, vy] = best(-1, lv > 6);
        const e = ramp(lv, 0.075, 0.012); // 電腦手有多不穩
        launch(vx * (1 + r.range(-e, e)), vy + r.range(-1, 1) * e * 330);
        return;
      }
      const rub = (sweep || ctx.keys.has('Space')) && now.who > 0;
      if (rub && (now.vx || now.vy)) { ctx.audio.loop('scrub', 0.5); if (r() < 0.4) ctx.fx.spray(now.x + 34, now.y + r.range(-14, 14), 1, { color: ['#fff', '#CFE9F5'], speed: 90, g: 0, r: 5 }); }
      let hit = 0;
      for (let k = 0; k < 3; k++) hit = Math.max(hit, move(stones, dt / 3, rub ? now : null));
      if (hit > 14) { ctx.audio.hit({ f: 520, q: 4, t: 0.09, gain: clamp(hit / 260, 0.2, 1) }); ctx.fx.spray(now.x + R, now.y, 5, { color: ['#fff', '#CFE9F5'], speed: 140 }); }
      if (stones.some((q) => q.vx || q.vy)) { stones = stones.filter((q) => !q.out); return; }
      stones = stones.filter((q) => !q.out && q.x >= HOG);
      if (thrown >= EACH * 2) close(); else put();
    },
    draw(g) {
      g.fillStyle = '#5BA7C9'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#EAF6FB'; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.roundRect(20, LO - 32, 920, HI - LO + 64, 22); g.fill(); g.stroke();
      for (const [q, c] of [[RING, '#4A90D9'], [118, '#fff'], [66, '#E8533F'], [26, '#fff']]) { g.fillStyle = c; g.strokeStyle = 'rgba(18,52,59,.4)'; g.lineWidth = 3; g.beginPath(); g.arc(HX, HY, q, 0, TAU); g.fill(); g.stroke(); }
      g.strokeStyle = 'rgba(18,52,59,.25)'; g.lineWidth = 3; g.beginPath(); g.moveTo(50, HY); g.lineTo(930, HY); g.moveTo(HX, LO - 26); g.lineTo(HX, HI + 26); g.stroke();
      g.strokeStyle = '#E8533F'; g.lineWidth = 7; g.beginPath(); g.moveTo(HOG, LO - 29); g.lineTo(HOG, HI + 29); g.stroke();
      const all = state === 'aim' ? [...stones, now] : stones;
      const lead = stones.length && state !== 'run' ? [...stones].sort((a, b) => dist(a) - dist(b))[0] : null;
      for (const q of all) { shadow(g, q.x + 2, q.y + 14, 24, 14); pic(g, ctx.img(`curling/stone-${q.who > 0 ? 1 : 2}.svg`), q.x, q.y, 54, { a: q.a }); if (q === lead && dist(q) < RING + R) { g.strokeStyle = '#FFCF33'; g.lineWidth = 5; g.beginPath(); g.arc(q.x, q.y, 31, 0, TAU); g.stroke(); } }
      if (state === 'aim' && now.who > 0) {
        if (sling.pull) { // 預估停下來的地方：前面的關卡畫得比較長
          const v = Math.hypot(...sling.pull); const d = (v * v) / (2 * ICE); const show = Math.min(d, ramp(lv, 520, 260));
          g.strokeStyle = 'rgba(232,83,63,.6)'; g.lineWidth = 5; g.setLineDash([4, 13]); g.lineCap = 'round'; g.beginPath(); g.moveTo(SX, SY); g.lineTo(SX + (sling.pull[0] / v) * show, SY + (sling.pull[1] / v) * show); g.stroke(); g.setLineDash([]);
        }
        sling.arrow(g, SX, SY, 32);
      }
      plate(g, 14, 14, 180, 54, `你 ${score[0]}`, { size: 30, fill: '#FF9A8A' }); plate(g, 766, 14, 180, 54, `電腦 ${score[1]}`, { size: 30, fill: '#FFE27A' });
      plate(g, 390, 16, 180, 48, end > ENDS ? '延長賽' : `第 ${end} / ${ENDS} 局`, { size: 25 });
      const left = [0, 1].map((k) => { let n = 0; for (let i = thrown; i < EACH * 2; i++) if ((i % 2 ? -first : first) === (k ? -1 : 1)) n++; return n; });
      for (let i = 0; i < left[0]; i++) pic(g, ctx.img('curling/stone-1.svg'), 34 + i * 38, 92, 34); for (let i = 0; i < left[1]; i++) pic(g, ctx.img('curling/stone-2.svg'), 926 - i * 38, 92, 34);
      text(g, over ? '' : state === 'run' ? (now.who > 0 ? '按住畫面刷冰，滑得更遠' : '') : state === 'aim' ? (now.who > 0 ? '往左拉、放開' : '電腦在瞄準') : '', 480, 668, { size: 26 });
      floats.draw(g);
    },
  };
}
