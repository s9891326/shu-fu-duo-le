import { Scene } from '../js/core/scene.js';
import { clamp, TAU, W, H } from '../js/core/util.js';

// slots：底下幾格；need：每格要進幾顆；bumpers：會彈的大圓柱；move：圓柱會左右跑
const LEVELS = [
  { slots: 3, need: 1, bumpers: 0 }, { slots: 4, need: 1, bumpers: 0 }, { slots: 5, need: 1, bumpers: 1 },
  { slots: 5, need: 1, bumpers: 2 }, { slots: 6, need: 1, bumpers: 2 }, { slots: 4, need: 2, bumpers: 1, move: true },
  { slots: 7, need: 1, bumpers: 3 }, { slots: 6, need: 2, bumpers: 2, move: true }, { slots: 7, need: 2, bumpers: 3, move: true },
  { slots: 8, need: 2, bumpers: 3, move: true },
];
const L = 250; // 台面左牆
const R = 700; // 發射道右牆
const D = 656; // 發射道和台面中間的隔板
const ARC = { x: 475, y: 240, r: 225 };
const FLOOR = 700;
const BALL = 12;
const LANE = (D + R) / 2 + 2;
const G = 900;
const STEP = 1 / 240;

export const needs = (lv) => ({ assets: ['pachinko/bg.svg', ...Array.from({ length: LEVELS[lv].slots }, (_, i) => `pachinko/prize-${i + 1}.svg`)] });

