import { Scene } from '../js/core/scene.js';
import { Wish } from '../js/core/wish.js';
import { clamp, lerp, ramp, TAU, W, H } from '../js/core/util.js';

// want：要夾幾隻；pick：指定哪幾種；slip：沒夾在正中間會滑掉
const LEVELS = [
  { pile: 8, want: 3 }, { pile: 9, want: 3, pick: true }, { pile: 10, want: 4 }, { pile: 11, want: 3, pick: true, slip: true }, { pile: 12, want: 4, pick: true, slip: true },
  { pile: 13, want: 4, pick: true, slip: true }, { pile: 14, want: 5, pick: true, slip: true }, { pile: 15, want: 5, pick: true, slip: true },
  { pile: 16, want: 5, pick: true, slip: true }, { pile: 18, want: 6, pick: true, slip: true },
];
const LEFT = 218;
const RIGHT = 896;
const FLOOR = 634;
const TOP = 170;
const CHUTE = 134;

export const needs = () => ({ assets: ['claw/bg.svg', ...Array.from({ length: 10 }, (_, i) => `claw/doll-${i + 1}.svg`)] });

export default function claw(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { pile, want, pick, slip } = LEVELS[lv];
  const size = ramp(lv, 50, 40);
  const kinds = r.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const dolls = Array.from({ length: pile }, (_, i) => ({
    kind: kinds[i % 10], r: size * r.range(0.95, 1.05), x: r.range(LEFT + 60, RIGHT - 60), y: 560 - i * 62, vx: 0, vy: 0, a: r.range(-0.4, 0.4), va: 0, away: false,
  }));
  const wish = new Wish({ kinds: pick ? kinds.slice(0, want) : null, count: want, image: (k) => ctx.img(`claw/doll-${k}.svg`) });
  const arm = { x: 560, y: TOP, open: 1, state: 'idle', t: 0, sway: 0, vs: 0 };
  let target = 560;
  let held = null;
  let drop = false;
  let missed = 0;
  let hint = 0;
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('claw/bg.svg'), 0, 0, W, H));
  const tip = pick ? '上面是想要的娃娃。按住左右移動，放開就夾。' : '按住左右移動爪子，對準娃娃再放開。';
  ctx.say(tip);

  // 娃娃當成圓球，互相推開、往下掉
  function settle(dt) {
    for (const d of dolls) {
      if (d === held) continue;
      d.vy += 1500 * dt;
      d.vx *= 0.96;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.a += d.va * dt;
      d.va *= 0.94;
    }
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < dolls.length; i++) {
        const a = dolls[i];
        if (a === held || a.away) continue;
        for (let j = i + 1; j < dolls.length; j++) {
          const b = dolls[j];
          if (b === held || b.away) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.01;
          const over = a.r + b.r - 4 - d;
          if (over <= 0) continue;
          const px = (dx / d) * over * 0.5;
          const py = (dy / d) * over * 0.5;
          a.x -= px; a.y -= py; b.x += px; b.y += py;
          a.vx -= px * 2; b.vx += px * 2;
          if (py > 0) a.vy *= 0.6; else b.vy *= 0.6;
        }
        a.x = clamp(a.x, LEFT + a.r, RIGHT - a.r);
        if (a.y > FLOOR - a.r) { a.y = FLOOR - a.r; a.vy = Math.min(0, a.vy * -0.2); }
      }
    }
  }
  for (let i = 0; i < 260; i++) settle(1 / 60);

  const under = () => dolls.filter((d) => !d.away && Math.abs(d.x - arm.x) < d.r * 0.95).sort((a, b) => a.y - b.y)[0];
  function go(state) { arm.state = state; arm.t = 0; }

  function grab() {
    const d = under();
    const reach = d ? d.r * ramp(lv, 0.95, 0.5) + missed * 5 : 0;
    const off = d ? Math.abs(d.x - arm.x) : Infinity;
    if (off < reach) {
      held = d;
      d.slip = slip && off > reach * 0.6;
      ctx.audio.click();
    } else {
      miss('差一點點，再夾一次。');
      if (d) { d.vx = Math.sign(d.x - arm.x || 1) * 160; d.va = 3 * Math.sign(d.vx); }
    }
  }
  function miss(text) {
    missed++;
    ctx.event('miss');
    ctx.say(text);
    ctx.audio.tone({ f: 420, to: 210, t: 0.16, gain: 0.2 });
  }

  return {
    get state() { return { dolls, wish, arm, busy: arm.state !== 'idle' || drop || !!held }; },
    css: 'ew-resize',
    hint() { hint = 1.8; },
    down(p) { if (arm.state === 'idle') { target = p.x; ctx.say(tip); } },
    up() { if (arm.state === 'idle' && wish.left) drop = true; },
    update(dt, p) {
      hint = Math.max(0, hint - dt);
      wish.update(dt);
      settle(dt);
      arm.t += dt;
      const before = arm.x;
      if (arm.state === 'idle') {
        if ((p.down || (p.inside && !p.touch)) && !drop) target = p.x;
        target = clamp(target, LEFT + 34, RIGHT - 34);
        arm.x += clamp(target - arm.x, -620 * dt, 620 * dt);
        if (Math.abs(arm.x - before) > 0.6) ctx.audio.loop('mower', 0.18);
        if (drop && Math.abs(target - arm.x) < 1) { drop = false; go('drop'); }
      } else if (arm.state === 'drop') {
        const d = under();
        const stop = d ? d.y - d.r * 0.55 : FLOOR - 40;
        arm.y = Math.min(stop, arm.y + 470 * dt);
        ctx.audio.loop('mower', 0.28);
        if (arm.y >= stop) go('close');
      } else if (arm.state === 'close') {
        arm.open = Math.max(0, 1 - arm.t / 0.28);
        if (arm.t > 0.36) { grab(); go('lift'); }
      } else if (arm.state === 'lift') {
        arm.y = Math.max(TOP, arm.y - 330 * dt);
        ctx.audio.loop('mower', 0.28);
        if (held?.slip && arm.y < 380) {
          held.va = 4;
          held = null;
          miss('滑掉了。夾在正中間會比較穩。');
        }
        if (arm.y <= TOP) go(held ? 'carry' : 'open');
      } else if (arm.state === 'carry') {
        arm.x = Math.max(CHUTE, arm.x - 430 * dt);
        ctx.audio.loop('mower', 0.2);
        if (arm.x <= CHUTE) {
          held.away = true;
          held.vx = 0;
          held.vy = 0;
          held = null;
          missed = 0;
          go('open');
        }
      } else if (arm.state === 'open') {
        arm.open = Math.min(1, arm.t / 0.25);
        if (arm.t > 0.3) { target = Math.max(arm.x, LEFT + 34); go('idle'); }
      }
      // 吊繩會晃
      arm.vs += (-arm.sway * 60 - (arm.x - before) * 3.5 - arm.vs * 3) * dt;
      arm.sway += arm.vs * dt;
      if (held) {
        held.x = arm.x + Math.sin(arm.sway) * 40;
        held.y = arm.y + held.r * 0.72;
        held.a = lerp(held.a, arm.sway * 0.8, 0.15);
        held.vx = 0;
        held.vy = 0;
      }
      for (let i = dolls.length - 1; i >= 0; i--) {
        const d = dolls[i];
        if (!d.away || d.y < 700) continue;
        dolls.splice(i, 1);
        ctx.audio.thud();
        if (wish.take(d.kind)) {
          ctx.audio.step();
          ctx.fx.sparkle(CHUTE, 600, 8, 50);
          ctx.setProgress(wish.done);
          if (!wish.left) setTimeout(() => ctx.finish(), 600);
        } else {
          ctx.say('這隻也很可愛，一起帶回家。');
        }
      }
    },
    draw(g) {
      scene.draw(g);
      for (const d of dolls) if (d !== held) doll(g, d);
      cable(g);
      wish.draw(g, W / 2, 35, 50, 70);
      if (hint > 0) {
        g.save();
        g.globalAlpha = Math.abs(Math.sin(hint * 5));
        g.strokeStyle = '#F2789F';
        g.lineWidth = 8;
        for (const d of dolls) {
          if (d.away || !wish.wants(d.kind)) continue;
          g.beginPath();
          g.arc(d.x, d.y, d.r + 5, 0, TAU);
          g.stroke();
        }
        g.restore();
      }
    },
  };

  function doll(g, d) {
    g.save();
    if (d.away) { g.beginPath(); g.rect(0, 0, W, FLOOR + 4); g.clip(); }
    g.translate(d.x, d.y);
    g.rotate(d.a);
    const s = d.r * (120 / 54);
    g.drawImage(ctx.img(`claw/doll-${d.kind}.svg`), -s / 2, -s / 2, s, s);
    g.restore();
  }

  function cable(g) {
    const s = size / 46;
    // 對準線
    if (arm.state === 'idle') {
      g.strokeStyle = 'rgba(242,120,159,.55)';
      g.lineWidth = 4;
      g.setLineDash([10, 12]);
      g.beginPath();
      g.moveTo(arm.x, arm.y + 40);
      g.lineTo(arm.x, FLOOR - 4);
      g.stroke();
      g.setLineDash([]);
    }
    g.strokeStyle = '#12343B';
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(arm.x, 72);
    g.lineTo(arm.x, arm.y - 30);
    g.stroke();
    g.strokeStyle = '#C9DADB';
    g.lineWidth = 6;
    g.stroke();
    g.fillStyle = '#FFCF33';
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(arm.x - 40, 72, 80, 20, 6);
    g.fill();
    g.stroke();
    g.save();
    g.translate(arm.x, arm.y - 34);
    g.rotate(arm.sway * 0.8);
    const finger = (side) => {
      g.save();
      g.translate(side * 13 * s, 12);
      g.rotate(-side * (0.12 + arm.open * 0.55));
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(side * 36 * s, 34 * s);
      g.lineTo(side * 24 * s, 78 * s);
      g.lineTo(side * 8 * s, 86 * s);
      g.strokeStyle = '#12343B';
      g.lineWidth = 15;
      g.stroke();
      g.strokeStyle = '#DCE6E8';
      g.lineWidth = 7;
      g.stroke();
      g.restore();
    };
    finger(-1);
    if (held) {
      g.save();
      g.rotate(-arm.sway * 0.8);
      g.translate(-arm.x, -arm.y + 34);
      doll(g, held);
      g.restore();
    }
    finger(1);
    g.fillStyle = '#E8533F';
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(-26 * s, -14, 52 * s, 32, 10);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.5)';
    g.fillRect(-18 * s, -8, 28 * s, 6);
    g.restore();
  }
}
