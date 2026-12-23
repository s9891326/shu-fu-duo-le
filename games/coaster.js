import { Button, pic, tile } from '../js/core/kit.js';
import { bar, Floats, plate } from '../js/core/hud.js';
import { clamp, TAU, W, H } from '../js/core/util.js';

// 每一關：起點 from、終點 flag、擋路的石塊 rocks、不能畫線的地方 tape（都是 [x, y, w, h]）、
// 星星 stars、墨水長度 ink、一組走得通的畫法 way（提示和自動試玩都用它）
export { LEVELS } from '../js/core/coaster-levels.js';
import { LEVELS } from '../js/core/coaster-levels.js';

export const R = 13; // 台車的大小
const STEP = 1 / 240;
export const PLAY = { x: 0, y: 70, w: W, h: 650 };

// 平滑曲線：經過每個控制點
export function curve(pts, n = 14) {
  if (pts.length < 3) { const [a, b] = pts; return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); }
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t ** 3)));
    }
  }
  return [...out, pts.at(-1)];
}
// 把手抖修掉：先切成等距的點，再跟左右平均幾次；頭尾不動
export function smooth(s) {
  if (s.length < 3) return s;
  const far = [0];
  s.forEach((q, i) => { if (i) far.push(far[i - 1] + Math.hypot(q[0] - s[i - 1][0], q[1] - s[i - 1][1])); });
  const n = Math.max(2, Math.round(far.at(-1) / 9));
  let k = 0;
  let out = Array.from({ length: n + 1 }, (_, i) => {
    const d = (far.at(-1) * i) / n;
    while (k < s.length - 2 && far[k + 1] < d) k++;
    const t = clamp((d - far[k]) / (far[k + 1] - far[k] || 1));
    return [s[k][0] + (s[k + 1][0] - s[k][0]) * t, s[k][1] + (s[k + 1][1] - s[k][1]) * t];
  });
  for (let j = 0; j < 5; j++) out = out.map((q, i) => (i && i < n ? [0, 1].map((a) => (out[i - 1][a] + q[a] * 2 + out[i + 1][a]) / 4) : q));
  return out;
}
export const inside = ([x, y, w, h], px, py, pad = 0) => px > x - pad && px < x + w + pad && py > y - pad && py < y + h + pad;
export const edges = ([x, y, w, h]) => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]];
export const start = (level) => ({ x: level.from[0], y: level.from[1], vx: 0, vy: 0, a: 0, air: 0 });

// 往前走一小步：重力，再把陷進線裡的部分推出來
export function step(b, segs) {
  b.vy += 900 * STEP;
  b.x += b.vx * STEP;
  b.y += b.vy * STEP;
  b.air += STEP;
  for (const [x0, y0, x1, y1] of segs) {
    if (b.x < Math.min(x0, x1) - R || b.x > Math.max(x0, x1) + R || b.y < Math.min(y0, y1) - R || b.y > Math.max(y0, y1) + R) continue;
    const [dx, dy] = [x1 - x0, y1 - y0];
    const t = clamp(((b.x - x0) * dx + (b.y - y0) * dy) / (dx * dx + dy * dy || 1));
    const [nx, ny] = [b.x - x0 - dx * t, b.y - y0 - dy * t];
    const d = Math.hypot(nx, ny);
    if (d >= R || d < 0.001) continue;
    b.x += (nx / d) * (R - d);
    b.y += (ny / d) * (R - d);
    const v = (b.vx * nx + b.vy * ny) / d;
    if (v < 0) { b.vx -= (1.02 * v * nx) / d; b.vy -= (1.02 * v * ny) / d; b.hit = -v; }
    const keep = 1 - 0.05 * STEP;
    b.vx *= keep;
    b.vy *= keep;
    b.a = Math.atan2(nx, -ny);
    b.air = 0;
  }
}

export const needs = () => ({ assets: ['bg', 'cart', 'flag', 'star'].map((q) => `coaster/${q}.svg`) });

