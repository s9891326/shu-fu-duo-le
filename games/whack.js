import { Scene } from '../js/core/scene.js';
import { Floats, clock as clockBar, hearts, plate, text } from '../js/core/hud.js';
import { clamp, easeOut, ramp, TAU, W, H } from '../js/core/util.js';

const TIME = 45;
const LIVES = 3;

export const needs = () => ({ assets: ['bg', 'mole', 'mole-hit', 'helmet', 'helmet-hit', 'gold', 'gold-hit', 'bunny', 'bunny-hit'].map((n) => `whack/${n}.svg`), tools: ['mallet'] });

export default function whack(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const cols = lv < 4 ? 3 : 4;
  const holes = [];
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < cols; x++) holes.push({ x: 480 + (x - (cols - 1) / 2) * (cols === 3 ? 270 : 194), y: 318 + y * 168, who: null });
  }
  const stay = ramp(lv, 1.45, 0.78);
  const gap = ramp(lv, 0.95, 0.46);
  const helmets = lv < 2 ? 0 : ramp(lv, 0.12, 0.3);
  const bunnies = lv < 1 ? 0 : ramp(lv, 0.12, 0.24);
  const goal = Math.round((TIME / gap) * (1 - bunnies) * ramp(lv, 0.5, 0.66));
  const floats = new Floats();
  let life = LIVES;
  let score = 0;
  let combo = 0;
  let time = TIME;
  let wait = 0.5;
  let clock = 0;
  let over = false;
  const swing = { x: 0, y: 0, t: 0 };
  const scene = new Scene(ctx, paint);
  ctx.say(`45 秒內敲到 ${goal} 分。${bunnies ? '不要敲到兔子，' : ''}金色地鼠算 3 分。`);

  function pop() {
    const free = holes.filter((h) => !h.who);
    if (!free.length) return;
    const k = r();
    const kind = k < bunnies ? 'bunny' : k < bunnies + helmets ? 'helmet' : k > 0.93 ? 'gold' : 'mole';
    r.pick(free).who = { kind, t: 0, stay: stay * (kind === 'gold' ? 0.75 : kind === 'helmet' ? 1.35 : 1) * r.range(0.85, 1.15), hp: kind === 'helmet' ? 2 : 1, hit: 0, shake: 0 };
    ctx.audio.tone({ f: 300, to: 520, t: 0.07, gain: 0.1 });
  }
  const up = (w) => (w.hit ? 1 - easeOut(clamp((w.hit - 0.3) / 0.25)) : Math.min(easeOut(clamp(w.t / 0.13)), 1 - clamp((w.t - w.stay) / 0.14)));

  function strike(p) {
    if (over) return;
    Object.assign(swing, { x: p.x, y: p.y, t: 1 });
    // 前排蓋住後排，所以從下面往上找
    const h = [...holes].reverse().find((q) => q.who && !q.who.hit && up(q.who) > 0.3 && Math.abs(p.x - q.x) < 82 && p.y < q.y + 34 && p.y > q.y - 158 * up(q.who));
    if (!h) { ctx.audio.thud(); combo = 0; return; }
    const w = h.who;
    const y = h.y - 80;
    ctx.fx.add({ x: p.x, y: p.y, r: 44, life: 0.25, kind: 'ring', color: '#FFCF33' });
    ctx.fx.spray(p.x, p.y, 8, { color: ['#FFCF33', '#fff'], speed: 260, kind: 'star', r: 16 });
    if (w.kind === 'bunny') {
      w.hit = 0.001;
      combo = 0;
      life--;
      ctx.audio.hurt();
      floats.add('是兔子！', h.x, y - 40, '#F2789F', 40);
      if (life <= 0) { over = true; ctx.fail(`敲到三次兔子了，拿到 ${score} 分。`); }
      return;
    }
    w.hp--;
    ctx.audio.hit({ f: 700, q: 1, t: 0.08, gain: 0.7 });
    if (w.hp > 0) { w.shake = 1; w.t = Math.min(w.t, 0.3); ctx.audio.click(); floats.add('鏗！', h.x, y - 40, '#fff', 34); return; }
    w.hit = 0.001;
    combo++;
    const plus = (w.kind === 'gold' ? 3 : w.kind === 'helmet' ? 2 : 1) + (combo % 10 === 0 ? 3 : 0);
    score += plus;
    ctx.audio.pop();
    if (plus > 1) ctx.audio.coin(plus);
    floats.add(combo % 10 === 0 ? `連敲 ${combo} 下 +${plus}` : `+${plus}`, h.x, y - 40, plus > 1 ? '#FFCF33' : '#fff', plus > 1 ? 44 : 34);
    ctx.setProgress(score / goal);
    if (score >= goal) { over = true; ctx.finish(`菜園保住了，還剩 ${Math.ceil(time)} 秒。`); }
  }

  return {
    get state() { return { holes, over, up }; },
    timed: true,
    cursor: 'mallet',
    down: strike,
    update(dt) {
      clock += dt;
      floats.update(dt);
      swing.t = Math.max(0, swing.t - dt * 6);
      for (const h of holes) {
        const w = h.who;
        if (!w) continue;
        w.shake = Math.max(0, w.shake - dt * 4);
        if (w.hit) { w.hit += dt; if (w.hit > 0.55) h.who = null; continue; }
        w.t += dt;
        if (w.t > w.stay + 0.14) { h.who = null; if (w.kind !== 'bunny') combo = 0; }
      }
      if (over) return;
      const before = time;
      time = Math.max(0, time - dt);
      if (time < 10 && Math.ceil(time) !== Math.ceil(before)) ctx.audio.hit({ f: 2400, q: 4, t: 0.04, gain: 0.35 });
      wait -= dt;
      if (wait <= 0) {
        pop();
        if (r() < ramp(lv, 0.05, 0.3)) pop();
        wait = gap * r.range(0.75, 1.25);
      }
      if (time <= 0) { over = true; ctx.fail(`時間到，拿到 ${score} 分，還差 ${goal - score} 分。`); }
    },
    draw(g) {
      scene.draw(g);
      for (const h of holes) {
        const w = h.who;
        if (!w) continue;
        const k = up(w);
        g.save();
        g.beginPath();
        g.rect(h.x - 110, h.y - 230, 220, 230);
        g.ellipse(h.x, h.y, 74, 27, 0, 0, Math.PI);
        g.clip();
        g.translate(h.x + (w.shake ? Math.sin(clock * 70) * 6 * w.shake : 0), h.y + 26 + (1 - k) * 180);
        const flat = w.hit && w.hit < 0.12 ? 0.82 : 1;
        g.scale(2 - flat, flat);
        g.drawImage(ctx.img(`whack/${w.kind}${w.hit || w.shake > 0.5 ? '-hit' : ''}.svg`), -72, -162, 144, 162);
        g.restore();
        // 洞口前緣的土
        g.strokeStyle = '#8A5A2E';
        g.lineWidth = 9;
        g.beginPath();
        g.ellipse(h.x, h.y, 78, 30, 0, 0.12, Math.PI - 0.12);
        g.stroke();
      }
      hearts(g, 34, 36, bunnies ? life : 0, bunnies ? LIVES : 0);
      plate(g, 405, 14, 150, 46, `${score} / ${goal}`, { size: 27, fill: '#FFF3D1' });
      clockBar(g, 700, 24, 244, time, TIME);
      text(g, `${Math.ceil(time)}`, 680, 36, { size: 26, align: 'right' });
      floats.draw(g);
    },
  };

  function paint(g) {
    g.drawImage(ctx.img('whack/bg.svg'), 0, 0, W, H);
    for (const h of holes) {
      g.fillStyle = '#C98B4E';
      g.strokeStyle = '#12343B';
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(h.x, h.y + 3, 92, 40, 0, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = '#3C2A20';
      g.beginPath();
      g.ellipse(h.x, h.y, 74, 27, 0, 0, TAU);
      g.fill();
    }
  }
}
