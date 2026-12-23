import { Scene } from '../js/core/scene.js';
import { clamp, lerp, ramp, TAU, W, H } from '../js/core/util.js';

// 每一關是一種材質。soft：愈大愈軟；keep：被拉開之後維持形狀的程度；bits：一開始就混在裡面的東西
const LEVELS = [
  { a: '#7FE8C4', b: '#2FB58C', alpha: 0.82, soft: 0.5, keep: 0.5 },
  { a: '#FFC4D6', b: '#F2789F', alpha: 0.98, soft: 0.6, keep: 0.8 },
  { a: '#FFD766', b: '#E8982A', alpha: 0.8, soft: 0.9, keep: 1.4 },
  { a: '#A8E6FA', b: '#3FA9D8', alpha: 0.75, soft: 0.45, keep: 0.4, bits: ['bubble', 34] },
  { a: '#C9A6F2', b: '#8A5FCB', alpha: 0.85, soft: 0.5, keep: 0.6, bits: ['bead', 46] },
  { a: '#FFF3F8', b: '#C5DDF7', alpha: 1, soft: 0.25, keep: 1.8, crunch: true },
  { a: '#B7D968', b: '#6E9A3A', alpha: 0.98, soft: 0.65, keep: 1, swirl: '#FFF7E0' },
  { a: '#FFB38A', b: '#F0705A', alpha: 0.9, soft: 0.4, keep: 1.2, bits: ['fruit', 16], crunch: true },
  { a: '#5B56B8', b: '#23235E', alpha: 0.96, soft: 0.6, keep: 0.7, bits: ['glitter', 90] },
  { a: '#FF9EC4', b: '#7FD8F2', alpha: 0.92, soft: 0.75, keep: 0.8, rainbow: true, bits: ['glitter', 40] },
];
const N = 44;
const MAT = [72, 52, 888, 568];
const R0 = 165;
const JARS = ['glitter', 'bead', 'fruit', 'star', 'charm'];
const CANDY = ['#FFCF33', '#F2789F', '#5CC3E8', '#7CC46A', '#FFFFFF', '#B497D6'];

export const needs = () => ({
  assets: ['slime/bg.svg', ...[1, 2, 3, 4].map((i) => `slime/jar-${i}.svg`), ...[1, 2, 3, 4, 5, 6].map((i) => `slime/charm-${i}.svg`)], tools: ['hand'],
});

