import { Scene } from '../js/core/scene.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, TAU, W, H } from '../js/core/util.js';

const COLS = 20;
const ROWS = 15;
const S = 42;
const X0 = 60;
const Y0 = 78;
// goal：吃幾顆；wall：撞到圍籬會不會輸（前面幾關會從另一邊鑽出來）；rocks：石頭數
const LEVELS = [
  { goal: 16, rocks: 5 }, { goal: 18, wall: true }, { goal: 20, rocks: 10 }, { goal: 22, wall: true, rocks: 6 }, { goal: 24, wall: true, rocks: 10 },
  { goal: 28, rocks: 18 }, { goal: 28, wall: true, rocks: 14 }, { goal: 30, wall: true, rocks: 16 }, { goal: 34, wall: true, rocks: 20 }, { goal: 40, wall: true, rocks: 24 },
];
const FOOD = ['m-3', 'm-5', 'm-6', 'm-7', 'm-2'];
const DIRS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };

export const needs = () => ({ assets: ['snake/bg.svg', 'snake/head.svg', 'snake/dead.svg', 'onestroke/rock.svg', 'merge/m-10.svg', ...FOOD.map((f) => `merge/${f}.svg`)] });

export default function snake(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  const { goal, wall = false, rocks: count = 0 } = free ? { goal: Infinity, wall: true, rocks: 6 } : LEVELS[lv];
  const pace = () => (free ? Math.max(0.075, 0.15 - ate * 0.0012) : ramp(lv, 0.165, 0.105)); // 走一格要幾秒
  const key = (x, y) => y * COLS + x;
  const body = [[8, 7], [7, 7], [6, 7], [5, 7]]; // 第一個是頭
  const rocks = new Set();
  for (let n = 0; n < 500 && rocks.size < count; n++) {
    const [x, y] = [r.int(1, COLS - 2), r.int(1, ROWS - 2)];
    if (Math.abs(y - 7) < 2 && x < 15) continue;
    // 石頭之間留路，不會圍出死巷
    let close = false;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (rocks.has(key(x + a, y + b))) close = true;
    if (!close) rocks.add(key(x, y));
  }
  const floats = new Floats();
  let dir = [1, 0];
  const queue = [];
  let t = 0;
  let ate = 0;
  let grow = 0;
  let food = null;
  let bonus = null;
  let over = false;
  let dead = 0;
  let clock = 0;
  let gulp = [];
  let from = null;
  let tail = body.at(-1);
  const scene = new Scene(ctx, (g) => {
    g.drawImage(ctx.img('snake/bg.svg'), 0, 0, W, H);
    for (const k of rocks) g.drawImage(ctx.img('onestroke/rock.svg'), X0 + (k % COLS) * S - 1, Y0 + Math.floor(k / COLS) * S - 1, S + 2, S + 2);
  });
  ctx.say(`${free ? '一直吃，看能長到多長，愈吃走得愈快。' : `吃 ${goal} 顆水果。`}用方向鍵，或往想去的方向滑動。${wall ? '撞到圍籬會輸。' : '圍籬可以穿過去，從另一邊出來。'}`);

  function empty() {
    const used = new Set([...rocks, ...body.map((q) => key(...q))]);
    if (food) used.add(key(food.x, food.y));
    const free = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!used.has(key(x, y))) free.push([x, y]);
    return r.pick(free);
  }
  const put = () => { const q = empty(); if (!q) { over = true; ctx.finish('整個菜園都被你佔滿了。'); return; } const [x, y] = q; food = { x, y, img: r.pick(FOOD), t: 0 }; };
  put();

  function turn(d) {
    const last = queue.at(-1) || dir;
    if (queue.length > 2 || (d[0] === last[0] && d[1] === last[1]) || (d[0] === -last[0] && d[1] === -last[1])) return;
    queue.push(d);
  }
  function crash(words) {
    over = true;
    dead = 1;
    ctx.audio.boom();
    ctx.audio.hurt();
    const [x, y] = mid(body[0]);
    ctx.fx.spray(x, y, 20, { color: ['#FFCF33', '#fff', '#6CBF4B'], speed: 300, kind: 'star', r: 15 });
    ctx.fail(free ? `${words}了，身體有 ${body.length} 節。` : `${words}，吃了 ${ate} 顆，還差 ${Math.max(1, goal - ate)} 顆。`);
  }
  const mid = ([x, y]) => [X0 + (x + 0.5) * S, Y0 + (y + 0.5) * S];

  function step() {
    if (queue.length) dir = queue.shift();
    let x = body[0][0] + dir[0];
    let y = body[0][1] + dir[1];
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) {
      if (wall) { crash('撞到圍籬'); return; }
      x = (x + COLS) % COLS;
      y = (y + ROWS) % ROWS;
    }
    if (rocks.has(key(x, y))) { crash('撞到石頭'); return; }
    if (body.some((q, i) => q[0] === x && q[1] === y && (i < body.length - 1 || grow))) { crash('咬到自己'); return; }
    body.unshift([x, y]);
    if (grow) grow--; else tail = body.pop();
    gulp = gulp.map((i) => i + 1).filter((i) => i < body.length);
    const eat = (n) => {
      ate = Math.min(goal, ate + n);
      grow += n;
      gulp.push(0);
      ctx.audio.pop();
      ctx.audio.coin(ate % 12);
      const [px, py] = mid([x, y]);
      ctx.fx.spray(px, py, 9, { color: ['#E8533F', '#FFCF33', '#fff'], speed: 200, r: 6 });
      if (n > 1) floats.add(`大西瓜 +${n}`, px, py - 24, '#FFCF33', 36);
      ctx.setProgress(ate / goal);
      if (free) ctx.score(ate);
      if (ate >= goal) { over = true; ctx.finish('吃飽了，準備結蛹變蝴蝶。'); }
    };
    if (x === food.x && y === food.y) {
      eat(1);
      if (over) return;
      put();
      const spare = ate % 6 === 0 && !bonus && empty();
      if (spare) { const [bx, by] = spare; bonus = { x: bx, y: by, t: 7 }; }
    } else if (bonus && x === bonus.x && y === bonus.y) { bonus = null; eat(3); }
  }

  return {
    get state() { return { body, food, rocks, dir, over, COLS, ROWS, wall, turn, key, t }; },
    timed: true,
    css: 'pointer',
    keys: Object.keys(DIRS),
    key(code) { turn(DIRS[code]); },
    down(p) { from = [p.x, p.y]; },
    move(p) {
      if (!p.down || !from) return;
      const dx = p.x - from[0];
      const dy = p.y - from[1];
      if (Math.hypot(dx, dy) < 34) return;
      turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
      from = [p.x, p.y]; // 不用放手，可以一路轉彎
    },
    up(p) {
      // 沒有滑動就當作點方向：往頭的左右或上下轉
      if (from && Math.hypot(p.x - from[0], p.y - from[1]) < 10) {
        const [hx, hy] = mid(body[0]);
        const last = queue.at(-1) || dir;
        turn(last[0] ? [0, Math.sign(p.y - hy) || 1] : [Math.sign(p.x - hx) || 1, 0]);
      }
      from = null;
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (dead) dead = Math.max(0.001, dead - dt);
      food.t = Math.min(1, food.t + dt * 5);
      if (over) return;
      if (bonus) { bonus.t -= dt; if (bonus.t <= 0) bonus = null; }
      t += dt / pace();
      while (t >= 1 && !over) { t -= 1; step(); }
    },
    draw(g) {
      scene.draw(g);
      const s = S * 1.15 * (0.4 + food.t * 0.6) * (1 + Math.sin(clock * 5) * 0.05);
      const [fx, fy] = mid([food.x, food.y]);
      g.drawImage(ctx.img(`merge/${food.img}.svg`), fx - s / 2, fy - s / 2, s, s);
      if (bonus && (bonus.t > 2 || Math.sin(clock * 20) > 0)) {
        const [bx, by] = mid([bonus.x, bonus.y]);
        const b = S * 1.5 * (1 + Math.sin(clock * 8) * 0.07);
        g.drawImage(ctx.img('merge/m-10.svg'), bx - b / 2, by - b / 2, b, b);
      }
      g.save();
      g.beginPath();
      g.rect(X0 - 4, Y0 - 4, COLS * S + 8, ROWS * S + 8);
      g.clip();
      // 每一節往前一節滑過去，看起來才不會一格一格跳
      const k = over ? 1 : clamp(t);
      const spot = (i) => {
        const a = mid(i + 1 < body.length ? body[i + 1] : tail);
        const b = mid(body[i]);
        if (Math.abs(a[0] - b[0]) > S * 2 || Math.abs(a[1] - b[1]) > S * 2) return b; // 穿牆那一節不補間
        return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
      };
      for (let i = body.length - 1; i > 0; i--) {
        const [x, y] = spot(i);
        const big = (gulp.includes(i) ? 1.22 : 1) * (i === body.length - 1 ? 0.8 : 1);
        g.fillStyle = dead ? '#B9C9A8' : i % 2 ? '#8CD05F' : '#5FAE3F';
        g.strokeStyle = '#12343B';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x, y + Math.sin(clock * 9 - i * 0.9) * 1.5, S * 0.43 * big, 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,.4)';
        g.beginPath();
        g.arc(x - 6, y - 7, 4.5, 0, TAU);
        g.fill();
      }
      const [x, y] = spot(0);
      g.save();
      g.translate(x, y);
      if (dir[0] < 0) g.scale(-1, 1);
      else if (dir[1]) g.rotate((dir[1] * Math.PI) / 2);
      g.drawImage(ctx.img(dead ? 'snake/dead.svg' : 'snake/head.svg'), -30, -30, 60, 60);
      g.restore();
      g.restore();
      plate(g, 400, 10, 160, 48, free ? `${ate} 顆` : `${ate} / ${goal} 顆`, { size: 26, fill: '#FFF3D1' });
      if (bonus) text(g, `西瓜 ${Math.ceil(bonus.t)}`, 640, 35, { size: 26 });
      floats.draw(g);
    },
  };
}
