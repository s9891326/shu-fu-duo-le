import { Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, ramp, W, H } from '../js/core/util.js';

const GOAL = [12, 14, 16, 18, 20, 22, 24, 26, 28, 30];
const TALL = 62;
const WIDE = 240;
const BASE = 640;
const LIVES = 3;

export const needs = () => ({ assets: ['tower/bg.svg', 'tower/cloud.svg', 'tower/bird.svg', ...[1, 2, 3, 4].map((i) => `tower/floor-${i}.svg`)] });

export default function tower(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  const goal = free ? Infinity : GOAL[lv];
  const swing = ramp(lv, 1.5, 2.5);
  const slack = ramp(lv, 11, 7); // 差幾 px 內算完美
  const floors = []; // x 是左邊；u 是從圖片哪裡開始裁
  const scraps = [];
  const floats = new Floats();
  const clouds = Array.from({ length: 9 }, (_, i) => ({ x: r.range(-80, 860), y: 330 - i * 260 + r.range(-60, 60), s: r.range(0.6, 1.2), v: r.range(6, 18) }));
  const birds = Array.from({ length: 4 }, (_, i) => ({ x: r.range(0, W), y: -200 - i * 480, v: r.range(50, 100) * (r() < 0.5 ? -1 : 1), t: r() * 9 }));
  let life = LIVES;
  let cam = 0;
  let phase = -Math.PI / 2;
  let drop = null;
  let combo = 0;
  let over = false;
  let wide = WIDE;
  let clock = 0;
  let sway = 0;
  let roof = 0;
  ctx.say(`按一下放下樓層，${free ? '看能蓋多高' : `疊到 ${goal} 層樓`}。對得愈準，樓就愈不會變窄。`);

  const topY = () => BASE - floors.length * TALL;
  // 愈高擺得愈快，但有上限
  const pace = () => swing * (1 + Math.min(free ? 1.3 : 0.5, floors.length * 0.018));
  const craneX = () => 480 + Math.sin(phase) * 290;

  function release() {
    if (drop || over) return;
    const kind = (floors.length % 4) + 1;
    drop = { x: craneX() - wide / 2, y: craneY() + 46 - cam, w: wide, u: (WIDE - wide) / 2, vy: 0, kind };
    ctx.audio.click();
  }
  const craneY = () => Math.max(96, topY() + cam - 330);

  function land() {
    const d = drop;
    drop = null;
    const below = floors.at(-1);
    d.y = topY() - TALL;
    if (!below) { floors.push(d); good(d, true); return; }
    const off = d.x - below.x + (d.w - below.w) / 2;
    const x0 = Math.max(d.x, below.x);
    const x1 = Math.min(d.x + d.w, below.x + below.w);
    if (x1 - x0 < 12) {
      // 完全沒疊到
      life--;
      combo = 0;
      scraps.push({ ...d, vx: Math.sign(off) * 90, vy: 200, a: 0, va: Math.sign(off) * 2.4 });
      ctx.audio.hurt();
      ctx.say(life ? '掉下去了，再吊一塊上來。' : '工地沒有材料了。');
      if (!life) { over = true; ctx.fail(free ? '工地沒有材料了。' : `蓋到 ${floors.length} 層，還差 ${goal - floors.length} 層。`); }
      return;
    }
    const perfect = Math.abs(off) <= slack;
    if (perfect) {
      d.x = below.x;
      combo++;
      if (combo % 3 === 0 && wide < WIDE) {
        const more = Math.min(WIDE - wide, 24);
        d.x -= more / 2;
        d.w += more;
        d.u = Math.max(0, d.u - more / 2);
        d.x = clamp(d.x, 0, W);
        wide = d.w;
        floats.add('樓變寬了', 480, d.y + cam - 70, '#6CBF4B');
      }
    } else {
      combo = 0;
      const cutLeft = x0 - d.x;
      const cutRight = d.x + d.w - x1;
      if (cutLeft > 1) scraps.push({ x: d.x, y: d.y, w: cutLeft, u: d.u, kind: d.kind, vx: -110, vy: -60, a: 0, va: -3 });
      if (cutRight > 1) scraps.push({ x: x1, y: d.y, w: cutRight, u: d.u + d.w - cutRight, kind: d.kind, vx: 110, vy: -60, a: 0, va: 3 });
      d.u += cutLeft;
      d.x = x0;
      d.w = x1 - x0;
      wide = d.w;
      ctx.audio.crumble();
      sway = Math.sign(off) * 0.6;
    }
    floors.push(d);
    good(d, perfect);
  }
  function good(d, perfect) {
    ctx.audio.thud();
    ctx.fx.spray(d.x + d.w / 2, d.y + TALL + cam, 12, { color: ['#fff', '#C9DADB'], speed: 200, r: 8, g: 80 });
    if (perfect && floors.length > 1) {
      floats.add(combo > 1 ? `剛剛好 ×${combo}` : '剛剛好！', d.x + d.w / 2, d.y + cam - 24, '#FFCF33', Math.min(60, 34 + combo * 4));
      ctx.audio.coin(Math.min(14, combo));
      ctx.fx.sparkle(d.x + d.w / 2, d.y + cam + 30, 5, d.w / 2);
      if (combo >= 5) ctx.event('perfect');
    }
    ctx.setProgress(floors.length / goal);
    if (free) ctx.score(floors.length);
    if (floors.length >= goal) {
      over = true;
      roof = 0.001;
      ctx.audio.step();
      ctx.finish('封頂了，可以交屋了。');
    }
  }

  return {
    get state() { return { floors, over, drop, craneX, phase, pace }; },
    css: 'pointer',
    keys: ['Space', 'ArrowDown'],
    key: release,
    down: release,
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (roof) roof = Math.min(1, roof + dt * 2);
      cam += (Math.max(0, 430 - topY()) - cam) * Math.min(1, dt * 4);
      sway *= Math.max(0, 1 - dt * 3);
      if (!drop && !over) phase += dt * pace();
      if (drop) {
        drop.vy += 2600 * dt;
        drop.y += drop.vy * dt;
        const below = floors.at(-1);
        const miss = below && (drop.x + drop.w < below.x + 12 || drop.x > below.x + below.w - 12);
        if (drop.y >= topY() - TALL && (!miss || drop.y > topY() - TALL + 30)) land();
      }
      for (const s of scraps) { s.vy += 1700 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.va * dt; }
      while (scraps.length && scraps[0].y + cam > H + 300) scraps.shift();
      for (const c of clouds) { c.x += c.v * dt; if (c.x > W + 40) c.x = -260; if (c.y + cam * 0.8 > H + 150) c.y -= 2340; }
      for (const b of birds) { b.x += b.v * dt; b.t += dt * 8; if (b.x > W + 60) b.x = -100; if (b.x < -100) b.x = W + 60; if (b.y + cam > H + 150) b.y -= 1920; }
    },
    draw(g) {
      // 愈高天空愈深
      const high = clamp((cam - H) / 1100);
      const mix = (a, b) => Math.round(a + (b - a) * high);
      g.fillStyle = `rgb(${mix(191, 74)},${mix(230, 120)},${mix(245, 190)})`;
      g.fillRect(0, 0, W, H);
      if (cam < H) {
        g.drawImage(ctx.img('tower/bg.svg'), 0, cam, W, H);
      }
      for (const c of clouds) g.drawImage(ctx.img('tower/cloud.svg'), c.x, c.y + cam * 0.8, 220 * c.s, 110 * c.s);
      for (const b of birds) {
        g.save();
        g.translate(b.x, b.y + cam + Math.sin(b.t) * 6);
        g.scale(Math.sign(b.v), 1);
        g.drawImage(ctx.img('tower/bird.svg'), -36, -24, 72, 48);
        g.restore();
      }
      floors.forEach((f, i) => {
        const y = f.y + cam;
        if (y > H + 10) return;
        const lean = Math.sin(clock * 5) * sway * Math.max(0, i - floors.length + 6);
        block(g, f, f.x + lean, y);
      });
      if (roof) {
        const f = floors.at(-1);
        const x = f.x + f.w / 2;
        const y = f.y + cam - (1 - roof) * 200;
        g.fillStyle = '#E8533F';
        g.strokeStyle = '#12343B';
        g.lineWidth = 5;
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(x - f.w / 2 - 14, y);
        g.lineTo(x, y - 58);
        g.lineTo(x + f.w / 2 + 14, y);
        g.closePath();
        g.fill();
        g.stroke();
        g.beginPath();
        g.moveTo(x, y - 58);
        g.lineTo(x, y - 110);
        g.stroke();
        g.fillStyle = '#FFCF33';
        g.beginPath();
        g.moveTo(x, y - 110);
        g.lineTo(x + 40 + Math.sin(clock * 6) * 4, y - 96);
        g.lineTo(x, y - 82);
        g.fill();
        g.stroke();
      }
      if (!over) crane(g);
      if (drop) block(g, drop, drop.x, drop.y + cam);
      for (const s of scraps) {
        g.save();
        g.translate(s.x + s.w / 2, s.y + cam + TALL / 2);
        g.rotate(s.a);
        block(g, s, -s.w / 2, -TALL / 2);
        g.restore();
      }
      hearts(g, 34, 36, life, LIVES);
      plate(g, 800, 14, 144, 46, free ? `${floors.length} 樓` : `${floors.length} / ${goal} 樓`, { size: 25 });
      floats.draw(g);
    },
  };

  function block(g, f, x, y) {
    const img = ctx.img(`tower/floor-${f.kind}.svg`);
    const k = img.width / WIDE;
    const u = clamp(f.u, 0, WIDE - 1);
    g.drawImage(img, u * k, 0, Math.max(1, Math.min(f.w, WIDE - u) * k), img.height, x, y, f.w, TALL);
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.strokeRect(x, y, f.w, TALL);
  }
  function crane(g) {
    const x = craneX();
    const y = craneY();
    g.strokeStyle = '#12343B';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(480 + (x - 480) * 0.35, 0);
    g.lineTo(x, y);
    g.stroke();
    g.fillStyle = '#FFCF33';
    g.beginPath();
    g.roundRect(x - 26, y - 14, 52, 24, 8);
    g.fill();
    g.stroke();
    if (drop) return;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x - wide / 2 + 14, y + 46);
    g.lineTo(x, y + 8);
    g.lineTo(x + wide / 2 - 14, y + 46);
    g.stroke();
    block(g, { kind: (floors.length % 4) + 1, u: (WIDE - wide) / 2, w: wide }, x - wide / 2, y + 46);
  }
}
