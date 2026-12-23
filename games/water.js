import { Scene } from '../js/core/scene.js';
import { clamp, easeOut, lerp, TAU, W, H } from '../js/core/util.js';

// colors：幾種顏色；hidden：底下幾層看不到，倒出來才知道
const LEVELS = [
  { colors: 5 }, { colors: 6 }, { colors: 7 }, { colors: 6, hidden: true }, { colors: 8 },
  { colors: 7, hidden: true }, { colors: 9 }, { colors: 8, hidden: true }, { colors: 10 }, { colors: 10, hidden: true },
];
const CAP = 4;
const COLORS = ['#E8533F', '#FFCF33', '#3E8FD8', '#4FB36B', '#F2789F', '#8A6FCB', '#F29B30', '#5CD3D9', '#8A5A2E', '#C9D94A'];

export const needs = () => ({ assets: ['water/bg.svg'] });

const topRun = (t) => {
  let n = 1;
  while (n < t.length && t[t.length - 1 - n] === t[t.length - 1]) n++;
  return t.length ? n : 0;
};
const uniform = (t) => topRun(t) === t.length;
const solved = (tubes) => tubes.every((t) => !t.length || (t.length === CAP && uniform(t)));

// 深度優先找一組解；回傳 [從, 到] 的清單，找不到就是 null
export function solve(start, limit = 30000) {
  const seen = new Set();
  const path = [];
  let steps = 0;
  function go(tubes) {
    if (solved(tubes)) return true;
    const key = tubes.map((t) => t.join('')).sort().join('|');
    if (seen.has(key) || steps++ > limit) return false;
    seen.add(key);
    const moves = [];
    const empty = tubes.findIndex((t) => !t.length);
    tubes.forEach((a, i) => {
      if (!a.length || (a.length === CAP && uniform(a))) return;
      tubes.forEach((b, j) => {
        if (i === j || b.length === CAP) return;
        if (b.length ? b.at(-1) !== a.at(-1) : j !== empty || uniform(a)) return;
        moves.push([b.length ? (uniform(b) ? 0 : 1) : 2, i, j]);
      });
    });
    moves.sort((x, y) => x[0] - y[0]);
    for (const [, i, j] of moves) {
      const n = Math.min(topRun(tubes[i]), CAP - tubes[j].length);
      const next = tubes.map((t) => t);
      next[j] = [...tubes[j], ...tubes[i].slice(-n)];
      next[i] = tubes[i].slice(0, -n);
      path.push([i, j]);
      if (go(next)) return true;
      path.pop();
    }
    return false;
  }
  return go(start) ? path : null;
}

function deal(colors, r) {
  for (;;) {
    const all = r.shuffle(Array.from({ length: colors * CAP }, (_, i) => Math.floor(i / CAP)));
    const tubes = Array.from({ length: colors }, (_, i) => all.slice(i * CAP, (i + 1) * CAP));
    tubes.push([], []);
    if (!tubes.some((t) => t.length && uniform(t)) && solve(tubes)) return tubes;
  }
}

