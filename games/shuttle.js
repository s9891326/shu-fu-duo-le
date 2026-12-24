import { INK, pic } from '../js/core/kit.js';
import { Floats, hearts, plate, shadow, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const FLOOR = 652;
const [NET, NETTOP] = [480, 432];
const [L, R] = [70, 890];
const REACH = 118; // 球拍搆得到的距離
export const needs = () => ({ assets: ['bg', 'me', 'foe', 'racket', 'cock'].map((q) => `shuttle/${q}.svg`) });

export default function shuttle(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 3, 7);
  const floats = new Floats();
  const me = { x: 250, n: 0, swing: 0, cool: 0, jump: 0 };
  const pc = { x: 710, n: 0, swing: 0, jump: 0, plan: null };
  let ball = null;
  let rally = 0;
  let hits = 0;
  let lives = LIVES;
  let serve = 1;
  let wait = 1;
  let smashes = 0;
  let clock = 0;
  let think = 0;
  let drop = null; // 落地的球
  let over = false;
  const hard = () => (free ? Math.min(18, hits / 5) : lv);
  const h9 = () => Math.min(9, hard());
  const fast = () => Math.max(free ? 0.42 : 0.6, 1 - rally * 0.012 - Math.max(0, hard() - 9) * 0.02);
  ctx.say('小雞會自己跑。球進到圈圈裡，就點對面場地想打的地方。點高是高遠球，球還很高時點低處就是殺球！');

  const spot = (b, t) => {
    const s = clamp(t / b.T);
    const k = 1 - (1 - s) ** 1.55; // 羽球會愈飛愈慢
    return [b.x0 + (b.x1 - b.x0) * k, b.y0 + (FLOOR - b.y0) * s ** b.fall - Math.sin(Math.PI * s ** 0.8) * b.arc];
  };
  function shoot(from, x0, y0, x1, kind) {
    const b = { from, kind, x0, y0, x1, t: 0, T: { lob: 1.75, drive: 1.18, drop: 1.12, smash: 0.62 }[kind] * fast(), arc: { lob: 300, drive: 70, drop: 90, smash: 0 }[kind], fall: kind === 'smash' ? 1 : 1.7 };
    // 一定過得了網
    for (let i = 0; i < 60; i++) {
      let y = FLOOR;
      for (let t = 0; t < b.T; t += 0.01) { const q = spot(b, t); if (Math.abs(q[0] - NET) < 12) { y = q[1]; break; } }
      if (y < NETTOP - 14) break;
      b.arc += 9; b.T += 0.006;
    }
    ball = b;
    // 接球的人什麼時候、在哪裡打得到
    const [lo, hi] = from === 'me' ? [NET + 34, R] : [L, NET - 34];
    b.best = null;
    for (let t = 0; t < b.T; t += 0.02) { const [x, y] = spot(b, t); if (x >= lo && x <= hi && y > (kind === 'lob' ? 330 : 380) && t > b.T * 0.35) { b.best = { t, x, y }; break; } }
    b.best ||= { t: b.T * 0.9, x: x1, y: 560 };
    if (from === 'me') {
      const h = h9();
      const away = Math.abs(b.best.x - pc.x);
      const miss = ramp(h, 0.17, 0.05) + (kind === 'smash' ? ramp(h, 0.42, 0.2) : 0) + clamp((away - 140) / 420) * ramp(h, 0.5, 0.26);
      pc.plan = { miss: !free && r() < miss, t: b.best.t + (kind === 'smash' ? 0 : r.range(0, 0.1)) };
    }
  }
  function hitBall(who, x, y, x1, kind) {
    rally++;
    who.swing = 0.28;
    if (y < 380) who.jump = 0.35;
    shoot(who === me ? 'me' : 'pc', x, y, x1, kind);
    ctx.audio.hit({ f: kind === 'smash' ? 900 : 1500, q: 2, t: 0.07, gain: kind === 'smash' ? 0.9 : 0.5 });
    if (kind === 'smash') { ctx.audio.whoosh(); ctx.fx.spray(x, y, 12, { color: ['#FFCF33', '#fff'], speed: 300, g: 0 }); }
  }
  function swing(p) {
    if (over || me.cool > 0) return;
    const near = ball && ball.from === 'pc' ? spot(ball, ball.t) : null;
    if (!near || Math.hypot(near[0] - me.x - 24, (near[1] - 470) * 0.72) > REACH || near[0] > NET - 6) {
      me.swing = 0.28; me.cool = 0.4;
      ctx.audio.whoosh();
      if (near) floats.add('揮空！', me.x, 340, '#fff', 30);
      return;
    }
    const [x, y] = near;
    const x1 = p.x > NET + 20 ? clamp(p.x, NET + 50, R - 14) : R - 80;
    const kind = p.y < 330 ? 'lob' : y < 412 ? 'smash' : x1 < NET + 150 ? 'drop' : 'drive';
    hitBall(me, x, y, x1, kind);
    hits++;
    if (kind === 'smash') { smashes++; floats.add('殺球！', me.x, 290, '#FFCF33', 44); if (smashes === 5) ctx.event('smasher'); } else if (kind === 'drop') floats.add('放小球', me.x, 320, '#fff', 30);
    if (free) ctx.score(hits);
  }
  function point(mine) {
    drop = { x: ball.x1, t: 0 };
    ball = null;
    rally = 0;
    wait = 1.25;
    serve = mine ? 1 : -1;
    if (mine) { me.n++; ctx.audio.coin(me.n); ctx.fx.sparkle(drop.x, FLOOR - 20, 8, 60); floats.add('得分！', 480, 260, '#FFCF33', 56); } else { pc.n++; ctx.audio.hurt(); floats.add('掉地上了', 480, 260, '#FF9A8A', 48); }
    if (free) { if (!mine && !--lives) { over = true; ctx.fail('喘到不行，換人上場。'); } return; }
    ctx.setProgress(me.n / goal);
    if (me.n >= goal) { over = true; ctx.finish(pc.n ? `${me.n} 比 ${pc.n}，贏了！` : `${me.n} 比 0，對手把球拍收起來了。`); } else if (pc.n >= goal) { over = true; ctx.fail(`${me.n} 比 ${pc.n}，再打一場。`); }
  }
  return {
    timed: true,
    down(p) { swing(p); },
    bot() {
      if (over || think-- > 0 || !ball || ball.from !== 'pc') return null;
      const [x, y] = spot(ball, ball.t);
      if (x > NET - 10 || y < 345 || Math.hypot(x - me.x - 24, (y - 470) * 0.72) > REACH - 8) return null;
      think = 8;
      return { tap: [pc.x > 690 ? 560 : 860, y < 410 ? 480 : r() < 0.5 ? 200 : 480] };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const q of [me, pc]) { q.swing = Math.max(0, q.swing - dt); q.jump = Math.max(0, q.jump - dt); }
      me.cool = Math.max(0, me.cool - dt);
      if (drop) drop.t += dt;
      if (over) return;
      if (!ball) {
        me.x += clamp(250 - me.x, -260 * dt, 260 * dt); pc.x += clamp(710 - pc.x, -260 * dt, 260 * dt);
        wait -= dt;
        if (wait <= 0) { drop = null; if (serve > 0 && !free) { hitBall(me, me.x + 40, 430, r.range(640, 820), 'lob'); } else hitBall(pc, pc.x - 40, 430, r.range(130, 340), 'lob'); }
        return;
      }
      ball.t += dt;
      // 自己會跑到球會下來的地方，打完回中間
      const go = (q, to, v) => { q.x += clamp(to - q.x, -v * dt, v * dt); };
      go(me, ball.from === 'pc' ? clamp(ball.best.x - 24, L + 20, NET - 60) : 260, 345);
      go(pc, ball.from === 'me' ? clamp(ball.best.x + 24, NET + 60, R - 20) : 700, ramp(h9(), 270, 390) + (free ? 200 : 0));
      if (ball.from === 'me' && ball.t >= pc.plan.t) {
        const [x, y] = spot(ball, ball.t);
        const near = Math.hypot(x - pc.x + 24, (y - 470) * 0.72) < REACH + (free ? 200 : 0);
        if (near && !pc.plan.miss) {
          const h = h9();
          const kind = y < 415 && r() < ramp(h, 0.08, 0.42) ? 'smash' : r() < ramp(h, 0.15, 0.5) ? r.pick(['drop', 'drive']) : 'lob';
          // 愈強的對手愈會打你不在的那一邊
          const far = me.x > 255 ? r.range(100, 170) : r.range(330, 425);
          const x1 = r() < ramp(h, 0.25, 0.75) ? far : r.range(120, 400);
          hitBall(pc, x, y, kind === 'drop' ? r.range(350, 425) : kind === 'smash' ? clamp(x1, 110, 380) : x1, kind);
          return;
        }
        if (pc.plan.miss && near) { pc.swing = 0.28; pc.plan.t = 99; ctx.audio.whoosh(); }
      }
      if (ball && ball.t >= ball.T) point(ball.from === 'me');
    },
    draw(g) {
      g.drawImage(ctx.img('shuttle/bg.svg'), 0, 0, W, H);
      // 球網
      g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(NET - 5, NETTOP, 10, 120);
      g.strokeStyle = 'rgba(18,52,59,.5)'; g.lineWidth = 2; for (let y = NETTOP + 12; y < NETTOP + 120; y += 12) { g.beginPath(); g.moveTo(NET - 5, y); g.lineTo(NET + 5, y); g.stroke(); }
      g.fillStyle = INK; g.fillRect(NET - 7, NETTOP - 4, 14, FLOOR - NETTOP + 14);
      g.fillStyle = '#F4FAFA'; g.fillRect(NET - 3, NETTOP, 6, FLOOR - NETTOP + 6);
      g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.roundRect(NET - 12, NETTOP - 10, 24, 18, 6); g.fill(); g.stroke();
      if (ball) { const k = ball.t / ball.T; g.strokeStyle = ball.from === 'pc' ? '#E8533F' : '#fff'; g.lineWidth = 5; g.globalAlpha = 0.35 + k * 0.6; g.beginPath(); g.ellipse(ball.x1, FLOOR + 6, 44 - k * 18, 13 - k * 5, 0, 0, TAU); g.stroke(); g.globalAlpha = 1; }
      const body = (q, img, flip, moving) => {
        const up = Math.sin((q.jump / 0.35) * Math.PI) * 60;
        shadow(g, q.x, FLOOR + 6, 62 - up * 0.3, 12);
        const y = FLOOR + 4 - 103 - up - (moving ? Math.abs(Math.sin(clock * 14)) * 7 : 0);
        const k = q.swing / 0.28;
        g.save();
        g.translate(q.x, y); g.scale(flip, 1);
        g.save();
        g.translate(47, -35); g.rotate(q.swing ? 1.7 - k * 2.6 : 0.25 + Math.sin(clock * 4) * 0.06);
        g.drawImage(ctx.img('shuttle/racket.svg'), -35, -160, 70, 180);
        g.restore();
        g.drawImage(ctx.img(img), -85, -105, 170, 210);
        g.restore();
      };
      body(pc, 'shuttle/foe.svg', -1, ball?.from === 'me');
      body(me, 'shuttle/me.svg', 1, ball?.from === 'pc');
      if (ball) {
        const [x, y] = spot(ball, ball.t);
        const [px, py] = spot(ball, Math.max(0, ball.t - 0.02));
        for (let i = 1; i < 9; i++) { const q = spot(ball, Math.max(0, ball.t - i * 0.018)); g.fillStyle = ball.kind === 'smash' ? 'rgba(255,207,51,.5)' : 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(q[0], q[1], 9 - i, 0, TAU); g.fill(); }
        if (ball.from === 'pc' && x < NET && Math.hypot(x - me.x - 24, (y - 470) * 0.72) < REACH) { g.strokeStyle = y < 412 ? '#FFCF33' : '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(x, y, 42, 0, TAU); g.stroke(); if (y < 412) text(g, '可以殺', x, y - 64, { size: 27, fill: '#FFCF33' }); }
        pic(g, ctx.img('shuttle/cock.svg'), x, y, 46, { a: Math.atan2(y - py, x - px) - Math.PI / 2 });
      } else if (drop) pic(g, ctx.img('shuttle/cock.svg'), drop.x, FLOOR - 8 - Math.abs(Math.sin(Math.min(1, drop.t * 2.4) * Math.PI)) * 26, 46, { a: 1.3 });
      else if (!over) pic(g, ctx.img('shuttle/cock.svg'), serve > 0 && !free ? me.x + 50 : pc.x - 50, 470, 46);
      if (free) { hearts(g, 40, 34, lives, LIVES); plate(g, 740, 12, 200, 48, `${hits} 拍`, { size: 27, fill: '#FFCF33' }); } else {
        plate(g, 300, 14, 130, 60, `你 ${me.n}`, { size: 34, fill: '#E8533F', color: '#fff' });
        plate(g, 530, 14, 130, 60, `狐狸 ${pc.n}`, { size: 30, fill: '#2F7FA8', color: '#fff' });
        text(g, `先拿 ${goal} 分`, 480, 100, { size: 25 });
      }
      if (rally > 4) text(g, `來回 ${rally} 拍`, 480, 140, { size: 28, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
