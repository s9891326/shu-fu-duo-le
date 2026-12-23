import { Scene } from '../js/core/scene.js';
import { Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const GOAL = [30, 35, 40, 45, 50, 55, 60, 66, 73, 80];
const JUICE = [null, '#E8533F', '#FF9F2E', '#8CC63F', '#FFF3D1', '#FFE04A', '#F25BA0', '#FFB08A'];
const G = 760;
const LIVES = 4;

export const needs = () => ({ assets: ['fruit/bg.svg', 'fruit/bomb.svg', ...[1, 2, 3, 4, 5, 6, 7].flatMap((i) => [`fruit/f-${i}.svg`, `fruit/c-${i}.svg`])] });

export default function fruit(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  const goal = free ? Infinity : GOAL[lv];
  const R = ramp(lv, 66, 50);
  const hard = () => (free ? Math.min(9, 1 + cut / 16) : lv); // 無限模式愈切愈難
  const bombs = () => (hard() < 2 ? 0 : ramp(hard(), 0.1, 0.27));
  const most = () => rampInt(hard(), 2, 5);
  const gap = () => ramp(hard(), 1.5, 0.85) * (free ? Math.max(0.55, 1 - Math.max(0, cut - 130) / 500) : 1);
  const fly = [];
  const halves = [];
  const stains = [];
  const trail = [];
  const floats = new Floats();
  let life = LIVES;
  let cut = 0;
  let wait = 0.4;
  let stroke = 0; // 這一刀切了幾顆
  let still = 0;
  let clock = 0;
  let flash = 0;
  let over = false;
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('fruit/bg.svg'), 0, 0, W, H));
  ctx.say(bombs() || free ? '劃過去把水果切開，不要碰到炸彈。一刀切三顆以上有獎勵。' : '按住劃過去，把水果切開，不要讓它掉下去。');

  function toss(delay = 0) {
    const bomb = r() < bombs();
    const x = r.range(140, 820);
    const peak = r.range(110, 330);
    const vy = -Math.sqrt(2 * G * (H + R - peak));
    fly.push({ bomb, kind: r.int(1, 7), x, y: H + R, vx: (480 - x) * r.range(0.05, 0.42) + r.range(-40, 40), vy, a: r() * TAU, va: r.range(-3, 3), delay });
  }
  function combo() {
    if (stroke >= 3) {
      const extra = stroke - 2;
      cut += extra;
      floats.add(`一刀 ${stroke} 顆！+${extra}`, 480, 200, '#FFCF33', 40 + stroke * 5);
      ctx.audio.coin(stroke * 2);
      if (stroke >= 4 && life < LIVES) { life++; floats.add('補一顆心', 480, 270, '#F2789F', 34); }
      if (stroke >= 4) ctx.event('combo');
      score();
    }
    stroke = 0;
  }
  function score() {
    ctx.setProgress(cut / goal);
    if (free) ctx.score(cut);
    if (cut >= goal && !over) { over = true; ctx.finish(`切好 ${goal} 份，水果盤可以上桌了。`); }
  }
  function harm(words) {
    life--;
    ctx.audio.hurt();
    if (life <= 0 && !over) { over = true; ctx.fail(free ? `${words.replace(/了$/, '')}了。` : `${words}，切了 ${cut} 份，還差 ${goal - cut} 份。`); }
  }
  function slice(f, dx, dy) {
    fly.splice(fly.indexOf(f), 1);
    if (f.bomb) {
      ctx.audio.boom();
      ctx.fx.spray(f.x, f.y, 34, { color: ['#FFCF33', '#E8533F', '#fff'], speed: 460, r: 9 });
      ctx.fx.add({ x: f.x, y: f.y, r: 130, life: 0.5, kind: 'ring', color: '#fff' });
      flash = 1;
      stroke = 0;
      harm('切到炸彈');
      return;
    }
    const a = Math.atan2(dy, dx) - Math.PI / 2; // 剖面沿著刀的方向分開
    for (const side of [-1, 1]) halves.push({ kind: f.kind, side, x: f.x, y: f.y, vx: f.vx + Math.cos(a) * side * 120, vy: Math.min(f.vy, 0) * 0.5 + Math.sin(a) * side * 120 - 90, a, va: side * r.range(1.5, 4) });
    stains.push({ x: f.x, y: f.y, c: JUICE[f.kind], t: 1, s: r.range(0.8, 1.3), a: r() * TAU });
    if (stains.length > 14) stains.shift();
    ctx.fx.spray(f.x, f.y, 14, { color: [JUICE[f.kind], '#fff'], speed: 330, r: 7, g: 800 });
    ctx.audio.hit({ f: 1500, q: 0.8, t: 0.09, gain: 0.5 });
    ctx.audio.crumble();
    cut++;
    stroke++;
    score();
  }

  return {
    get state() { return { fly, over, R }; },
    timed: true,
    css: 'crosshair',
    down(p) { trail.length = 0; stroke = 0; trail.push({ x: p.x, y: p.y, t: 0 }); },
    move(p) { if (p.down) trail.push({ x: p.x, y: p.y, t: 0 }); },
    up() { combo(); },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      flash = Math.max(0, flash - dt * 2.5);
      for (const t of trail) t.t += dt;
      while (trail.length && trail[0].t > 0.16) trail.shift();
      for (const s of stains) s.t -= dt * 0.35;
      while (stains.length && stains[0].t <= 0) stains.shift();
      for (let i = halves.length - 1; i >= 0; i--) {
        const h = halves[i];
        h.vy += G * 1.3 * dt;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.a += h.va * dt;
        if (h.y > H + 120) halves.splice(i, 1);
      }
      if (over) return;
      wait -= dt;
      if (wait <= 0) {
        const n = r.int(1, most());
        for (let i = 0; i < n; i++) toss(i * r.range(0.04, 0.16));
        // 一次丟愈多，下一批就等久一點
        wait = gap() + n * 0.22;
      }
      for (let i = fly.length - 1; i >= 0; i--) {
        const f = fly[i];
        if (f.delay > 0) { f.delay -= dt; if (f.delay <= 0) ctx.audio.hit({ f: 420, q: 0.7, t: 0.12, gain: 0.25 }); continue; }
        f.vy += G * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.a += f.va * dt;
        if (f.y > H + R + 10 && f.vy > 0) {
          fly.splice(i, 1);
          if (!f.bomb) { floats.add('掉了', clamp(f.x, 60, 900), H - 50, '#fff', 30); harm('水果掉光了'); if (over) return; }
        }
      }
      // 刀要有速度才切得開，停著不算
      still = p.speed < 120 ? still + dt : 0;
      if (still > 0.18 && stroke) combo();
      if (!p.down || p.speed < 160) return;
      for (const [x0, y0, x1, y1] of p.segs) {
        const len = Math.hypot(x1 - x0, y1 - y0);
        if (len < 2) continue;
        for (const f of [...fly]) {
          if (f.delay > 0) continue;
          const t = clamp(((f.x - x0) * (x1 - x0) + (f.y - y0) * (y1 - y0)) / len ** 2);
          const reach = f.bomb ? R * 0.62 : R * 0.95; // 炸彈寬容一點
          if (Math.hypot(x0 + (x1 - x0) * t - f.x, y0 + (y1 - y0) * t - f.y) < reach) slice(f, x1 - x0, y1 - y0);
          if (over) return;
        }
      }
    },
    draw(g) {
      scene.draw(g);
      for (const s of stains) {
        g.save();
        g.globalAlpha = clamp(s.t) * 0.5;
        g.translate(s.x, s.y);
        g.rotate(s.a);
        g.scale(s.s, s.s);
        g.fillStyle = s.c;
        g.beginPath();
        g.ellipse(0, 0, 62, 44, 0, 0, TAU);
        for (let i = 0; i < 6; i++) { const a = i * 1.05; g.moveTo(Math.cos(a) * 84 + 12, Math.sin(a) * 66); g.arc(Math.cos(a) * 84, Math.sin(a) * 66, 8 + (i % 3) * 4, 0, TAU); }
        g.fill();
        g.restore();
      }
      const s = R * 2.18;
      for (const h of halves) {
        const img = ctx.img(`fruit/c-${h.kind}.svg`);
        g.save();
        g.translate(h.x, h.y);
        g.rotate(h.a);
        const w = img.width / 2;
        if (h.side < 0) g.drawImage(img, 0, 0, w, img.height, -s / 2, -s / 2, s / 2, s);
        else g.drawImage(img, w, 0, w, img.height, 0, -s / 2, s / 2, s);
        g.restore();
      }
      for (const f of fly) {
        if (f.delay > 0) continue;
        g.save();
        g.translate(f.x, f.y);
        g.rotate(f.bomb ? Math.sin(f.a) * 0.3 : f.a);
        g.drawImage(ctx.img(f.bomb ? 'fruit/bomb.svg' : `fruit/f-${f.kind}.svg`), -s / 2, -s / 2, s, s);
        g.restore();
        if (f.bomb && Math.random() < 0.5) ctx.fx.spray(f.x, f.y - R, 1, { color: ['#FFCF33', '#E8533F'], speed: 90, r: 4, life: 0.3 });
      }
      if (trail.length > 1) {
        g.lineCap = 'round';
        for (const [color, w] of [['rgba(92,195,232,.6)', 20], ['#fff', 10]]) {
          g.strokeStyle = color;
          for (let i = 1; i < trail.length; i++) {
            g.lineWidth = w * (i / trail.length);
            g.beginPath();
            g.moveTo(trail[i - 1].x, trail[i - 1].y);
            g.lineTo(trail[i].x, trail[i].y);
            g.stroke();
          }
        }
      }
      if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash * 0.7})`; g.fillRect(0, 0, W, H); }
      hearts(g, 34, 36, life, LIVES);
      plate(g, 800, 14, 144, 46, free ? `${cut} 份` : `${Math.min(cut, goal)} / ${goal}`, { size: 27 });
      floats.draw(g);
    },
  };
}
