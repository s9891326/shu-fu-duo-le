import { INK, pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, shadow, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const [CX, CY, RX, RY] = [330, 350, 262, 186]; // 湯面
const BOWL = [800, 520];
const NAMES = ['貢丸', '魚丸', '起司丸', '菠菜丸'];
export const needs = () => ({ assets: ['bg', 'pot', 'bowl', 'ball-1', 'ball-2', 'ball-3', 'ball-4', 'chop', 'thief'].map((q) => `gongwan/${q}.svg`) });

export default function gongwan(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 5, 13);
  const total = free ? 40 : ramp(lv, 48, 66);
  const floats = new Floats();
  const tip = { x: 600, y: 420, vx: 0, vy: 0 };
  let aim = { x: 600, y: 420 };
  let balls = [];
  let falls = [];
  let hold = null;
  let shut = 0;
  let finger = false;
  let left = total;
  let score = 0;
  let row = 0;
  let lives = LIVES;
  let order = [];
  let full = [];
  let thief = null;
  let come = 7;
  let clock = 0;
  let over = false;
  const hard = () => (free ? Math.min(30, score * 0.45) : lv);
  const kinds = () => clamp(2 + Math.floor(hard() / 2.5), 2, 4);
  ctx.say('筷子對準丸子正中央再按住，夾著慢慢移到碗裡放開。夾歪了、甩太快都會滑掉。');

  const deep = (x, y) => ((x - CX) / RX) ** 2 + ((y - CY) / RY) ** 2;
  function more() {
    const a = r() * TAU;
    const k = Math.sqrt(r()) * 0.75;
    const lack = order.find((q, i) => !full.includes(i) && !balls.some((b) => b.k === q));
    balls.push({ k: lack ?? r.int(0, kinds() - 1), x: CX + Math.cos(a) * RX * k, y: CY + Math.sin(a) * RY * k, vx: r.range(-40, 40), vy: r.range(-30, 30), a: r.range(-0.4, 0.4), in: 0, id: r() * 9 });
  }
  function ask() {
    full = [];
    order = Array.from({ length: rampInt(Math.min(9, hard()), 2, 4) }, () => r.int(0, kinds() - 1));
  }
  ask();
  for (let i = 0; i < 8; i++) more();

  function hurt(words) {
    lives--;
    row = 0;
    ctx.audio.hurt();
    floats.add(words, 480, 250, '#FF9A8A', 42);
    if (!lives) end(free ? '丸子滾了滿地，被請出火鍋店了。' : `夾到 ${score} 顆，還差 ${goal - score} 顆。`);
  }
  function end(words) { over = true; hold = null; ctx.fail(words); }
  function slip(q, x, y) {
    if (deep(x, y) < 1.05) { Object.assign(q, { x, y, vx: tip.vx * 0.3 + r.range(-160, 160), vy: tip.vy * 0.3 + r.range(-90, 90), in: 0.5 }); balls.push(q); splash(x, y, 8); return false; }
    falls.push({ q, x, y, vx: tip.vx * 0.4 + r.range(-50, 50), vy: -120, y1: Math.min(H - 40, y + 130), t: 0, a: 0 });
    return true;
  }
  function splash(x, y, n) { ctx.fx.spray(x, y, n, { color: ['#FFE9A8', '#FFF6D8'], speed: 220, up: 140, r: 6 }); ctx.audio.hit({ f: 700, q: 0.8, t: 0.12, gain: 0.35 }); }
  function pinch() {
    if (over || hold) return;
    shut = 1;
    ctx.audio.click();
    if (thief && !thief.back && Math.hypot(thief.x - tip.x, thief.y - tip.y) < 85) { thief.back = true; if (thief.q) { thief.q.in = 0.5; balls.push(thief.q); thief.q = null; } floats.add('走開！', thief.x + 60, thief.y - 50, '#FFCF33', 34); ctx.audio.thud(); return; }
    const q = balls.filter((b) => b.in > 0.3).sort((a, b) => Math.hypot(a.x - tip.x, a.y - tip.y) - Math.hypot(b.x - tip.x, b.y - tip.y))[0];
    if (!q) return;
    const off = Math.hypot(q.x - tip.x, q.y - tip.y);
    if (off > 52) return;
    if (off > ramp(Math.min(9, hard()), 29, 23)) {
      const [ux, uy] = [(q.x - tip.x) / off, (q.y - tip.y) / off];
      q.vx += ux * 330; q.vy += uy * 260;
      splash(q.x, q.y, 6);
      floats.add('滑掉了', q.x, q.y - 50, '#fff', 30);
      ctx.audio.pluck();
      return;
    }
    balls = balls.filter((b) => b !== q);
    hold = { q, slide: 0, firm: 1 - (off / 28) * 0.4 };
    ctx.audio.pop();
    splash(q.x, q.y, 5);
  }
  function open() {
    if (!hold || over) { shut = 0; return; }
    const { q } = hold;
    hold = null;
    shut = 0;
    if (((tip.x - BOWL[0]) / 112) ** 2 + ((tip.y - BOWL[1] + 20) / 88) ** 2 < 1) {
      const i = order.findIndex((k, j) => k === q.k && !full.includes(j));
      if (i < 0) { hurt(`沒點${NAMES[q.k]}`); return; }
      full.push(i);
      score++;
      row++;
      ctx.audio.coin(Math.min(12, row));
      ctx.fx.sparkle(BOWL[0], BOWL[1] - 20, 4, 50);
      floats.add(row > 2 ? `連續 ${row} 顆` : '夾到了！', BOWL[0], BOWL[1] - 120, '#FFCF33', 36);
      if (row === 8) ctx.event('tamer');
      if (free) { left = Math.min(50, left + Math.max(2.2, 6.5 - score * 0.11)); ctx.score(score); } else ctx.setProgress(score / goal);
      if (score >= goal) { over = true; ctx.finish('滿滿一碗，一顆都沒滾到隔壁桌。'); return; }
      if (full.length === order.length) { ctx.audio.step(); ask(); }
      return;
    }
    if (slip(q, tip.x, tip.y)) hurt('掉到桌上了');
  }
  return {
    timed: true,
    down(p) { finger = true; aim = { x: p.x, y: p.y }; if (p.touch) Object.assign(tip, { x: p.x, y: p.y, vx: 0, vy: 0 }); pinch(); },
    move(p) { aim = { x: p.x, y: p.y }; },
    up() { finger = false; open(); },
    bot() {
      if (over) return null;
      if (hold) {
        const [dx, dy] = [BOWL[0] - tip.x, BOWL[1] - 20 - tip.y];
        const d = Math.hypot(dx, dy);
        if (d < 34) return { release: [aim.x, aim.y] };
        const s = Math.min(d, 44);
        return { move: [tip.x + (dx / d) * s, tip.y + (dy / d) * s] };
      }
      if (finger) return { release: [aim.x, aim.y] };
      const want = order.filter((_, i) => !full.includes(i));
      const q = balls.filter((b) => want.includes(b.k) && b.in >= 0.9).sort((a, b) => Math.hypot(a.x - tip.x, a.y - tip.y) - Math.hypot(b.x - tip.x, b.y - tip.y))[0];
      if (!q) return { move: [CX, CY] };
      const to = [q.x + q.vx * 0.12, q.y + q.vy * 0.12];
      if (Math.hypot(q.x - tip.x, q.y - tip.y) < 9) return { press: to };
      return { move: to };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      const h = Math.min(9, hard());
      // 筷子軟趴趴，會慢半拍還會晃
      const [k, c] = [ramp(h, 330, 180), ramp(h, 27, 15)];
      const [ox, oy] = [tip.vx, tip.vy];
      tip.vx += ((aim.x - tip.x) * k - tip.vx * c) * dt;
      tip.vy += ((aim.y - tip.y) * k - tip.vy * c) * dt;
      tip.x += tip.vx * dt;
      tip.y += tip.vy * dt;
      for (const f of falls) { f.t += dt; f.vy += 900 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += dt * 8; if (f.y > f.y1) { f.y = f.y1; f.vy *= -0.5; } }
      falls = falls.filter((f) => f.t < 1.6);
      for (const q of balls) {
        q.in = Math.min(1, q.in + dt * 1.6);
        q.vx += (Math.cos(clock * 0.9 + q.id) * 46 - q.vx * 0.9) * dt * (1 + h * 0.14);
        q.vy += (Math.sin(clock * 1.1 + q.id * 2) * 34 - q.vy * 0.9) * dt * (1 + h * 0.14);
        q.x += q.vx * dt; q.y += q.vy * dt;
        const e = Math.sqrt(deep(q.x, q.y)) / 0.84;
        if (e > 1) { q.x = CX + (q.x - CX) / e; q.y = CY + (q.y - CY) / e; q.vx *= -0.6; q.vy *= -0.6; }
        for (const o of balls) if (o !== q) { const d = Math.hypot(o.x - q.x, (o.y - q.y) * 1.2) || 1; if (d < 66) { const m = (66 - d) / 2; const [nx, ny] = [(o.x - q.x) / d, (o.y - q.y) / d]; q.x -= nx * m; q.y -= ny * m; const v = q.vx * nx + q.vy * ny; if (v > 0) { q.vx -= nx * v; q.vy -= ny * v; o.vx += nx * v * 0.6; o.vy += ny * v * 0.6; } } }
      }
      if (over) return;
      left -= dt;
      if (left <= 0) { end(free ? '時間到，湯都涼了。' : `時間到，夾到 ${score} 顆，還差 ${goal - score} 顆。`); return; }
      if (balls.length < 8 && r() < dt * 2) more();
      if (order.some((q, i) => !full.includes(i) && !balls.some((b) => b.k === q)) && !hold && r() < dt * 3) { if (balls.length > 9) balls.shift(); more(); }
      if (hold) {
        const jerk = Math.hypot(tip.vx - ox, tip.vy - oy) / Math.max(dt, 0.004);
        const v = Math.hypot(tip.vx, tip.vy);
        hold.slide += (0.13 + (v / 900) ** 2 * 1.1 + Math.min(1.6, jerk / 9000)) * dt * ramp(h, 0.8, 1.02) * (1 + Math.max(0, hard() - 9) * 0.05) / hold.firm;
        if (hold.slide > 0.6) ctx.audio.loop('scrape', 0.12);
        if (hold.slide >= 1) { const { q } = hold; hold = null; shut = 0; floats.add('滑掉了！', tip.x, tip.y - 60, '#fff', 36); ctx.audio.pluck(); if (slip(q, tip.x, tip.y)) hurt('掉到桌上了'); }
      }
      // 隔壁桌的貓來偷夾
      come -= dt;
      if (!thief && come <= 0 && hard() >= 2) { thief = { x: -80, y: r.range(280, 420), q: null, back: false }; ctx.audio.tone({ f: 700, to: 900, t: 0.16, gain: 0.2 }); }
      if (thief) {
        const to = thief.back ? null : balls.filter((b) => b.x < CX + 60).sort((a, b) => Math.hypot(a.x - thief.x, a.y - thief.y) - Math.hypot(b.x - thief.x, b.y - thief.y))[0];
        if (to) {
          const d = Math.hypot(to.x - thief.x, to.y - thief.y) || 1;
          const s = Math.min(d, ramp(h, 80, 150) * dt);
          thief.x += ((to.x - thief.x) / d) * s; thief.y += ((to.y - thief.y) / d) * s;
          if (d < 12) { thief.q = to; thief.back = true; balls = balls.filter((b) => b !== to); if (!free) left -= 2; else left -= 1; floats.add(free ? '被偷走一顆！' : '被偷走了 −2 秒', 270, 200, '#FF9A8A', 32); ctx.audio.whoosh(); }
        } else thief.x -= 420 * dt;
        if (thief.x < -90 && thief.back) { thief = null; come = r.range(6, 10) * ramp(h, 1, 0.65); }
      }
    },
    draw(g) {
      g.drawImage(ctx.img('gongwan/bg.svg'), 0, 0, W, H);
      pic(g, ctx.img('gongwan/pot.svg'), CX, CY, 560 * (RX / 235), { h: 420 * (RY / 165) });
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 4;
      for (let i = 0; i < 4; i++) { const t = (clock * 0.4 + i / 4) % 1; g.globalAlpha = 1 - t; g.beginPath(); g.ellipse(CX - 110 + i * 74, CY - 60 + ((i * 83) % 130), 10 + t * 34, 6 + t * 20, 0, 0, TAU); g.stroke(); }
      g.globalAlpha = 1;
      for (const q of [...balls].sort((a, b) => a.y - b.y)) {
        const up = Math.sin(clock * 2.4 + q.id) * 3;
        const s = 84 * (0.5 + q.in * 0.5);
        g.globalAlpha = q.in;
        g.fillStyle = 'rgba(150,105,30,.25)'; g.beginPath(); g.ellipse(q.x, q.y + 24, s * 0.5, s * 0.26, 0, 0, TAU); g.fill();
        pic(g, ctx.img(`gongwan/ball-${q.k + 1}.svg`), q.x, q.y + up, s, { a: q.a + Math.sin(clock + q.id) * 0.2 });
        g.globalAlpha = 1;
      }
      // 碗和這一碗要的
      shadow(g, BOWL[0], BOWL[1] + 70, 110, 22);
      pic(g, ctx.img('gongwan/bowl.svg'), BOWL[0], BOWL[1] + 10, 262);
      full.forEach((i, k) => pic(g, ctx.img(`gongwan/ball-${order[i] + 1}.svg`), BOWL[0] - 48 + (k % 3) * 46, BOWL[1] - 16 - Math.floor(k / 3) * 24 + (k % 2) * 10, 66));
      tile(g, 660, 84, 280, 230, '#FFF3D1', { r: 18, line: 5, shine: false });
      text(g, '這一碗要', 800, 116, { size: 28, fill: INK, line: null });
      order.forEach((q, i) => {
        const [x, y] = [735 + (i % 2) * 130, 172 + Math.floor(i / 2) * 84 + (order.length < 3 ? 34 : 0)];
        g.globalAlpha = full.includes(i) ? 0.3 : 1;
        pic(g, ctx.img(`gongwan/ball-${q + 1}.svg`), x, y - 8, 58);
        text(g, NAMES[q], x, y + 34, { size: 21, fill: INK, line: null });
        g.globalAlpha = 1;
        if (full.includes(i)) text(g, '✓', x, y - 6, { size: 44, fill: '#6CBF4B' });
      });
      for (const f of falls) pic(g, ctx.img(`gongwan/ball-${f.q.k + 1}.svg`), f.x, f.y, 80, { a: f.a });
      if (thief) { pic(g, ctx.img('gongwan/thief.svg'), thief.x - 74, thief.y - 35, 160); if (thief.q) pic(g, ctx.img(`gongwan/ball-${thief.q.k + 1}.svg`), thief.x + 8, thief.y, 74); }
      // 筷子：一前一後夾住丸子
      const gap = hold ? 34 : shut > 0 ? 10 : 40;
      const bend = clamp(-tip.vx / 2400, -0.3, 0.3);
      const stick = (s) => { g.save(); g.translate(tip.x + s * gap, tip.y + (hold ? 6 : 0)); g.rotate(0.42 + s * 0.05 + bend); pic(g, ctx.img('gongwan/chop.svg'), 0, -206, 60); g.restore(); };
      if (!over || hold) {
        stick(-1);
        if (hold) pic(g, ctx.img(`gongwan/ball-${hold.q.k + 1}.svg`), tip.x + Math.sin(clock * 30) * hold.slide * 3, tip.y + hold.slide * 24, 84, { a: hold.slide * 1.4 });
        stick(1);
        if (!hold) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.beginPath(); g.arc(tip.x, tip.y, 10, 0, TAU); g.stroke(); }
      }
      if (hold) bar(g, clamp(tip.x - 60, 10, 830), tip.y + 62, 120, 22, 1 - hold.slide, hold.slide > 0.6 ? '#E8533F' : '#6CBF4B');
      hearts(g, 40, 34, lives, LIVES);
      bar(g, 190, 22, 330, 26, left / (free ? 50 : total), left < 10 ? '#E8533F' : '#5CC3E8');
      text(g, `${Math.ceil(Math.max(0, left))} 秒`, 570, 36, { size: 26 });
      plate(g, 740, 14, 190, 46, free ? `${score} 顆` : `${score} / ${goal} 顆`, { size: 26, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
