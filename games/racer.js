import { pic } from '../js/core/kit.js';
import { blink } from '../js/core/arcade.js';
import { bar, Floats, hearts, plate } from '../js/core/hud.js';
import { clamp, ramp, W, H } from '../js/core/util.js';

const LANES = [285, 415, 545, 675];
const Y = 590;
export const needs = () => ({ assets: ['bg', 'me', 'foe-1', 'foe-2', 'foe-3', 'foe-4', 'oil', 'coin'].map((q) => `racer/${q}.svg`) });

export default function racer(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  const speed0 = ramp(lv, 420, 700);
  const goal = free ? Infinity : ramp(lv, 14000, 34000);
  const fast = (x) => (free ? Math.min(980, 480 + x / 130) : speed0); // 無限模式愈開愈快
  let list = [];
  // 每一波至少留一條路，而且跟上一波的路隔得不會太遠
  let way = r.int(0, 3);
  let at = 1100;
  const grow = (to) => { for (; at < to; at += fast(at) * r.range(ramp(lv, 1.1, 0.78), ramp(lv, 1.6, 1.05))) {
    way = clamp(way + r.int(-1, 1), 0, 3);
    const shut = r.shuffle([0, 1, 2, 3].filter((k) => k !== way)).slice(0, r() < ramp(lv, 0.15, 0.6) ? 3 : r.int(1, 2));
    for (const k of shut) { const oil = lv > 1 && r() < 0.2; list.push({ k, x: LANES[k], at: at + r.range(-50, 50), kind: oil ? 'oil' : `foe-${r.int(1, 4)}` }); }
    if (r() < 0.6) list.push({ k: way, x: LANES[way], at, kind: 'coin' });
  } };
  grow(free ? 5000 : goal - 700);
  const me = { x: 545, a: 0, safe: 0, slip: 0 };
  let run = 0;
  let lives = 3;
  let coins = 0;
  let clock = 0;
  let over = false;
  const floats = new Floats();
  const speed = () => fast(run) * (1 + (run / goal) * 0.15) * (me.slip > 0 ? 0.7 : 1);
  ctx.say('車子會跟著你左右移動，閃過前面的車，撿金幣可以補命。');
  return {
    timed: true,
    css: 'ew-resize',
    keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'],
    bot() {
      if (over) return null;
      const v = speed();
      const cost = LANES.map((x, k) => {
        let c = Math.abs(x - me.x) * 0.02;
        for (const q of list) {
          const d = q.at - run;
          if (q.kind === 'coin') { if (q.k === k && !q.got && d > 0 && d < 700) c -= 2; continue; }
          if (d < -130 || d > v * 1.25) continue;
          if (q.k === k) c += 1000 - d * 0.5;
          else if (d < 170 && Math.abs(q.x - (me.x + x) / 2) < Math.abs(x - me.x) / 2 + 40) c += 1500; // 中間有車擋著，不能橫切
        }
        return c;
      });
      return { move: [LANES[cost.indexOf(Math.min(...cost))], Y] };
    },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      if (over) return;
      run += speed() * dt;
      ctx.setProgress(run / goal);
      if (free) { list = list.filter((q) => q.at > run - 300); grow(run + 5000); ctx.score(Math.floor(run / 50)); }
      me.safe = Math.max(0, me.safe - dt);
      me.slip = Math.max(0, me.slip - dt);
      const k = (c) => (ctx.keys.has(c) ? 1 : 0);
      const dir = Math.max(k('ArrowRight'), k('KeyD')) - Math.max(k('ArrowLeft'), k('KeyA'));
      const from = me.x;
      if (me.slip > 0) me.x += Math.sin(clock * 16) * 160 * dt; else if (dir) me.x += dir * 430 * dt; else if (p.touch ? p.down : p.inside) me.x += clamp(p.x - me.x, -520 * dt, 520 * dt);
      me.x = clamp(me.x, 264, 696);
      me.a += (clamp((me.x - from) / dt / 1500, -0.25, 0.25) - me.a) * Math.min(1, dt * 12);
      if (run >= goal) { over = true; ctx.finish(`開到終點，撿了 ${coins} 枚金幣。`); return; }
      for (const q of list) {
        const d = q.at - run;
        if (q.got || Math.abs(d) > 125 || Math.abs(q.x - me.x) > 62) continue;
        if (q.kind === 'coin') { if (Math.abs(d) > 80) continue; q.got = true; coins++; ctx.audio.coin(coins % 12); floats.add('+1', q.x, Y - 70); if (coins % 8 === 0 && lives < 3) { lives++; floats.add('補一條命', q.x, Y - 100); } continue; }
        if (q.kind === 'oil') { if (Math.abs(d) < 70 && !me.slip && !me.safe) { me.slip = 0.9; ctx.audio.whoosh(); floats.add('打滑！', me.x, Y - 90, '#fff'); q.got = true; } continue; }
        if (me.safe || Math.abs(d) > 116) continue;
        lives--;
        me.safe = 1.8;
        ctx.audio.boom();
        ctx.fx.spray((q.x + me.x) / 2, Y - d / 2, 20, { color: ['#FFCF33', '#E8533F', '#fff'], speed: 300 });
        if (!lives) { over = true; ctx.fail(free ? `車子撞壞了，撿了 ${coins} 枚金幣。` : `車子撞壞了，離終點還有 ${Math.round((goal - run) / 50)} 公尺。`); return; }
      }
    },
    draw(g) {
      const y = run % H;
      g.drawImage(ctx.img('racer/bg.svg'), 0, y, W, H);
      g.drawImage(ctx.img('racer/bg.svg'), 0, y - H, W, H + 1);
      g.fillStyle = 'rgba(255,255,255,.8)';
      for (const x of [350, 480, 610]) for (let k = -120 + (run % 120); k < H; k += 120) g.fillRect(x - 4, k, 8, 60);
      for (const flat of [true, false]) for (const q of list) {
        const at = Y - (q.at - run);
        if (at < -100 || at > H + 100 || (q.got && q.kind === 'coin') || flat !== (q.kind === 'oil' || q.kind === 'coin')) continue;
        pic(g, ctx.img(`racer/${q.kind}.svg`), q.x, at, q.kind === 'coin' ? 50 : 80);
      }
      const end = Y - (goal - run);
      if (end > -40) for (let x = 0; x < 26; x++) for (let k = 0; k < 2; k++) { g.fillStyle = (x + k) % 2 ? '#fff' : '#12343B'; g.fillRect(220 + x * 20, end - 90 + k * 20, 20, 20); }
      if (!blink(me.safe, clock) || over) pic(g, ctx.img('racer/me.svg'), me.x, Y, 80, { a: me.slip > 0 ? Math.sin(clock * 20) * 0.35 : me.a });
      hearts(g, 40, 30, lives, 3);
      plate(g, 16, 66, 124, 42, `${coins} 金幣`, { size: 23, fill: '#FFCF33' });
      if (free) plate(g, 770, 8, 174, 44, `${Math.floor(run / 50)} 公尺`, { size: 25 });
      else {
        g.save();
        g.translate(930, 690);
        g.rotate(-Math.PI / 2);
        bar(g, 0, -34, 640, 26, run / goal, '#6CBF4B');
        g.restore();
      }
      floats.draw(g);
    },
  };
}