export default function water(ctx) {
  const { colors, hidden } = LEVELS[ctx.level];
  let tubes = deal(colors, ctx.rand);
  // 每瓶從底下數上來，第幾層以上已經看過
  let known = tubes.map((t) => (hidden ? Math.max(0, t.length - 1) : 0));
  const count = tubes.length;
  const rows = count > 6 ? 2 : 1;
  const perRow = Math.ceil(count / rows);
  const TW = rows === 1 ? 88 : 72;
  const TH = rows === 1 ? 340 : 232;
  const UNIT = (TH - 34) / CAP;
  const spots = tubes.map((_, i) => {
    const row = Math.floor(i / perRow);
    const n = row === rows - 1 ? count - perRow * (rows - 1) : perRow;
    const gap = Math.min(150, 840 / n);
    return { x: W / 2 + ((i % perRow) - (n - 1) / 2) * gap, y: rows === 1 ? 560 : row ? 672 : 352, lift: 0, cap: 0 };
  });
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('water/bg.svg'), 0, 0, W, H));
  const past = [];
  let plan = null; // 提示用的解法，照著走就不用重算，也不會繞圈
  let picked = -1;
  let pour = null;
  let hint = null;
  let clock = 0;
  ctx.say(hidden ? '看不到的那幾層，倒出上面的才會知道是什麼顏色。' : '點一瓶，再點另一瓶倒過去。同樣的顏色才能疊在一起。');

  const done = (t) => t.length === CAP && uniform(t);
  function progress() {
    // 同色相鄰的對數，全部歸位時剛好是滿的
    const pairs = tubes.reduce((s, t) => s + t.reduce((n, c, i) => n + (i && t[i - 1] === c ? 1 : 0), 0), 0);
    ctx.setProgress(solved(tubes) ? 1 : Math.min(0.99, pairs / (colors * (CAP - 1))));
  }
  progress();

  function next() {
    if (solved(tubes)) return null;
    plan ||= solve(tubes);
    return plan?.[0] ?? null;
  }

  function settle() {
    if (!pour) return;
    const { from, to } = pour;
    pour = null;
    if (tubes[from].length) known[from] = Math.min(known[from], tubes[from].length - 1);
    if (done(tubes[to])) {
      ctx.audio.step();
      ctx.fx.sparkle(spots[to].x, spots[to].y - TH / 2, 8, 50);
    }
    progress();
    if (solved(tubes)) setTimeout(() => ctx.finish(), 350);
  }

  function tryPour(from, to) {
    const a = tubes[from];
    const b = tubes[to];
    if (b.length === CAP || (b.length && b.at(-1) !== a.at(-1))) return false;
    // 看不到的那幾層就算同色也先不倒，不然會洩漏答案
    const run = Math.min(topRun(a), a.length - known[from]);
    const n = Math.min(run, CAP - b.length);
    past.push({ tubes, known: [...known] });
    pour = { from, to, n, t: 0, a, b, color: a.at(-1) };
    tubes = tubes.map((t, i) => (i === from ? a.slice(0, -n) : i === to ? [...b, ...a.slice(-n)] : t));
    if (!b.length) known[to] = 0;
    if (plan && plan[0]?.[0] === from && plan[0][1] === to) {
      // 底下同色的還沒露出來，同一步要再倒一次
      if (n === CAP - b.length || n === topRun(a)) plan.shift();
    } else plan = null;
    hint = null;
    return true;
  }

  return {
    get state() { return { tubes, spots, TH, next, busy: !!pour }; },
    hint() {
      settle();
      const step = next();
      if (step) hint = { from: step[0], to: step[1], t: 2.6 };
      else if (!solved(tubes)) ctx.say('照現在這樣走不通了，按「反悔一步」退幾步看看。');
    },
    undo() {
      settle();
      const last = past.pop();
      if (!last) return;
      ctx.event('undo');
      tubes = last.tubes;
      known = last.known;
      plan = null;
      picked = -1;
      hint = null;
      ctx.audio.thud();
      progress();
    },
    down(p) {
      settle(); // 上一次還沒倒完就直接完成，不用等
      const i = spots.findIndex((s) => Math.abs(p.x - s.x) < TW / 2 + 14 && p.y < s.y + 16 && p.y > s.y - TH - 34);
      if (i < 0) { picked = -1; return; }
      if (picked < 0) {
        if (tubes[i].length && !done(tubes[i])) {
          picked = i;
          ctx.audio.tone({ f: 660, t: 0.07, gain: 0.2 });
        }
      } else if (picked === i) {
        picked = -1;
      } else if (tryPour(picked, i)) {
        picked = -1;
      } else {
        // 倒不進去就改拿這一瓶
        ctx.audio.tone({ f: 200, to: 160, t: 0.08, gain: 0.15 });
        picked = tubes[i].length && !done(tubes[i]) ? i : -1;
      }
    },
    update(dt) {
      clock += dt;
      if (hint) { hint.t -= dt; if (hint.t <= 0) hint = null; }
      spots.forEach((s, i) => {
        s.lift += ((picked === i ? 24 : 0) - s.lift) * Math.min(1, dt * 18);
        s.cap = clamp(s.cap + (done(tubes[i]) && !(pour?.to === i) ? dt * 5 : -dt * 8));
      });
      if (pour) {
        pour.t += dt / (0.55 + pour.n * 0.09);
        if (pour.t > 0.3 && pour.t < 0.8) ctx.audio.loop('foam', 0.35);
        if (pour.t >= 1) settle();
      }
    },
    draw(g) {
      scene.draw(g);
      spots.forEach((s, i) => { if (pour?.from !== i) tube(g, i); });
      if (pour) tube(g, pour.from);
      if (hint) {
        g.save();
        g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(hint.t * 4));
        g.strokeStyle = '#F2789F';
        g.lineWidth = 7;
        for (const i of [hint.from, hint.to]) {
          g.beginPath();
          g.roundRect(spots[i].x - TW / 2 - 9, spots[i].y - TH - 9, TW + 18, TH + 18, 30);
          g.stroke();
        }
        g.fillStyle = '#F2789F';
        const a = spots[hint.from];
        g.beginPath();
        g.moveTo(a.x - 16, a.y - TH - 44);
        g.lineTo(a.x + 16, a.y - TH - 44);
        g.lineTo(a.x, a.y - TH - 18);
        g.fill();
        g.restore();
      }
    },
  };

  function shape(g, grow = 0) {
    const w = TW / 2 + grow;
    g.beginPath();
    g.moveTo(-w, -TH);
    g.lineTo(-w, -w);
    g.arc(0, -w + grow, w, Math.PI, 0, true);
    g.lineTo(w, -TH);
  }

  function tube(g, i) {
    const s = spots[i];
    let x = s.x;
    let y = s.y - s.lift;
    let tilt = 0;
    let bands = tubes[i].map((c, k) => ({ c, h: 1, seen: k >= known[i] }));
    let stream = null;
    if (pour && (pour.from === i || pour.to === i)) {
      const flow = clamp((pour.t - 0.3) / 0.5);
      const old = pour.from === i ? pour.a : pour.b;
      const keep = pour.from === i ? old.length - pour.n : old.length;
      bands = old.slice(0, keep).map((c, k) => ({ c, h: 1, seen: k >= known[i] }));
      bands.push({ c: pour.color, h: pour.n * (pour.from === i ? 1 - flow : flow), seen: true });
      if (pour.from === i) {
        const to = spots[pour.to];
        const go = easeOut(clamp(pour.t < 0.8 ? pour.t / 0.3 : (1 - pour.t) / 0.2));
        const side = to.x >= s.x ? 1 : -1;
        const filled = bands.reduce((n, b) => n + b.h, 0) * UNIT;
        // 傾到液面剛好碰到瓶口
        const want = Math.atan2(TH - filled, TW / 2) * 0.98;
        tilt = side * want * go;
        // 瓶口對準目標瓶的上方
        const lipX = to.x - side * 6;
        const lipY = to.y - TH - 26;
        const ex = lipX - (Math.sin(tilt) * TH + side * Math.cos(tilt) * (TW / 2));
        const ey = lipY + Math.cos(tilt) * TH - side * Math.sin(tilt) * (TW / 2);
        x = lerp(s.x, ex, go);
        y = lerp(s.y - 24, ey, go);
        if (flow > 0 && flow < 1) stream = { x: lipX, y: lipY, to: to.y - 8 - (pour.b.length + pour.n * flow) * UNIT };
      }
    }
    if (stream) {
      g.fillStyle = COLORS[pour.color];
      g.beginPath();
      g.roundRect(stream.x - 5, stream.y - 4, 10, stream.to - stream.y + 8, 5);
      g.fill();
    }
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    shape(g);
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.fill();
    g.save();
    g.clip();
    // 每一層的水面永遠是水平的：從最上層開始鋪，下面的蓋上去
    let level = 8 + bands.reduce((n, b) => n + b.h, 0) * UNIT;
    for (const b of [...bands].reverse()) {
      if (b.h > 0) {
        g.save();
        g.translate(0, -level);
        g.rotate(-tilt);
        g.fillStyle = b.seen ? COLORS[b.c] : '#7C8F96';
        g.fillRect(-TH * 1.5, 0, TH * 3, TH * 2);
        g.fillStyle = 'rgba(255,255,255,.28)';
        g.fillRect(-TH * 1.5, 0, TH * 3, 5);
        g.restore();
      }
      level -= b.h * UNIT;
    }
    if (!tilt) {
      bands.forEach((b, k) => { if (b.h === 1) mark(g, b, -8 - (k + 0.5) * UNIT); });
    }
    g.fillStyle = 'rgba(18,52,59,.1)';
    g.fillRect(TW / 2 - 13, -TH, 13, TH);
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.beginPath();
    g.roundRect(-TW / 2 + 9, -TH + 18, 8, TH * 0.62, 4);
    g.fill();
    g.strokeStyle = '#12343B';
    g.lineWidth = 5;
    g.lineJoin = 'round';
    shape(g);
    g.stroke();
    g.fillStyle = '#F4FAFA';
    g.beginPath();
    g.roundRect(-TW / 2 - 7, -TH - 7, TW + 14, 14, 7);
    g.fill();
    g.stroke();
    if (s.cap > 0) {
      g.globalAlpha = s.cap;
      g.translate(0, (s.cap - 1) * 30);
      g.fillStyle = '#C98B4E';
      g.beginPath();
      g.roundRect(-TW / 2 + 8, -TH - 26, TW - 16, 30, 7);
      g.fill();
      g.stroke();
    }
    g.restore();
  }

  // 每種顏色配一個圖案，分不清顏色也能玩
  function mark(g, b, y) {
    const r = TW * 0.17;
    g.save();
    g.translate(0, y);
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.strokeStyle = 'rgba(255,255,255,.75)';
    g.lineWidth = r * 0.45;
    g.lineCap = 'round';
    g.beginPath();
    const poly = (n, inner = 1, turn = -Math.PI / 2) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + turn;
        const d = r * (i % 2 ? inner : 1);
        g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      g.closePath();
    };
    if (!b.seen) {
      g.fillStyle = '#F4FAFA';
      for (const k of [-1, 0, 1]) { g.moveTo(k * r + 3, 0); g.arc(k * r, 0, 3.5, 0, TAU); }
      g.fill();
    } else if (b.c === 0) { g.arc(0, 0, r * 0.85, 0, TAU); g.fill(); }
    else if (b.c === 1) { poly(10, 0.45); g.fill(); }
    else if (b.c === 2) { poly(3); g.fill(); }
    else if (b.c === 3) { g.rect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5); g.fill(); }
    else if (b.c === 4) { g.moveTo(0, r); g.bezierCurveTo(-r * 1.9, -r * 0.3, -r * 0.7, -r * 1.5, 0, -r * 0.4); g.bezierCurveTo(r * 0.7, -r * 1.5, r * 1.9, -r * 0.3, 0, r); g.fill(); }
    else if (b.c === 5) { g.arc(0, 0, r * 0.7, 0, TAU); g.stroke(); }
    else if (b.c === 6) { g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, -r); g.lineTo(0, r); g.stroke(); }
    else if (b.c === 7) { poly(4); g.fill(); }
    else if (b.c === 8) { g.moveTo(-r, -r * 0.5); g.lineTo(r, -r * 0.5); g.moveTo(-r, r * 0.5); g.lineTo(r, r * 0.5); g.stroke(); }
    else { g.arc(0, 0, r, 0.6, TAU - 0.6); g.arc(r * 0.45, 0, r * 0.75, TAU - 0.9, 0.9, true); g.fill(); }
    g.restore();
  }
}