export default function pachinko(ctx) {
  const r = ctx.rand;
  const { slots: n, need, bumpers, move } = LEVELS[ctx.level];
  const width = (D - 3 - L) / n;
  const prizes = r.shuffle(Array.from({ length: n }, (_, i) => i + 1));
  const slots = prizes.map((id, i) => ({ id, x: L + width * (i + 0.5), got: 0, pop: 0 }));
  const big = Array.from({ length: bumpers }, (_, i) => ({
    x: L + ((D - L) * (i + 1)) / (bumpers + 1), y: 270 + (i % 2) * 120, r: 22, hit: 0, phase: r() * TAU, x0: L + ((D - L) * (i + 1)) / (bumpers + 1),
  }));
  const pins = [];
  for (let row = 0; row < 7; row++) {
    const y = 205 + row * 56;
    for (let x = L + (row % 2 ? 30 : 58); x < D - 22; x += 57) {
      const q = { x: x + r.range(-3, 3), y: y + r.range(-3, 3), r: 5, hit: 0 };
      if (!big.some((b) => Math.hypot(b.x0 - q.x, b.y - q.y) < b.r + (move ? 62 : 34))) pins.push(q);
    }
  }
  for (let i = 1; i < n; i++) pins.push({ x: L + width * i, y: 612, r: 5, hit: 0 });

  const balls = [];
  let pull = 0;
  let grab = null;
  let missed = 0;
  let hint = 0;
  let clock = 0;
  const scene = new Scene(ctx, paint);
  ctx.say(need > 1 ? '往下拉再放開，把彈珠射出去。每一格都要進兩顆。' : '按住往下拉，放開就把彈珠射出去。每一格都要進一顆。');

  const waiting = () => balls.find((b) => b.rest);
  const load = () => { if (!waiting() && balls.length < 4) balls.push({ x: LANE, y: 610, vx: 0, vy: 0, rest: true, out: false, slow: 0 }); };
  load();

  function hitCircle(b, c, bounce, kick = 0) {
    const dx = b.x - c.x;
    const dy = b.y - c.y;
    const d = Math.hypot(dx, dy) || 0.01;
    if (d >= c.r + BALL) return false;
    const nx = dx / d;
    const ny = dy / d;
    b.x = c.x + nx * (c.r + BALL);
    b.y = c.y + ny * (c.r + BALL);
    const v = b.vx * nx + b.vy * ny;
    if (v < 0) {
      b.vx -= (1 + bounce) * v * nx;
      b.vy -= (1 + bounce) * v * ny;
      b.vx += nx * kick + (Math.random() - 0.5) * 24;
      b.vy += ny * kick;
      if (-v > 60) { c.hit = 1; return -v; }
    }
    return false;
  }

  function step(b) {
    b.vy += G * STEP;
    // 一直沒進到還缺的那幾格，就偷偷幫忙推一點
    if (b.out && b.y > 260 && missed > 1) {
      const goal = slots.filter((s) => s.got < need).sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
      if (goal) b.vx += clamp((goal.x - b.x) / 60, -1, 1) * Math.min(700, missed * 90) * STEP;
    }
    b.x += b.vx * STEP;
    b.y += b.vy * STEP;
    // 上面的圓弧軌道：只擋住往外的速度，讓彈珠貼著滑過去
    if (b.y < ARC.y) {
      const dx = b.x - ARC.x;
      const dy = b.y - ARC.y;
      const d = Math.hypot(dx, dy);
      if (d > ARC.r - BALL) {
        const nx = dx / d;
        const ny = dy / d;
        b.x = ARC.x + nx * (ARC.r - BALL);
        b.y = ARC.y + ny * (ARC.r - BALL);
        const v = b.vx * nx + b.vy * ny;
        if (v > 0) { b.vx -= 1.12 * v * nx; b.vy -= 1.12 * v * ny; }
      }
    }
    if (!b.out && b.x < D - 14) b.out = true;
    const wall = (x, side) => {
      if ((b.x - x) * side < BALL) {
        b.x = x + side * BALL;
        if (b.vx * side < 0) {
          if (Math.abs(b.vx) > 90) ctx.audio.hit({ f: 700, t: 0.03, gain: 0.15 });
          b.vx *= -0.5;
        }
      }
    };
    wall(L, 1);
    if (b.out) wall(D - 3, -1); // 進了台面就不會再掉回發射道
    else {
      wall(R, -1);
      if (b.y > ARC.y) wall(D + 3, 1);
      if (b.vy > 0 && b.y > 610) Object.assign(b, { x: LANE, y: 610, vx: 0, vy: 0, rest: true });
      return;
    }
    for (const c of pins) {
      const v = hitCircle(b, c, 0.5);
      if (v) ctx.audio.tone({ f: 1500 + c.y * 1.6 + Math.random() * 120, t: 0.05, gain: clamp(v / 900, 0.03, 0.16) });
    }
    for (const c of big) {
      if (hitCircle(b, c, 0.6, 210)) {
        ctx.audio.tone({ f: 520, to: 1040, t: 0.12, gain: 0.22, type: 'triangle' });
        ctx.fx.add({ x: c.x, y: c.y, r: 32, life: 0.3, kind: 'ring', color: '#FFCF33' });
      }
    }
    if (b.y > 612) {
      for (let i = 1; i < n; i++) {
        const x = L + width * i;
        if (Math.abs(b.x - x) < BALL + 3) { b.x = x + Math.sign(b.x - x || 1) * (BALL + 3); b.vx *= -0.3; }
      }
    }
    b.slow = Math.hypot(b.vx, b.vy) < 25 ? b.slow + STEP : 0;
    if (b.slow > 0.4) { b.vx = (Math.random() - 0.5) * 220; b.vy = -120; b.slow = 0; }
  }

  function land(b) {
    const s = slots[clamp(Math.floor((b.x - L) / width), 0, n - 1)];
    ctx.audio.thud();
    if (s.got < need) {
      s.got++;
      s.pop = 1;
      missed = 0;
      const total = slots.reduce((sum, q) => sum + q.got, 0);
      ctx.audio.tone({ f: 523, t: 0.1, gain: 0.22 });
      ctx.audio.tone({ f: 784, t: 0.2, gain: 0.22, delay: 0.08 });
      ctx.fx.sparkle(s.x, 655, 5, width * 0.4);
      ctx.setProgress(total / (n * need));
      if (total === n * need) setTimeout(() => ctx.finish(), 500);
    } else {
      missed++;
    }
    scene.mark(s.x - width / 2, 600, s.x + width / 2, 702);
  }

  return {
    state: { slots, need, balls, waiting },
    css: 'grab',
    hint() { hint = 1.8; },
    down(p) { if (waiting()) grab = p.y; },
    move(p) {
      if (grab === null) return;
      const before = pull;
      pull = clamp((p.y - grab) / 170);
      if (Math.floor(pull * 12) !== Math.floor(before * 12)) ctx.audio.hit({ f: 1800, q: 4, t: 0.02, gain: 0.2 });
    },
    up() {
      const b = waiting();
      if (b && grab !== null && pull > 0.06) {
        Object.assign(b, { rest: false, vy: -(940 + pull * 620) });
        ctx.audio.tone({ f: 180, to: 520, t: 0.14, gain: 0.3, type: 'triangle' });
      }
      grab = null;
      pull = 0;
    },
    update(dt) {
      clock += dt;
      hint = Math.max(0, hint - dt);
      for (const c of [...pins, ...big]) c.hit = Math.max(0, c.hit - dt * 6);
      if (move) big.forEach((c) => { c.x = c.x0 + Math.sin(clock * 1.1 + c.phase) * 28; });
      for (const s of slots) if (s.pop) { s.pop = Math.max(0, s.pop - dt * 2.5); scene.mark(s.x - width / 2, 600, s.x + width / 2, 702); }
      for (let k = Math.round(dt / STEP); k > 0; k--) for (const b of balls) if (!b.rest) step(b);
      for (let i = balls.length - 1; i >= 0; i--) {
        if (balls[i].out && balls[i].y > FLOOR - 40) land(balls.splice(i, 1)[0]);
      }
      if (!balls.some((b) => !b.out)) load();
    },
    draw(g) {
      scene.draw(g);
      for (const c of pins) {
        g.fillStyle = c.hit > 0 ? '#fff' : '#FFCF33';
        g.strokeStyle = '#12343B';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(c.x, c.y, c.r + c.hit * 2, 0, TAU);
        g.fill();
        g.stroke();
      }
      for (const c of big) {
        const s = c.r * (1 + c.hit * 0.15);
        g.lineWidth = 4;
        g.fillStyle = '#E8533F';
        g.beginPath();
        g.arc(c.x, c.y, s, 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = c.hit > 0 ? '#fff' : '#FFF3D1';
        g.beginPath();
        g.arc(c.x, c.y, s * 0.55, 0, TAU);
        g.fill();
      }
      // 彈簧拉桿
      const top = 622 + pull * 42;
      g.strokeStyle = '#12343B';
      g.lineWidth = 4;
      g.beginPath();
      for (let i = 0; i <= 8; i++) g.lineTo(LANE + (i % 2 ? 9 : -9), top + 8 + ((694 - top - 8) * i) / 8);
      g.stroke();
      g.fillStyle = '#E8533F';
      g.beginPath();
      g.roundRect(LANE - 15, top, 30, 11, 4);
      g.fill();
      g.stroke();
      for (const b of balls) {
        const y = b.rest ? 610 + pull * 42 : b.y;
        g.fillStyle = '#DCE6E8';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(b.x, y, BALL - 1, 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(b.x - 4, y - 4, 3.5, 0, TAU);
        g.fill();
      }
      if (hint > 0) {
        g.save();
        g.globalAlpha = Math.abs(Math.sin(hint * 5));
        g.strokeStyle = '#F2789F';
        g.lineWidth = 6;
        for (const s of slots) if (s.got < need) g.strokeRect(s.x - width / 2 + 4, 624, width - 8, 70);
        g.restore();
      }
    },
  };

  function paint(g) {
    g.drawImage(ctx.img('pachinko/bg.svg'), 0, 0, W, H);
    const board = () => {
      g.beginPath();
      g.moveTo(L, FLOOR);
      g.lineTo(L, ARC.y);
      g.arc(ARC.x, ARC.y, ARC.r, Math.PI, 0);
      g.lineTo(R, FLOOR);
      g.closePath();
    };
    board();
    g.fillStyle = '#FFF3D1';
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = 'rgba(242,120,159,.16)';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      g.beginPath();
      g.moveTo(453, 400);
      g.lineTo(453 + Math.cos(a) * 700, 400 + Math.sin(a) * 700);
      g.lineTo(453 + Math.cos(a + 0.26) * 700, 400 + Math.sin(a + 0.26) * 700);
      g.fill();
    }
    g.fillStyle = '#C9DADB';
    g.fillRect(D, ARC.y, R - D, FLOOR);
    slots.forEach((s, i) => {
      const x = L + width * i;
      g.fillStyle = s.got >= need ? '#FFCF33' : s.got ? '#FFE79A' : '#4E7F86';
      g.fillRect(x, 616, width, FLOOR - 616);
      const size = Math.min(width - 6, 60) * (1 + Math.sin(s.pop * Math.PI) * 0.25);
      g.globalAlpha = s.got ? 1 : 0.45;
      g.drawImage(ctx.img(`pachinko/prize-${s.id}.svg`), s.x - size / 2, 655 - size / 2, size, size);
      g.globalAlpha = 1;
      if (need > 1) {
        for (let k = 0; k < need; k++) {
          g.fillStyle = k < s.got ? '#E8533F' : 'rgba(255,255,255,.6)';
          g.beginPath();
          g.arc(s.x + (k - (need - 1) / 2) * 13, 691, 4.5, 0, TAU);
          g.fill();
        }
      }
    });
    g.fillStyle = '#12343B';
    for (let i = 1; i < n; i++) g.fillRect(L + width * i - 2.5, 612, 5, FLOOR);
    g.beginPath();
    g.roundRect(D - 3, ARC.y, 6, FLOOR, 3);
    g.fill();
    g.restore();
    board();
    g.strokeStyle = '#12343B';
    g.lineWidth = 6;
    g.stroke();
  }
}