export default function coaster(ctx) {
  const level = LEVELS[ctx.level];
  const strokes = [];
  const rocks = level.rocks.flatMap(edges);
  const go = new Button(778, 12, 166, 54, '出發');
  const wipe = new Button(640, 12, 126, 54, '全擦掉');
  const floats = new Floats();
  let pen = null;
  let fresh = null; // 剛畫的這一筆，放手時修順
  let car = start(level);
  let segs = [];
  let running = false;
  let got = new Set();
  let trail = [];
  let clock = 0;
  let rest = 0;
  let slow = 0;
  let tries = 0;
  let over = false;
  let ghost = 0;
  const length = (s) => s.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - s[i - 1][0], q[1] - s[i - 1][1]) : 0), 0);
  const used = () => strokes.reduce((n, s) => n + length(s), 0);
  const tip = '用手指或滑鼠畫線當軌道，畫好按「出發」。要收集全部星星，再碰到旗子。';
  ctx.say(tip);
  const blocked = (x, y) => y < PLAY.y || level.tape.some((q) => inside(q, x, y)) || level.rocks.some((q) => inside(q, x, y));

  function extend(x, y) {
    if (!pen) return;
    const [x0, y0] = pen.at(-1);
    const d = Math.hypot(x - x0, y - y0);
    if (d < 5) return;
    const n = Math.ceil(d / 12);
    for (let i = 1; i <= n; i++) {
      const [qx, qy] = [x0 + ((x - x0) * i) / n, y0 + ((y - y0) * i) / n];
      if (blocked(qx, qy)) { pen = null; ctx.audio.thud(); return; } // 畫到不能畫的地方，筆就斷了
      if (used() > level.ink) { pen = null; ctx.audio.thud(); ctx.say('墨水用完了，擦掉一些再畫。'); return; }
      pen.push([qx, qy]);
    }
    if (Math.random() < 0.3) ctx.audio.chip();
  }
  function stop(words) {
    running = false;
    rest = 0;
    if (words) { ctx.audio.fail(); ctx.say(words); }
    car = start(level);
    got = new Set();
    ctx.setProgress(0);
  }
  function launch() {
    if (running) { stop(); ctx.audio.click(); return; }
    for (let i = strokes.length - 1; i >= 0; i--) if (strokes[i].length < 2) strokes.splice(i, 1);
    if (!strokes.length) { ctx.say('先畫一條線，台車才有路走。'); return; }
    segs = [...rocks, ...strokes.flatMap((s) => s.slice(1).map((q, i) => [...s[i], ...q]))];
    car = start(level);
    trail = [];
    got = new Set();
    slow = 0;
    running = true;
    tries++;
    ctx.audio.whoosh();
  }
  const answer = level.way;
  let botStep = 0;
  return {
    get state() { return { strokes, car, running }; },
    bot() {
      if (over || running) return null;
      if (botStep < answer.length) return { drag: answer[botStep++], n: 1 };
      botStep = 0;
      if (tries) { return { tap: wipe.mid }; }
      botStep = answer.length;
      return { tap: go.mid };
    },
    hint() { ghost = 4; ctx.say('虛線是其中一種畫法，看清楚再自己畫一次。'); },
    undo() { if (running) stop(); else if (strokes.pop()) { ctx.audio.click(); ctx.event('undo'); } },
    down(p) {
      if (go.hit(p)) { launch(); return; }
      if (wipe.hit(p)) { stop(); strokes.length = 0; ctx.audio.crumble(); return; }
      if (running || blocked(p.x, p.y)) return;
      if (used() > level.ink) { ctx.say('墨水用完了，按「反悔一步」擦掉上一筆。'); return; }
      pen = fresh = [[p.x, p.y]];
      strokes.push(pen);
    },
    move(p) { if (p.down) extend(p.x, p.y); },
    up() { pen = null; if (fresh && strokes.at(-1) === fresh) strokes.push(smooth(strokes.pop())); fresh = null; },
    update(dt) {
      clock += dt;
      ghost = Math.max(0, ghost - dt);
      floats.update(dt);
      if (!running || over) return;
      rest += dt;
      for (; rest >= STEP; rest -= STEP) {
        car.hit = 0;
        const wasAir = car.air > 0.12;
        step(car, segs);
        if (wasAir && car.hit > 90) ctx.audio.thud();
        level.stars.forEach(([x, y], i) => {
          if (got.has(i) || Math.hypot(car.x - x, car.y - y) > 44) return;
          got.add(i);
          ctx.audio.coin(got.size * 2);
          ctx.fx.sparkle(x, y, 5, 24);
          ctx.setProgress(got.size / (level.stars.length + 1));
        });
        if (Math.hypot(car.x - level.flag[0], car.y - level.flag[1] + 34) < 54) {
          if (got.size < level.stars.length) { stop(`到了，可是還有 ${level.stars.length - got.size} 顆星星沒拿。`); return; }
          over = true;
          if (tries === 1) ctx.event('firsttry');
          ctx.finish(tries === 1 ? '第一次就成功了！' : `試了 ${tries} 次，台車到站。`);
          return;
        }
      }
      const v = Math.hypot(car.vx, car.vy);
      if (!car.air) ctx.audio.loop('foam', clamp(v / 1400, 0, 0.35));
      slow = v < 14 ? slow + dt : 0;
      if (!trail.length || Math.hypot(car.x - trail.at(-1)[0], car.y - trail.at(-1)[1]) > 16) trail.push([car.x, car.y]);
      if (car.y > H + 40 || car.x < -40 || car.x > W + 40) stop('掉出去了。看看腳印，改一下軌道。');
      else if (slow > 1) stop('台車停住了，再陡一點試試。');
    },
    draw(g) {
      g.drawImage(ctx.img('coaster/bg.svg'), 0, 0, W, H);
      for (const q of level.tape) {
        g.save();
        g.beginPath();
        g.rect(...q);
        g.fillStyle = 'rgba(242,120,159,.2)';
        g.fill();
        g.clip();
        g.strokeStyle = 'rgba(232,83,63,.3)';
        g.lineWidth = 9;
        for (let k = q[0] - q[3]; k < q[0] + q[2]; k += 34) { g.beginPath(); g.moveTo(k, q[1] + q[3]); g.lineTo(k + q[3], q[1]); g.stroke(); }
        g.restore();
        g.strokeStyle = '#E8533F';
        g.lineWidth = 3;
        g.setLineDash([12, 8]);
        g.strokeRect(...q);
        g.setLineDash([]);
      }
      for (const q of level.rocks) tile(g, ...q, '#9DB0B4', { r: 4, shine: q[3] > 40 });
      g.fillStyle = 'rgba(18,52,59,.2)';
      for (const [x, y] of trail) { g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); }
      g.lineCap = g.lineJoin = 'round';
      if (ghost) {
        g.strokeStyle = `rgba(242,120,159,${Math.min(1, ghost)})`;
        g.lineWidth = 6;
        g.setLineDash([14, 14]);
        for (const s of answer) { g.beginPath(); for (const q of s) g.lineTo(...q); g.stroke(); }
        g.setLineDash([]);
      }
      for (const [w, c] of [[9, '#12343B'], [4, '#5CC3E8']]) {
        g.strokeStyle = c;
        g.lineWidth = w;
        for (const s of strokes) { g.beginPath(); for (const q of s) g.lineTo(...q); g.stroke(); }
      }
      level.stars.forEach(([x, y], i) => { if (!got.has(i)) pic(g, ctx.img('coaster/star.svg'), x, y + Math.sin(clock * 3 + i) * 3, 46); });
      pic(g, ctx.img('coaster/flag.svg'), level.flag[0] + 16, level.flag[1] - 43, 60);
      // 圖的輪子在底部，圖心要往上抬
      const up = 48 * 0.8 - 25 * 0.8 - R;
      pic(g, ctx.img('coaster/cart.svg'), car.x + Math.sin(car.a) * up, car.y - Math.cos(car.a) * up, 56, { a: car.a, flip: car.vx < -20 ? -1 : 1 });
      const left = clamp(1 - used() / level.ink);
      bar(g, 104, 28, 230, 22, left, left < 0.2 ? '#E8533F' : '#5CC3E8');
      plate(g, 16, 18, 80, 42, '墨水', { size: 24 });
      plate(g, 350, 18, 130, 42, `★ ${got.size} / ${level.stars.length}`, { size: 24, fill: '#FFCF33' });
      wipe.draw(g, { off: running, size: 25 });
      go.draw(g, { on: true, size: 30 });
      if (running) { tile(g, go.x, go.y, go.w, go.h, '#E8533F', { shine: false, r: 12 }); plate(g, go.x, go.y, go.w, go.h, '停下來', { size: 28, fill: '#E8533F', color: '#fff' }); }
      floats.draw(g);
    },
  };
}
