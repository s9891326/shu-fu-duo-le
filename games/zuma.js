import { COLORS, disc, INK } from '../js/core/kit.js';
import { Floats, plate } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const D = 42; // 球的直徑
const FROG = [480, 360];
const ROADS = [
  (t) => [480 + Math.cos(t * TAU * 1.55 + 2.6) * (430 - t * 215), 360 + Math.sin(t * TAU * 1.55 + 2.6) * (315 - t * 150)],
  (t) => { const k = t * 4.15; const pts = [[-20, 70], [890, 70], [890, 645], [70, 645], [70, 190], [760, 190]]; const i = Math.min(4, Math.floor(k * 5 / 4.15)); const f = (k * 5) / 4.15 - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; },
  (t) => [480 + Math.cos(t * TAU * 0.92 + 3.4) * (400 + Math.sin(t * 40) * 26), 360 + Math.sin(t * TAU * 0.92 + 3.4) * (285 + Math.sin(t * 40) * 26)],
];
export const needs = () => ({ assets: ['zuma/bg.svg', 'zuma/frog.svg'] });

export default function zuma(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  // 路線切成等距的點
  const road = [];
  { const f = ROADS[free ? 0 : lv % 3]; let last = f(0); road.push(last); for (let k = 1; k <= 6000; k++) { const q = f(k / 6000); if (Math.hypot(q[0] - last[0], q[1] - last[1]) >= 3) { road.push(q); last = q; } } }
  const LEN = (road.length - 1) * 3;
  const at = (s) => { const k = clamp(s / 3, 0, road.length - 1.001); const i = Math.floor(k); const f = k - i; return [road[i][0] + (road[i + 1][0] - road[i][0]) * f, road[i][1] + (road[i + 1][1] - road[i][1]) * f]; };
  const kinds = () => (free ? Math.min(6, 4 + Math.floor(gone / 70)) : [3, 4, 4, 4, 4, 5, 5, 5, 5, 6][lv]);
  const total = free ? Infinity : rampInt(lv, 34, 96);
  const floats = new Floats();
  let chain = []; // 由後往前：{ s, c }
  let sent = 0;
  let gone = 0;
  let shot = null;
  let now;
  let after;
  let aim = -Math.PI / 2;
  let rush = 1; // 開場先衝一段
  let combo = 0;
  let clock = 0;
  let over = false;
  let sink = 0;
  let wait = 0;
  let cool = 0;
  const left = () => { const set = new Set(chain.map((b) => b.c)); return set.size ? [...set] : [0]; };
  const pick = () => (sent < total ? r.int(0, kinds() - 1) : r.pick(left()));
  const speed = () => (free ? 24 + Math.min(110, gone * 0.1) : ramp(lv, 22, 40));
  function feed() { // 後面一直補球
    while (sent < total && (!chain.length || chain[0].s > -D)) { const last = chain[0]; const c = last && r() < 0.42 ? last.c : r.int(0, kinds() - 1); chain.unshift({ s: last ? last.s - D : 0, c, in: 1 }); sent++; }
  }
  feed();
  now = pick(); after = pick();
  ctx.say('瞄準後放開，把彩球射進去，三顆同色就消掉。點青蛙可以換球，別讓球滾進洞裡。');
  const touching = (i) => i > 0 && i < chain.length && chain[i].s - chain[i - 1].s < D + 3;
  function clear(i) { // 從第 i 顆往兩邊找同色
    if (!chain[i]) return false;
    let [a, b] = [i, i];
    while (touching(a) && chain[a - 1].c === chain[i].c) a--;
    while (touching(b + 1) && chain[b + 1].c === chain[i].c) b++;
    if (b - a < 2) return false;
    const n = b - a + 1;
    for (const q of chain.slice(a, b + 1)) ctx.fx.spray(...at(q.s), 7, { color: [COLORS[q.c], '#fff'], speed: 220, r: 6 });
    chain.splice(a, n);
    gone += n; combo++;
    ctx.audio.pop(); ctx.audio.coin(combo * 2);
    floats.add(combo > 1 ? `連鎖 ${combo}！` : `${n} 顆`, ...at(chain[a]?.s ?? chain[a - 1]?.s ?? 200), '#FFCF33', 30 + combo * 5);
    if (free) ctx.score(gone);
    ctx.setProgress(gone / (total + 6));
    // 兩邊同色就會吸回來
    if (chain[a] && chain[a - 1] && chain[a].c === chain[a - 1].c) chain[a].pull = true;
    return true;
  }
  const fire = () => { if (shot || over || cool > 0) return; const [x, y] = [FROG[0] + Math.cos(aim) * 62, FROG[1] + Math.sin(aim) * 62]; shot = { x, y, vx: Math.cos(aim) * 1050, vy: Math.sin(aim) * 1050, c: now }; now = after; after = pick(); combo = 0; cool = 0.14; ctx.audio.pluck(); };
  const swap = () => { [now, after] = [after, now]; ctx.audio.chip(); };
  let onFrog = false;
  function best() {
    let top = [-Infinity, null];
    for (const [c, sw] of [[now, false], [after, true]]) for (let i = 0; i < chain.length; i++) {
      const b = chain[i];
      if (b.s < 20) continue;
      const [x, y] = at(b.s);
      const d = Math.hypot(x - FROG[0], y - FROG[1]);
      const [x1, y1] = at(b.s + speed() * (d / 1050));
      const a = Math.atan2(y1 - FROG[1], x1 - FROG[0]);
      // 前面有沒有別的球擋住
      if (chain.some((o) => { const [p, q] = at(o.s); const along = (p - FROG[0]) * Math.cos(a) + (q - FROG[1]) * Math.sin(a); return along > 0 && along < d - D * 1.1 && Math.abs((p - FROG[0]) * Math.sin(a) - (q - FROG[1]) * Math.cos(a)) < D * 0.9; })) continue;
      let [m, n] = [i, i];
      if (b.c === c) { while (touching(m) && chain[m - 1].c === c) m--; while (touching(n + 1) && chain[n + 1].c === c) n++; }
      const run = b.c === c ? n - m + 1 : 0;
      const v = run * 40 + (run > 1 ? 60 + (chain[m - 1] && chain[n + 1] && chain[m - 1].c === chain[n + 1].c ? 50 : 0) : 0) + (b.s / LEN) * 25 - (sw ? 4 : 0) - (run ? 0 : 20);
      if (v > top[0]) top = [v, { a, sw }];
    }
    return top[1];
  }
  return {
    timed: true,
    css: 'crosshair',
    keys: ['Space'],
    key: swap,
    down(p) { if (over) return; onFrog = Math.hypot(p.x - FROG[0], p.y - FROG[1]) < 62; if (!onFrog) aim = Math.atan2(p.y - FROG[1], p.x - FROG[0]); },
    move(p) { if (!over && !onFrog) aim = Math.atan2(p.y - FROG[1], p.x - FROG[0]); },
    up() { if (over) return; if (onFrog) { onFrog = false; swap(); return; } fire(); },
    bot() { if (over || shot || cool > 0 || wait-- > 0) return null; const b = best(); wait = 9; if (!b) return null; if (b.sw) return { key: 'Space' }; return { tap: [FROG[0] + Math.cos(b.a) * 200, FROG[1] + Math.sin(b.a) * 200] }; },
    update(dt) {
      clock += dt;
      cool -= dt;
      floats.update(dt);
      if (sink) { sink += dt; for (const b of chain) b.s += 900 * dt; return; }
      if (over) return;
      feed();
      rush = Math.max(0, rush - dt * 0.55);
      const v = speed() * (1 + rush * 9);
      if (chain.length) {
        chain[0].s += v * dt;
        for (let i = 1; i < chain.length; i++) {
          const [a, b] = [chain[i - 1], chain[i]];
          if (b.pull) { // 前面整段倒退，直到碰到後面
            const back = Math.min(520 * dt, b.s - a.s - D);
            for (let k = i; k < chain.length && (k === i || chain[k].s - chain[k - 1].s < D + back + 3); k++) chain[k].s -= back;
            if (b.s - a.s <= D + 0.5) { b.pull = false; ctx.audio.click(); if (clear(i)) break; }
          }
          if (b.s < a.s + D) b.s += Math.min(a.s + D - b.s, 420 * dt + v * dt);
        }
      }
      if (shot) {
        for (let k = 0; k < 3 && shot; k++) {
          shot.x += (shot.vx * dt) / 3; shot.y += (shot.vy * dt) / 3;
          let hit = [D * 0.93, -1];
          chain.forEach((b, i) => { if (b.s < 0) return; const [x, y] = at(b.s); const d = Math.hypot(x - shot.x, y - shot.y); if (d < hit[0]) hit = [d, i]; });
          if (hit[1] >= 0) {
            const i = hit[1];
            const [x0, y0] = at(chain[i].s - 8); const [x1, y1] = at(chain[i].s + 8);
            const front = (shot.x - (x0 + x1) / 2) * (x1 - x0) + (shot.y - (y0 + y1) / 2) * (y1 - y0) > 0;
            const j = front ? i + 1 : i;
            // 插進去，前面的球往前推
            const s = front ? chain[i].s + D : chain[i].s;
            const pull = chain[j]?.pull; if (pull) chain[j].pull = false;
            chain.splice(j, 0, { s, c: shot.c, in: 0 });
            for (let q = j + 1; q < chain.length && chain[q].s < chain[q - 1].s + D; q++) chain[q].s = chain[q - 1].s + D;
            shot = null;
            ctx.audio.click();
            clear(j);
          } else if (shot.x < -30 || shot.x > W + 30 || shot.y < -30 || shot.y > H + 30) shot = null;
        }
      }
      if (sent >= total && chain.length && !chain.some((b) => b.c === now) && !shot) now = r.pick(left());
      if (sent >= total && chain.length && !chain.some((b) => b.c === after)) after = r.pick(left());
      if (!chain.length && sent >= total) { over = true; ctx.finish('整串彩球都消光了。'); return; }
      if (chain.at(-1)?.s > LEN - 12) { over = true; sink = 0.01; ctx.audio.boom(); ctx.fail(free ? '球滾進洞裡了。' : `球滾進洞裡了，還剩 ${chain.length + total - sent} 顆。`); }
    },
    draw(g) {
      g.drawImage(ctx.img('zuma/bg.svg'), 0, 0, W, H);
      g.lineCap = g.lineJoin = 'round';
      for (const [c, w] of [[INK, 58], ['#B99B6B', 50], ['#A08254', 34]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i < road.length; i += 3) g.lineTo(...road[i]); g.stroke(); }
      const [hx, hy] = road.at(-1);
      const danger = clamp((chain.at(-1)?.s || 0) / LEN * 4 - 2.8);
      disc(g, hx, hy, 36 + Math.sin(clock * 9) * danger * 5, danger > 0.1 ? '#8E2A1E' : '#2B1E18', { line: 6, shine: false });
      if (!over) { g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 4; g.setLineDash([4, 14]); g.beginPath(); g.moveTo(FROG[0] + Math.cos(aim) * 80, FROG[1] + Math.sin(aim) * 80); g.lineTo(FROG[0] + Math.cos(aim) * 330, FROG[1] + Math.sin(aim) * 330); g.stroke(); g.setLineDash([]); }
      const ball = (x, y, c, z = D / 2) => { disc(g, x, y, z, COLORS[c], { line: 3 }); g.strokeStyle = 'rgba(18,52,59,.22)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, z * 0.55, 0.3 + c, 2.4 + c); g.stroke(); };
      for (const b of chain) { if (b.s < 0 || b.s > LEN) continue; ball(...at(b.s), b.c); }
      if (shot) ball(shot.x, shot.y, shot.c);
      g.save(); g.translate(...FROG); g.rotate(aim); g.drawImage(ctx.img('zuma/frog.svg'), -75, -75, 150, 150);
      if (!over) { ball(56, 0, now, 17); ball(-26, 0, after, 12); }
      g.restore();
      plate(g, 790, 660, 160, 46, free ? `${gone} 顆` : `剩 ${chain.length + total - sent} 顆`, { size: 24 });
      floats.draw(g);
    },
  };
}