export default function slime(ctx) {
  const r = ctx.rand;
  const kind = LEVELS[ctx.level];
  const GOAL = ramp(ctx.level, 5200, 11000);
  const pts = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * TAU;
    const d = R0 * (1 + Math.sin(a * 3 + 1) * 0.05);
    return { x: 480 + Math.cos(a) * d * 1.25, y: 312 + Math.sin(a) * d * 0.9, vx: 0, vy: 0, rx: Math.cos(a) * d * 1.25, ry: Math.sin(a) * d * 0.9, cx: Math.cos(a) * R0 * 1.12, cy: Math.sin(a) * R0 * 0.92, w: 0, ox: 0, oy: 0 };
  });
  const bits = [];
  let center = [480, 312];
  let held = false;
  let grab = [0, 0];
  let work = 0;
  let spent = 0;
  let last = 0;
  let hint = 0;
  let clock = 0;
  const jars = JARS.map((id, i) => ({ id, x: 200 + i * 140, y: 654, bump: 0, charm: 1 }));
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('slime/bg.svg'), 0, 0, W, H));
  ctx.say('拉長、壓扁、戳一戳都可以。點下面的罐子會加料進去。');

  const areaOf = () => {
    let s = 0;
    for (let i = 0; i < N; i++) { const a = pts[i]; const b = pts[(i + 1) % N]; s += a.x * b.y - b.x * a.y; }
    return s / 2;
  };
  const A0 = areaOf();

  function sprinkle(id, n, from = null) {
    for (let i = 0; i < n && bits.length < 190; i++) {
      bits.push({
        id, a: r() * N, d: Math.sqrt(r()) * 0.84, rot: r() * TAU, c: r.int(0, CANDY.length - 1), s: r.range(0.75, 1.25), n: r.int(1, 6), t: from ? -i * 0.03 : 1, from,
      });
    }
  }
  if (kind.bits) sprinkle(...kind.bits);

  const inside = (x, y) => {
    let hit = false;
    for (let i = 0, j = N - 1; i < N; j = i++) {
      const a = pts[i];
      const b = pts[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  };

  function release(pop = false) {
    if (!held) return;
    held = false;
    for (const p of pts) p.w = 0;
    if (pop) {
      ctx.audio.pop();
      navigator.vibrate?.(10);
    } else ctx.audio.tone({ f: 260, to: 150, t: 0.12, gain: 0.18 });
  }

  return {
    endless: true, // 捏夠了會過關，但想繼續捏就繼續
    get state() { return { pts, jars, center }; },
    get cursor() { return 'hand'; },
    hint() { hint = 1.8; },
    down(p) {
      const jar = jars.find((q) => Math.abs(p.x - q.x) < 62 && p.y > 592);
      if (jar) {
        jar.bump = 1;
        sprinkle(jar.id, { glitter: 26, bead: 14, fruit: 5, star: 8, charm: 1 }[jar.id], [jar.x, jar.y - 40]);
        if (jar.id === 'charm') { bits.at(-1).n = jar.charm; jar.charm = (jar.charm % 6) + 1; }
        for (let i = 0; i < 4; i++) ctx.audio.hit({ f: 2600 + r() * 2200, q: 5, t: 0.04, gain: 0.22, delay: i * 0.05 });
        return;
      }
      const near = Math.min(...pts.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
      if (!inside(p.x, p.y) && near > 46) return;
      held = true;
      last = 0;
      grab = [p.x, p.y];
      const span = 95;
      for (const q of pts) {
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        q.w = Math.exp(-((Math.max(0, d - near * 0.75) / span) ** 2));
        q.ox = q.x - p.x;
        q.oy = q.y - p.y;
        // 戳下去：旁邊會鼓起來
        const k = Math.max(0, 1 - d / 190) * 240;
        q.vx += (q.ox / (d || 1)) * k;
        q.vy += (q.oy / (d || 1)) * k;
      }
      ctx.audio.tone({ f: 170, to: 240, t: 0.1, gain: 0.25 });
      ctx.audio.hit({ f: 700, q: 0.8, t: 0.07, gain: 0.2 });
      ctx.fx.add({ x: p.x, y: p.y, r: 34, life: 0.3, kind: 'ring', color: 'rgba(255,255,255,.8)' });
    },
    up() { release(); },
    update(dt, p) {
      clock += dt;
      hint = Math.max(0, hint - dt);
      for (const j of jars) j.bump = Math.max(0, j.bump - dt * 4);
      for (const b of bits) {
        if (b.t < 1) {
          const before = b.t;
          b.t = Math.min(1, b.t + dt * 1.8);
          if (before < 1 && b.t >= 1 && !(b.c % 3)) ctx.audio.tone({ f: 500 + r() * 300, to: 300, t: 0.04, gain: 0.08 });
        }
      }
      const h = Math.min(dt, 1 / 30) / 2;
      for (let s = 0; s < 2; s++) simulate(h, p);

      if (held) {
        const d = p.segs.reduce((n, [a, b, c, e]) => n + Math.hypot(c - a, e - b), 0);
        work += d;
        const reach = Math.hypot(p.x - center[0], p.y - center[1]);
        ctx.audio.loop('wipe', clamp(p.speed / 1300) * 0.5);
        last += d;
        if (last > (kind.crunch ? 26 : 90)) {
          last = 0;
          if (kind.crunch) ctx.audio.chip();
          else ctx.audio.tone({ f: 130 + reach * 0.5, to: 110 + reach * 0.7, t: 0.07, gain: 0.1 });
        }
        if (reach > 430) release(true); // 拉太長，啵一聲彈回去
      }
      if (work + spent < GOAL || !this.done) ctx.setProgress((work + spent) / GOAL);
      if (work + spent >= GOAL && !this.done) {
        this.done = true;
        ctx.finish();
        ctx.say('捏得很舒服了。想繼續玩也可以，不用急著走。');
      }
    },
    draw(g) {
      scene.draw(g);
      blob(g);
      for (const j of jars) {
        const k = 1 + Math.sin(j.bump * Math.PI) * 0.14;
        if (j.id === 'charm') {
          g.fillStyle = '#FFF3D1';
          g.strokeStyle = '#12343B';
          g.lineWidth = 5;
          g.beginPath();
          g.roundRect(j.x - 46, j.y - 44, 92, 92, 18);
          g.fill();
          g.stroke();
          g.drawImage(ctx.img(`slime/charm-${j.charm}.svg`), j.x - 32 * k, j.y + 2 - 32 * k, 64 * k, 64 * k);
        } else {
          g.drawImage(ctx.img(`slime/jar-${JARS.indexOf(j.id) + 1}.svg`), j.x - 57 * k, j.y - 57 * k, 114 * k, 114 * k);
        }
        if (hint > 0) {
          g.save();
          g.globalAlpha = Math.abs(Math.sin(hint * 5));
          g.strokeStyle = '#F2789F';
          g.lineWidth = 7;
          g.beginPath();
          g.roundRect(j.x - 60, j.y - 58, 120, 116, 18);
          g.stroke();
          g.restore();
        }
      }
    },
  };

  function simulate(dt, p) {
    let cx = 0;
    let cy = 0;
    for (const q of pts) { cx += q.x; cy += q.y; }
    cx /= N;
    cy /= N;
    center = [cx, cy];
    const area = areaOf();
    const push = clamp((A0 - area) / A0, -0.6, 0.6) * 34000;
    const stiff = lerp(95, 26, kind.soft) * (held ? 0.45 : 1);
    // 往哪邊拉，那一側就跟著手走，另一側留在原地
    const pull = Math.hypot(p.x - grab[0], p.y - grab[1]);
    const lean = Math.min(1, pull / 110);
    for (const q of pts) {
      const cos = pull ? (q.ox * (p.x - grab[0]) + q.oy * (p.y - grab[1])) / (pull * (Math.hypot(q.ox, q.oy) || 1)) : 0;
      q.f = held ? q.w * lerp(1, clamp(0.5 + cos * 0.7), lean) : 0;
    }
    for (let i = 0; i < N; i++) {
      const q = pts[i];
      const a = pts[(i + N - 1) % N];
      const b = pts[(i + 1) % N];
      // 回到記得的形狀、和鄰居保持平滑、體積不變
      let fx = (cx + q.rx - q.x) * stiff + ((a.x + b.x) / 2 - q.x) * 420;
      let fy = (cy + q.ry - q.y) * stiff + ((a.y + b.y) / 2 - q.y) * 420;
      const nx = b.y - a.y;
      const ny = a.x - b.x;
      const nl = Math.hypot(nx, ny) || 1;
      fx += (nx / nl) * push;
      fy += (ny / nl) * push;
      if (!held) { fx += (480 - cx) * 5; fy += (312 - cy) * 5; }
      // 沒被抓住的那一頭黏在墊子上，才拉得長
      const drag = Math.exp(-dt * (held ? 8 + 18 * (1 - q.f) : 4.2));
      q.vx = (q.vx + fx * dt) * drag;
      q.vy = (q.vy + fy * dt) * drag;
    }
    for (const q of pts) {
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      if (held && q.f > 0.01) {
        const k = 1 - Math.exp(-dt * 34 * q.f);
        const tx = p.x + q.ox;
        const ty = p.y + q.oy;
        q.vx = lerp(q.vx, (tx - q.x) * 14, k);
        q.vy = lerp(q.vy, (ty - q.y) * 14, k);
        q.x += (tx - q.x) * k;
        q.y += (ty - q.y) * k;
      }
      if (q.x < MAT[0]) { q.x = MAT[0]; q.vx *= -0.2; }
      if (q.x > MAT[2]) { q.x = MAT[2]; q.vx *= -0.2; }
      if (q.y < MAT[1]) { q.y = MAT[1]; q.vy *= -0.2; }
      if (q.y > MAT[3]) { q.y = MAT[3]; q.vy *= -0.2; }
      // 慢慢記住新的形狀，又慢慢攤回圓圓一坨
      const learn = Math.min(1, dt * kind.keep);
      const relax = Math.min(1, dt * (held ? 0.1 : 0.7));
      q.rx += (q.x - cx - q.rx) * learn + (q.cx - q.rx) * relax;
      q.ry += (q.y - cy - q.ry) * learn + (q.cy - q.ry) * relax;
    }
  }

  function trace(g, k = 1, ox = 0, oy = 0) {
    const [cx, cy] = center;
    const at = (i) => { const q = pts[(i + N) % N]; return [cx + (q.x - cx) * k + ox, cy + (q.y - cy) * k + oy]; };
    g.beginPath();
    for (let i = 0; i < N; i++) {
      const [x0, y0] = at(i);
      const [x1, y1] = at(i + 1);
      if (!i) { const [px, py] = at(-1); g.moveTo((px + x0) / 2, (py + y0) / 2); }
      g.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
    }
    g.closePath();
  }

  function blob(g) {
    const [cx, cy] = center;
    g.save();
    trace(g, 1, 8, 14);
    g.fillStyle = 'rgba(18,52,59,.16)';
    g.fill();
    trace(g);
    let paint;
    if (kind.rainbow) {
      paint = g.createLinearGradient(cx - 260, cy - 120, cx + 260, cy + 120);
      ['#FF9EC4', '#FFD27A', '#B8EE9A', '#7FD8F2', '#BFA2F5'].forEach((c, i) => paint.addColorStop(clamp(i / 4 + Math.sin(clock * 0.4 + i) * 0.04), c));
    } else {
      paint = g.createRadialGradient(cx - 60, cy - 80, 20, cx, cy, 330);
      paint.addColorStop(0, kind.a);
      paint.addColorStop(1, kind.b);
    }
    g.globalAlpha = kind.alpha;
    g.fillStyle = paint;
    g.fill();
    g.globalAlpha = 1;
    g.save();
    g.clip();
    if (kind.swirl) {
      g.strokeStyle = kind.swirl;
      g.lineWidth = 15;
      g.lineCap = 'round';
      g.globalAlpha = 0.75;
      g.beginPath();
      for (let i = 0; i < 90; i++) {
        const q = pts[Math.floor(i * 1.3) % N];
        const k = 0.05 + (i / 90) * 0.78;
        g.lineTo(cx + (q.x - cx) * k, cy + (q.y - cy) * k);
      }
      g.stroke();
      g.globalAlpha = 1;
    }
    for (const b of bits) if (b.t >= 1) bit(g, b, ...place(b));
    // 內側亮邊和暗邊，看起來厚厚的
    g.lineWidth = 26;
    g.strokeStyle = 'rgba(18,52,59,.13)';
    trace(g, 1, -5, -7);
    g.stroke();
    g.lineWidth = 12;
    g.strokeStyle = 'rgba(255,255,255,.5)';
    trace(g, 0.95, 3, 5);
    g.stroke();
    g.restore();
    // 亮亮的反光跟著左上邊緣走
    g.strokeStyle = 'rgba(255,255,255,.9)';
    g.lineWidth = 13;
    g.lineCap = 'round';
    for (const [from, to] of [[25, 30], [32, 33]]) {
      g.beginPath();
      for (let i = from; i <= to; i++) { const q = pts[i % N]; g.lineTo(cx + (q.x - cx) * 0.79, cy + (q.y - cy) * 0.79); }
      g.stroke();
    }
    trace(g);
    g.strokeStyle = '#12343B';
    g.lineWidth = 6;
    g.stroke();
    g.restore();
    for (const b of bits) {
      if (b.t >= 1 || b.t < 0) continue;
      const [x, y] = place(b);
      bit(g, b, lerp(b.from[0], x, b.t), lerp(b.from[1], y, b.t) - Math.sin(b.t * Math.PI) * 130);
    }
  }

  function place(b) {
    const i = Math.floor(b.a) % N;
    const f = b.a - Math.floor(b.a);
    const p = pts[i];
    const q = pts[(i + 1) % N];
    return [center[0] + (lerp(p.x, q.x, f) - center[0]) * b.d, center[1] + (lerp(p.y, q.y, f) - center[1]) * b.d];
  }

  function bit(g, b, x, y) {
    g.save();
    g.translate(x, y);
    g.rotate(b.rot);
    g.scale(b.s, b.s);
    if (b.id === 'glitter') {
      g.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(clock * 2.4 + b.rot * 5));
      g.fillStyle = CANDY[b.c];
      g.fillRect(-4, -4, 8, 8);
    } else if (b.id === 'bubble') {
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.strokeStyle = 'rgba(255,255,255,.85)';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(0, 0, 6 + b.n * 1.6, 0, TAU);
      g.fill();
      g.stroke();
    } else if (b.id === 'bead') {
      g.fillStyle = CANDY[b.c];
      g.strokeStyle = 'rgba(18,52,59,.55)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, 9, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.8)';
      g.beginPath();
      g.arc(-3, -3, 2.6, 0, TAU);
      g.fill();
    } else if (b.id === 'star') {
      g.fillStyle = CANDY[b.c];
      g.strokeStyle = 'rgba(18,52,59,.7)';
      g.lineWidth = 2.5;
      g.beginPath();
      for (let i = 0; i < 10; i++) g.lineTo(Math.cos((i / 10) * TAU) * (i % 2 ? 6 : 13), Math.sin((i / 10) * TAU) * (i % 2 ? 6 : 13));
      g.closePath();
      g.fill();
      g.stroke();
    } else if (b.id === 'fruit') {
      const [rind, flesh] = [['#F29B30', '#FFC56B'], ['#6FA83A', '#C5E58A'], ['#1F7A55', '#F06A6A']][b.c % 3];
      g.fillStyle = flesh;
      g.strokeStyle = rind;
      g.lineWidth = 5;
      g.beginPath();
      g.arc(0, 0, 19, 0, TAU);
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.75)';
      g.lineWidth = 2.5;
      g.beginPath();
      for (let i = 0; i < 6; i++) { g.moveTo(0, 0); g.lineTo(Math.cos((i / 6) * TAU) * 14, Math.sin((i / 6) * TAU) * 14); }
      g.stroke();
    } else {
      g.rotate(-b.rot + Math.sin(b.rot) * 0.4);
      g.drawImage(ctx.img(`slime/charm-${b.n}.svg`), -29, -29, 58, 58);
    }
    g.restore();
  }
}
