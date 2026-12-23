import { Scene } from '../js/core/scene.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const L = 200;
const RIGHT = 760;
const R = 28;
const ROW = R * Math.sqrt(3);
const COLS = 10;
const GUN = { x: 480, y: 652 };
const DEAD = 11; // 第幾排碰到線就輸
const SPEED = 1150;
const NEXT = { x: 370, y: 676 };

export const needs = () => ({ assets: ['shooter/bg.svg', 'shooter/host.svg', 'shooter/stone.svg', ...[1, 2, 3, 4, 5, 6].map((i) => `shooter/ball-${i}.svg`)] });

export default function shooter(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  let popped = 0;
  const colors = free ? 4 : rampInt(lv, 3, 6);
  // 幾次沒消到就壓下來一排；無限模式是每射幾次就壓一排，愈來愈快
  const patience = () => (free ? Math.max(3, 7 - Math.floor(popped / 90)) : rampInt(lv, 8, 5));
  const stones = lv < 5 || free ? 0 : ramp(lv, 0.03, 0.09);
  const guide = ramp(lv, 900, 330);
  const paints = r.shuffle([1, 2, 3, 4, 5, 6]);
  let kinds = paints.slice(0, colors);
  let odd = 0; // 第 0 排是不是往右縮半顆
  const inset = (row) => (row + odd) % 2;
  const size = (row) => COLS - inset(row);
  const at = (row, col) => [L + R + inset(row) * R + col * R * 2, R + 6 + row * ROW];
  const makeRow = (row, above, hard) => Array.from({ length: size(row) }, (_, c) => {
    if (r() < hard) return 0; // 0 是石頭
    // 讓同色容易連在一起
    return above?.[c] && r() < 0.45 ? above[c] : r.pick(kinds);
  });
  const grid = [];
  for (let i = 0; i < rampInt(lv, 4, 8); i++) grid.push(makeRow(i, grid[i - 1], i ? stones : 0));
  const floats = new Floats();
  const falling = [];
  const bursts = [];
  let shot = null;
  let aim = -Math.PI / 2;
  let misses = 0;
  let slide = 0;
  let clock = 0;
  let over = false;
  let combo = 0;
  let kick = 0;
  const alive = () => grid.flat().filter((k) => k > 0);
  let most = alive().length;
  const draw1 = () => { const left = [...new Set(alive())]; return r.pick(left.length ? left : kinds); };
  let now = draw1();
  let next = draw1();
  const scene = new Scene(ctx, (g) => {
    g.drawImage(ctx.img('shooter/bg.svg'), 0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.5)';
    g.lineWidth = 4;
    g.setLineDash([14, 12]);
    g.beginPath();
    g.moveTo(L, at(DEAD, 0)[1] - R);
    g.lineTo(RIGHT, at(DEAD, 0)[1] - R);
    g.stroke();
    g.setLineDash([]);
  });
  const tip = '瞄準後放開，三顆同色就會破。點左下角那顆可以換球。';
  ctx.say(free ? `${tip}每射幾次就會壓下來一排。` : tip);

  const near = (row, col) => {
    const s = inset(row);
    return [[row, col - 1], [row, col + 1], [row - 1, col - 1 + s], [row - 1, col + s], [row + 1, col - 1 + s], [row + 1, col + s]];
  };
  const get = (row, col) => grid[row]?.[col] ?? null;
  function flood(starts, ok) {
    const seen = new Set(starts.map(([a, b]) => `${a},${b}`));
    const todo = [...starts];
    for (const [a, b] of todo) {
      for (const [x, y] of near(a, b)) {
        const key = `${x},${y}`;
        if (seen.has(key) || get(x, y) === null || !ok(get(x, y))) continue;
        seen.add(key);
        todo.push([x, y]);
      }
    }
    return todo;
  }

  // 沿著角度飛，回傳經過的點和停下來的格子
  function trace(a, limit = 4000) {
    let x = GUN.x;
    let y = GUN.y;
    let dx = Math.cos(a);
    const dy = Math.sin(a);
    const path = [[x, y]];
    for (let d = 0; d < limit; d += 8) {
      x += dx * 8;
      y += dy * 8;
      if (x < L + R) { x = 2 * (L + R) - x; dx = -dx; path.push([x, y]); }
      if (x > RIGHT - R) { x = 2 * (RIGHT - R) - x; dx = -dx; path.push([x, y]); }
      const cell = touch(x, y);
      if (cell) { path.push([x, y]); return { path, cell }; }
    }
    path.push([x, y]);
    return { path, cell: null };
  }
  function touch(x, y) {
    let hit = y < R + 6;
    for (let i = 0; i < grid.length && !hit; i++) {
      if (Math.abs(at(i, 0)[1] - y) > R * 2) continue;
      hit = grid[i].some((k, c) => k !== null && Math.hypot(at(i, c)[0] - x, at(i, c)[1] - y) < R * 1.72);
    }
    if (!hit) return null;
    let best = null;
    let bd = 1e9;
    for (let i = Math.max(0, Math.round((y - R - 6) / ROW) - 1); i <= Math.round((y - R - 6) / ROW) + 1; i++) {
      for (let c = 0; c < size(i); c++) {
        if (get(i, c) !== null) continue;
        if (i > 0 && !near(i, c).some(([a, b]) => get(a, b) !== null)) continue;
        const d = Math.hypot(at(i, c)[0] - x, at(i, c)[1] - y);
        if (d < bd) { bd = d; best = [i, c]; }
      }
    }
    return best;
  }
  const put = ([row, col], k) => {
    while (grid.length <= row) grid.push(Array(size(grid.length)).fill(null));
    grid[row][col] = k;
  };
  function group(cell, k) { return flood([cell], (q) => q === k); }
  function loose() {
    const held = new Set(flood((grid[0] || []).map((k, c) => [0, c, k]).filter((q) => q[2] !== null), () => true).map(([a, b]) => `${a},${b}`));
    return grid.flatMap((row, i) => row.map((k, c) => [i, c, k]).filter(([, c2, k2]) => k2 !== null && !held.has(`${i},${c2}`)));
  }
  const trim = () => { while (grid.length && grid.at(-1).every((k) => k === null)) grid.pop(); };

  function press() {
    misses = 0;
    odd = 1 - odd;
    grid.unshift(makeRow(0, null, 0));
    slide = 1;
    ctx.audio.boom();
  }
  function settle(cell, k) {
    put(cell, k);
    const same = group(cell, k);
    const [x, y] = at(...cell);
    if (same.length >= 3) {
      combo++;
      same.forEach(([a, b], i) => {
        grid[a][b] = null;
        const [bx, by] = at(a, b);
        bursts.push({ x: bx, y: by, t: -i * 0.03, k });
      });
      const drop = loose();
      for (const [a, b, q] of drop) {
        grid[a][b] = null;
        const [bx, by] = at(a, b);
        falling.push({ x: bx, y: by, vx: r.range(-90, 90), vy: r.range(-160, 0), k: q });
      }
      if (drop.length) floats.add(`掉下 ${drop.length} 顆！`, clamp(x, 330, 630), y + 40, '#FFCF33', Math.min(64, 34 + drop.length * 2));
      else if (combo > 1) floats.add(`連消 ${combo} 次`, clamp(x, 330, 630), y + 40, '#fff', 34);
      if (drop.length >= 10) ctx.event('avalanche');
      ctx.audio.coin(Math.min(12, combo + drop.length));
      if (free) {
        popped += same.length + drop.length;
        ctx.score(popped);
        // 打得愈多顏色愈多
        kinds = paints.slice(0, Math.min(6, 4 + Math.floor(popped / 150)));
        misses++;
      }
    } else {
      combo = 0;
      misses++;
      ctx.audio.thud();
      if (misses >= patience() && !free) {
        press();
        ctx.say('壓下來一排了。先消得到的，再想漂亮的。');
      }
    }
    trim();
    if (free) { if (misses >= patience()) press(); while (grid.length < 4) press(); }
    most = Math.max(most, alive().length);
    const left = alive().length;
    ctx.setProgress(1 - left / most);
    if (!left) { over = true; ctx.finish('泡泡全部清光了。'); } else if (grid.length > DEAD) { over = true; ctx.fail(free ? '泡泡碰到底線了。' : `泡泡碰到底線了，還剩 ${left} 顆。`); }
    // 場上已經沒有的顏色就不要再給
    const has = new Set(alive());
    if (!over) { if (!has.has(now)) now = draw1(); if (!has.has(next)) next = draw1(); }
  }
  function swap() {
    [now, next] = [next, now];
    ctx.audio.click();
  }
  function turn(p) {
    if (p.y < GUN.y - 10) aim = clamp(Math.atan2(p.y - GUN.y, p.x - GUN.x), -Math.PI + 0.14, -0.14);
  }

  return {
    get state() {
      return {
        over, busy: Boolean(shot), GUN, now, next, NEXT,
        // 自動測試用：這個角度打得到什麼
        value(a, k = now) {
          const { cell } = trace(a);
          if (!cell) return -99;
          put(cell, k);
          const same = group(cell, k);
          let v = same.length >= 3 ? 10 + same.length : same.length - cell[0] * 0.6;
          if (same.length >= 3) {
            const keep = grid.map((row) => [...row]);
            same.forEach(([i, c]) => { grid[i][c] = null; });
            v += loose().length * 3;
            keep.forEach((row, i) => { grid[i] = row; });
          }
          grid[cell[0]][cell[1]] = null;
          trim();
          return v;
        },
      };
    },
    css: 'crosshair',
    keys: ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp'],
    key(code) { if (code === 'Space') this.up({ x: GUN.x + Math.cos(aim) * 200, y: GUN.y + Math.sin(aim) * 200 }); if (code === 'ArrowUp') swap(); },
    move: turn,
    down: turn,
    up(p) {
      if (over || shot) return;
      if (Math.hypot(p.x - NEXT.x, p.y - NEXT.y) < 44) { swap(); return; }
      if (p.y > GUN.y - 10) return;
      turn(p);
      shot = { x: GUN.x, y: GUN.y, dx: Math.cos(aim), dy: Math.sin(aim), k: now };
      now = next;
      next = draw1();
      kick = 1;
      ctx.audio.pluck();
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      kick = Math.max(0, kick - dt * 5);
      slide = Math.max(0, slide - dt * 5);
      const steer = Number(ctx.keys.has('ArrowRight')) - Number(ctx.keys.has('ArrowLeft'));
      if (steer) aim = clamp(aim + steer * dt * 1.3, -Math.PI + 0.14, -0.14);
      if (shot) {
        for (let d = SPEED * dt; d > 0 && shot; d -= 8) {
          shot.x += shot.dx * 8;
          shot.y += shot.dy * 8;
          if (shot.x < L + R) { shot.x = 2 * (L + R) - shot.x; shot.dx *= -1; ctx.audio.hit({ f: 700, t: 0.03, gain: 0.25 }); }
          if (shot.x > RIGHT - R) { shot.x = 2 * (RIGHT - R) - shot.x; shot.dx *= -1; ctx.audio.hit({ f: 700, t: 0.03, gain: 0.25 }); }
          const cell = touch(shot.x, shot.y);
          if (cell) { const { k } = shot; shot = null; settle(cell, k); }
        }
      }
      for (const b of bursts) {
        const before = b.t;
        b.t += dt;
        if (before <= 0 && b.t > 0) {
          ctx.audio.pop();
          ctx.fx.spray(b.x, b.y, 6, { color: ['#fff', '#BFE9F8'], speed: 200, r: 5, g: 200 });
          ctx.fx.add({ x: b.x, y: b.y, r: R, life: 0.3, kind: 'ring', color: '#fff' });
        }
      }
      for (let i = bursts.length - 1; i >= 0; i--) if (bursts[i].t > 0) bursts.splice(i, 1);
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i];
        f.vy += 1500 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.y > H + 40) falling.splice(i, 1);
      }
    },
    draw(g) {
      scene.draw(g);
      const push = -slide * slide * ROW;
      const low = grid.length >= DEAD - 1 && !over;
      grid.forEach((row, i) => row.forEach((k, c) => {
        if (k === null) return;
        const [x, y] = at(i, c);
        ball(g, k, x + (low ? Math.sin(clock * 30 + c) * 1.5 : 0), y + push);
      }));
      for (const b of bursts) ball(g, b.k, b.x, b.y);
      for (const f of falling) ball(g, f.k, f.x, f.y);
      if (!over && !shot) dots(g);
      g.save();
      g.translate(GUN.x, GUN.y);
      g.drawImage(ctx.img('shooter/host.svg'), -75, -52, 150, 120);
      g.rotate(aim + Math.PI / 2);
      g.fillStyle = '#FFCF33';
      g.strokeStyle = '#12343B';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-13, -40 + kick * 10);
      g.lineTo(0, -66 + kick * 10);
      g.lineTo(13, -40 + kick * 10);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
      if (!shot || shot.y < GUN.y - 60) ball(g, now, GUN.x, GUN.y);
      ball(g, next, NEXT.x, NEXT.y, 21);
      text(g, '換', NEXT.x, NEXT.y - 34, { size: 20 });
      if (shot) ball(g, shot.k, shot.x, shot.y);
      // 還能失誤幾次
      const all = patience();
      const left = all - misses;
      for (let i = 0; i < all; i++) {
        g.fillStyle = i < left ? '#fff' : 'rgba(255,255,255,.25)';
        g.strokeStyle = '#12343B';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(580 + i * 22, 684, 8, 0, TAU);
        g.fill();
        g.stroke();
      }
      plate(g, 790, 14, 154, 46, free ? `${popped} 顆` : `剩 ${alive().length} 顆`, { size: 24 });
      floats.draw(g);
    },
  };

  function ball(g, k, x, y, s = R) {
    g.drawImage(ctx.img(k ? `shooter/ball-${k}.svg` : 'shooter/stone.svg'), x - s * 1.04, y - s * 1.04, s * 2.08, s * 2.08);
  }
  function dots(g) {
    const { path } = trace(aim, guide);
    g.fillStyle = 'rgba(255,255,255,.85)';
    let skip = 60 + ((clock * 60) % 26);
    for (let i = 1; i < path.length; i++) {
      const [x0, y0] = path[i - 1];
      const [x1, y1] = path[i];
      const len = Math.hypot(x1 - x0, y1 - y0);
      for (; skip < len; skip += 26) {
        g.beginPath();
        g.arc(x0 + ((x1 - x0) * skip) / len, y0 + ((y1 - y0) * skip) / len, 4, 0, TAU);
        g.fill();
      }
      skip -= len;
    }
  }
}
