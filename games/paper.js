import { INK, pic } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, shadow, text } from '../js/core/hud.js';
import { Sling } from '../js/core/sling.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const HAND = [480, 640];
const AIR = 0.55; // 紙團飛多久
export const needs = () => ({ assets: ['bg', 'teacher-1', 'teacher-2', 'teacher-3', 'kid-1', 'kid-2', 'kid-3', 'kid-4', 'kid-5', 'bin', 'ball', 'plane', 'desk'].map((q) => `paper/${q}.svg`) });

export default function paper(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 16, 54) * 10;
  const total = 60;
  const floats = new Floats();
  const sling = new Sling({ far: 230, power: 2.75 });
  const kids = [1, 2, 3, 4, 5].map((n, i) => ({ n, x: 130 + i * 175, y: i % 2 ? 505 : 540, mad: 0, id: r() * 9, up: 0 }));
  const teacher = { x: 420, to: 420, mode: 'write', t: 3.6, grace: 0 };
  const bin = { x: 905, y: 430 };
  let plane = null;
  let balls = [];
  let litter = [];
  let score = 0;
  let lives = LIVES;
  let left = total;
  let cool = 0;
  let row = 0;
  let clock = 0;
  let think = 40;
  let come = 6;
  let over = false;
  const hard = () => (free ? Math.min(18, clock / 12) : lv);
  const h9 = () => Math.min(9, hard());
  const tight = () => Math.max(0.6, 1 - Math.max(0, hard() - 9) * 0.045);
  ctx.say('往後拉、放開就丟。同學 10 分、垃圾桶 20 分、紙飛機 40 分、老師 50 分。老師轉頭時手上不能有紙團！');

  function mode(m) {
    teacher.mode = m;
    const h = h9();
    if (m === 'write') { teacher.t = r.range(ramp(h, 3, 1.7), ramp(h, 5.4, 3.6)) * tight(); teacher.to = r.range(200, 720); } else if (m === 'hear') { teacher.t = ramp(h, 0.95, 0.56) * Math.max(0.75, tight()); ctx.audio.tone({ f: 520, to: 780, t: 0.14, gain: 0.25 }); } else { teacher.t = r.range(1.1, ramp(h, 1.6, 2.4)); teacher.grace = 0.14; ctx.audio.whoosh(); }
  }
  function busted(why) {
    lives--;
    row = 0;
    sling.from = sling.pull = null;
    balls = [];
    ctx.audio.hurt();
    floats.add(why, 480, 330, '#FF9A8A', 46);
    teacher.t = Math.max(teacher.t, 1.3);
    if (!lives) { over = true; ctx.fail(free ? '被罰站到下課了。' : `被罰站了。${score} 分，要 ${goal} 分。`); }
  }
  const spots = () => [
    ...(plane ? [{ kind: 'plane', x: plane.x, y: plane.y, r: 50, v: 40 }] : []),
    { kind: 'teacher', x: teacher.x, y: 235, r: 72, v: 50 },
    ...kids.map((q) => ({ kind: 'kid', q, x: q.x + sway(q), y: q.y - 18, r: 58, v: 10 })),
    { kind: 'bin', x: bin.x, y: bin.y - 34, r: 44, v: 20 },
  ];
  const sway = (q) => Math.sin(clock * 1.3 + q.id) * ramp(h9(), 8, 30);
  function land(b) {
    const s = spots().find((q) => Math.hypot(q.x - b.x1, q.y - b.y1) < q.r);
    litter.push({ x: b.x1, y: Math.max(b.y1, 420) + 20, a: r() * 6, t: 0 });
    if (litter.length > 24) litter.shift();
    if (!s) { row = 0; ctx.audio.chip(); return; }
    if (s.kind !== 'bin') ctx.audio.thud();
    let v = s.v;
    row++;
    if (s.kind === 'kid') {
      if (s.q.mad > 0) { row = 0; s.q.mad = 5; floats.add('老師～他丟我！', clamp(s.x, 170, 790), s.y - 90, '#FF9A8A', 32); if (teacher.mode === 'write') mode('hear'); return; }
      s.q.mad = ramp(h9(), 4, 7); s.q.up = 1;
    }
    if (s.kind === 'plane') plane = null;
    if (s.kind === 'teacher') { floats.add('丟中老師！', s.x, 120, '#FFCF33', 40); ctx.event('bullseye'); if (teacher.mode === 'write') { mode('hear'); teacher.t *= 0.8; } }
    const plus = row >= 3 ? 5 : 0;
    score += v + plus;
    ctx.audio.coin(Math.min(12, row));
    ctx.fx.spray(b.x1, b.y1, 9, { color: ['#fff', '#FFCF33'], speed: 220 });
    floats.add(`+${v + plus}${plus ? ` 連中 ${row}` : ''}`, clamp(b.x1, 90, 870), b.y1 - 50, '#FFCF33', 34);
    if (free) ctx.score(score); else ctx.setProgress(score / goal);
    if (score >= goal) { over = true; ctx.finish(lives === LIVES ? '從頭到尾沒被抓到，你是忍者吧。' : '下課鐘響了，快跑！'); }
  }
  const aim = () => (sling.pull ? [clamp(HAND[0] + sling.pull[0], 20, W - 20), clamp(HAND[1] + sling.pull[1], 60, 640)] : null);
  return {
    timed: true,
    css: 'grab',
    down(p) { if (!over && cool <= 0) sling.down(p); },
    move(p) { sling.move(p); },
    up(p) {
      if (over || !sling.from) return;
      sling.move({ x: p.x, y: p.y, down: true });
      const to = aim();
      sling.from = sling.pull = null;
      if (!to) return;
      balls.push({ x1: to[0], y1: to[1], t: 0 });
      cool = 0.35;
      ctx.audio.whoosh();
    },
    bot() {
      if (over || think-- > 0) return null;
      if (teacher.mode !== 'write' || teacher.t < 0.5) return null;
      think = 62;
      const s = spots().filter((q) => q.kind !== 'kid' || q.q.mad <= 0).filter((q) => q.kind !== 'teacher' || teacher.t > 1.4).sort((a, b) => b.v - a.v)[0];
      const x = s.x + (s.kind === 'plane' ? plane.vx * 0.6 : 0);
      return sling.drag(x - HAND[0], s.y - HAND[1], 480, 380);
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      cool = Math.max(0, cool - dt);
      for (const q of kids) { q.mad = Math.max(0, q.mad - dt); q.up = Math.max(0, q.up - dt * 3); }
      if (over) return;
      left -= dt;
      if (!free && left <= 0) { over = true; ctx.fail(`下課了。${score} 分，還差 ${goal - score} 分。`); return; }
      teacher.t -= dt;
      if (teacher.mode === 'write') {
        teacher.x += clamp(teacher.to - teacher.x, -ramp(h9(), 40, 95) * dt, ramp(h9(), 40, 95) * dt);
        if (Math.sin(clock * 9) > 0.4) ctx.audio.loop('scrape', 0.07);
      }
      if (teacher.mode === 'look') { teacher.grace -= dt; if (teacher.grace <= 0 && (sling.from || balls.some((b) => b.t < 0.18))) { teacher.grace = 9; busted('站起來！'); if (over) return; } }
      // 後面的關卡會假裝要回頭
      if (teacher.t <= 0) mode(teacher.mode === 'write' ? 'hear' : teacher.mode === 'hear' ? (h9() >= 4 && r() < 0.25 ? 'write' : 'look') : 'write');
      come -= dt;
      if (!plane && come <= 0) { const s = r.pick([-1, 1]); plane = { x: s > 0 ? -50 : W + 50, y: r.range(120, 200), vx: s * ramp(h9(), 170, 280), s }; come = r.range(6, 11); }
      if (plane) { plane.x += plane.vx * dt; plane.y += Math.sin(clock * 3) * 30 * dt; if (plane.x < -60 || plane.x > W + 60) plane = null; }
      for (const b of balls) { b.t += dt; if (b.t >= AIR) { b.done = true; land(b); if (over) return; } }
      balls = balls.filter((b) => !b.done);
    },
    draw(g) {
      g.drawImage(ctx.img('paper/bg.svg'), 0, 0, W, H);
      const n = teacher.mode === 'write' ? 1 : teacher.mode === 'hear' ? 2 : 3;
      shadow(g, teacher.x, 408, 70, 12);
      pic(g, ctx.img(`paper/teacher-${n}.svg`), teacher.x, 250 + (n === 1 ? Math.sin(clock * 12) * 2 : 0), 200);
      if (n === 2) text(g, '？', teacher.x + 90, 96, { size: 70, fill: '#FFCF33' });
      if (n === 3) {
        text(g, '！', teacher.x + 90, 96, { size: 70, fill: '#E8533F' });
        g.fillStyle = 'rgba(255,214,51,.2)';
        g.beginPath(); g.moveTo(teacher.x - 14, 160); g.lineTo(60, H); g.lineTo(900, H); g.lineTo(teacher.x + 14, 160); g.fill();
      }
      if (plane) pic(g, ctx.img('paper/plane.svg'), plane.x, plane.y, 92, { flip: plane.s, a: Math.sin(clock * 3) * 0.12 });
      pic(g, ctx.img('paper/bin.svg'), bin.x, bin.y, 100);
      for (const q of litter) pic(g, ctx.img('paper/ball.svg'), q.x, q.y, 30, { a: q.a });
      for (const q of [...kids].sort((a, b) => a.y - b.y)) {
        const x = q.x + sway(q);
        pic(g, ctx.img(`paper/kid-${q.n}.svg`), x, q.y + 46 - q.up * 22, 168);
        if (q.mad > 0) { text(g, '怒', x + 56, q.y - 70, { size: 32, fill: '#E8533F', line: '#fff' }); }
      }
      g.drawImage(ctx.img('paper/desk.svg'), 0, H - 116, W, 140);
      const to = aim();
      if (to) {
        for (let i = 1; i < 9; i++) { const k = i / 9; g.fillStyle = 'rgba(255,255,255,.9)'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(HAND[0] + (to[0] - HAND[0]) * k, HAND[1] + (to[1] - HAND[1]) * k - Math.sin(k * Math.PI) * 110, 7 - k * 3, 0, TAU); g.fill(); g.stroke(); }
        // 後面的關卡準星會抖
        g.strokeStyle = '#E8533F'; g.lineWidth = 6; g.beginPath(); g.arc(to[0], to[1], 24, 0, TAU); g.moveTo(to[0] - 34, to[1]); g.lineTo(to[0] + 34, to[1]); g.moveTo(to[0], to[1] - 34); g.lineTo(to[0], to[1] + 34); g.stroke();
      }
      for (const b of balls) { const k = b.t / AIR; pic(g, ctx.img('paper/ball.svg'), HAND[0] + (b.x1 - HAND[0]) * k, HAND[1] + (b.y1 - HAND[1]) * k - Math.sin(k * Math.PI) * 110, 62 - k * 28, { a: b.t * 14 }); }
      if (cool <= 0 && !over) pic(g, ctx.img('paper/ball.svg'), HAND[0] - (sling.pull?.[0] || 0) * 0.12, HAND[1] - (sling.pull?.[1] || 0) * 0.08, 66);
      hearts(g, 40, 34, lives, LIVES);
      if (!free) { bar(g, 176, 22, 250, 26, left / total, left < 12 ? '#E8533F' : '#5CC3E8'); text(g, `${Math.ceil(Math.max(0, left))} 秒`, 476, 36, { size: 26 }); }
      plate(g, 736, 12, 204, 48, free ? `${score} 分` : `${score} / ${goal} 分`, { size: 27, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
