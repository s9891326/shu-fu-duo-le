import { Scene } from '../js/core/scene.js';
import { Wish } from '../js/core/wish.js';
import { clamp, ramp, TAU, W, H } from '../js/core/util.js';

// want：撈幾條；pick：指定花色；leaves：會擋住視線的荷葉
const LEVELS = [
  { fish: 9, want: 5, leaves: 0 }, { fish: 10, want: 6, leaves: 1 }, { fish: 10, want: 5, leaves: 1, pick: true }, { fish: 11, want: 6, leaves: 2, pick: true },
  { fish: 11, want: 6, leaves: 3, pick: true }, { fish: 12, want: 7, leaves: 2, pick: true }, { fish: 12, want: 7, leaves: 3, pick: true },
  { fish: 13, want: 7, leaves: 4, pick: true }, { fish: 13, want: 8, leaves: 4, pick: true }, { fish: 14, want: 8, leaves: 5, pick: true },
];
const BOX = [64, 58, 896, 566];

export const needs = () => ({ assets: ['goldfish/bg.svg', 'goldfish/leaf.svg', ...[1, 2, 3, 4, 5, 6].map((i) => `goldfish/fish-${i}.svg`)] });

export default function goldfish(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { fish: count, want, leaves: pads, pick } = LEVELS[lv];
  const size = ramp(lv, 124, 92);
  const NET = ramp(lv, 78, 58);
  const pace = ramp(lv, 46, 96);
  const shy = ramp(lv, 0.35, 1);
  const wear = ramp(lv, 0.1, 0.24);
  const kinds = Array.from({ length: count }, (_, i) => (i % 6) + 1);
  const fish = r.shuffle(kinds).map((kind) => ({
    kind, x: r.range(BOX[0], BOX[2]), y: r.range(BOX[1], BOX[3]), a: r() * TAU, turn: 0, v: pace, t: r() * 9, scare: 0, size: size * r.range(0.9, 1.1), out: 0,
  }));
  const wish = new Wish({ kinds: pick ? r.shuffle(fish.map((f) => f.kind)).slice(0, want) : null, count: want, image: (k) => ctx.img(`goldfish/fish-${k}.svg`), aspect: 2 });
  const leaves = Array.from({ length: pads }, (_, i) => ({ x: 180 + ((i * 230) % 700), y: i % 2 ? 420 : 190, a: r() * TAU, s: r.range(150, 180), p: r() * TAU }));
  const net = { x: 480, y: 330, deep: 0, torn: 0, wet: 0, fresh: 1 };
  const flying = [];
  let clock = 0;
  let hint = 0;
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('goldfish/bg.svg'), 0, 0, W, H));
  const tip = pick ? '下面是想要的魚。按住把網子放進水裡，等魚游進來再放開。' : '按住把網子放進水裡，等魚游進來，放開就撈起來。';
  ctx.say(tip);

  function tear() {
    net.torn = 1;
    net.deep = 0;
    ctx.event('torn');
    ctx.audio.whoosh();
    ctx.audio.hit({ f: 2600, q: 1, t: 0.12, gain: 0.4 });
    ctx.say('紙網破了，老闆再給你一支。動作慢一點，網子比較不會破。');
    ctx.fx.spray(net.x, net.y, 8, { color: ['#fff', '#DDF3FB'], speed: 150, g: 200, r: 5 });
  }

  function scoop() {
    ctx.audio.hit({ f: 900, q: 0.6, t: 0.16, gain: 0.35 });
    ctx.fx.add({ x: net.x, y: net.y, r: NET * 0.9, life: 0.5, kind: 'ring', color: '#fff' });
    const inside = fish.filter((f) => !f.out && Math.hypot(f.x - net.x, f.y - net.y) < NET * 0.86).sort((a, b) => wish.wants(b.kind) - wish.wants(a.kind));
    let wrong = false;
    for (const f of inside) {
      if (!wish.wants(f.kind)) { wrong = true; f.scare = 1; continue; }
      wish.take(f.kind);
      const i = wish.slots.findIndex((s) => s.pop === 1);
      wish.slots[i].pop = 0.99;
      f.out = 0.001;
      flying.push({ f, x: f.x, y: f.y, to: W / 2 + (i - (want - 1) / 2) * gap() });
      net.wet += 0.1;
      ctx.audio.pluck();
    }
    if (inside.length) ctx.fx.spray(net.x, net.y, 10, { color: ['#fff', '#BFE9F8'], speed: 240, g: 700, r: 6, up: 120 });
    if (flying.length) ctx.say(tip);
    else if (wrong) ctx.say('這條先放回去，找找下面那幾種。');
    ctx.setProgress(wish.done);
    if (!wish.left) setTimeout(() => ctx.finish(), 900);
  }
  const gap = () => Math.min(130, 900 / want);

  return {
    get state() { return { fish, wish, net, NET }; },
    css: 'none',
    hint() { hint = 1.8; },
    down(p) {
      net.x = p.x;
      net.y = p.y;
      if (net.torn > 0) return;
      ctx.audio.hit({ f: 600, q: 0.6, t: 0.14, gain: 0.3 });
      ctx.fx.add({ x: net.x, y: net.y, r: NET, life: 0.6, kind: 'ring', color: '#fff' });
    },
    up() { if (net.deep > 0.3 && !net.torn && wish.left) scoop(); },
    update(dt, p) {
      clock += dt;
      hint = Math.max(0, hint - dt);
      wish.update(dt);
      if (p.down || (p.inside && !p.touch)) {
        const k = Math.min(1, dt * (net.deep > 0.5 ? 9 : 20)); // 在水裡比較重
        net.x += (clamp(p.x, 40, 920) - net.x) * k;
        net.y += (clamp(p.y, 40, 640) - net.y) * k;
      }
      if (net.torn > 0) {
        net.torn = Math.max(0, net.torn - dt * 1.4);
        if (!net.torn) { net.wet = 0; net.fresh = 0; }
      }
      net.fresh = Math.min(1, net.fresh + dt * 4);
      const dip = p.down && !net.torn && wish.left > 0;
      net.deep = clamp(net.deep + (dip ? dt * 8 : -dt * 8));
      if (dip) {
        net.wet += dt * (wear * 0.5 + wear * clamp(p.speed / 500));
        if (net.wet >= 1) tear();
      } else {
        net.wet = Math.max(0, net.wet - dt * 0.02);
      }
      for (const f of fish) {
        if (f.out) continue;
        f.t += dt * (3 + f.v / 22);
        f.scare = Math.max(0, f.scare - dt * 0.9);
        const dx = f.x - net.x;
        const dy = f.y - net.y;
        const d = Math.hypot(dx, dy);
        // 網子在水裡動得快，魚就會躲；停著不動牠們就慢慢游回來
        if (dip && d < NET + 90 && p.speed > 260 - shy * 130) f.scare = Math.max(f.scare, shy);
        let want2 = f.a + Math.sin(f.t * 0.23 + f.size) * 0.9;
        if (f.scare > 0.2) want2 = Math.atan2(dy, dx);
        if (f.x < BOX[0] + 60 || f.x > BOX[2] - 60 || f.y < BOX[1] + 50 || f.y > BOX[3] - 50) want2 = Math.atan2(312 - f.y, 480 - f.x);
        f.a += clamp(Math.atan2(Math.sin(want2 - f.a), Math.cos(want2 - f.a)), -1, 1) * dt * (2 + f.scare * 6);
        f.v += (pace * (1 + f.scare * 3.2) - f.v) * Math.min(1, dt * 4);
        f.x = clamp(f.x + Math.cos(f.a) * f.v * dt, BOX[0], BOX[2]);
        f.y = clamp(f.y + Math.sin(f.a) * f.v * dt, BOX[1], BOX[3]);
      }
      for (let i = flying.length - 1; i >= 0; i--) {
        const q = flying[i];
        q.f.out = Math.min(1, q.f.out + dt * 1.8);
        if (q.f.out >= 1) { flying.splice(i, 1); ctx.audio.tone({ f: 660, to: 990, t: 0.12, gain: 0.2 }); }
      }
      for (const l of leaves) { l.a += dt * 0.05; }
    },
    draw(g) {
      scene.draw(g);
      const under = net.deep > 0.5;
      if (under) paper(g);
      for (const f of fish) if (!f.out) swim(g, f, f.x, f.y, f.a, f.size, true);
      for (const l of leaves) {
        const x = l.x + Math.sin(clock * 0.3 + l.p) * 26;
        const y = l.y + Math.cos(clock * 0.24 + l.p) * 18;
        g.save();
        g.translate(x, y);
        g.rotate(l.a);
        g.drawImage(ctx.img('goldfish/leaf.svg'), -l.s / 2, -l.s / 2, l.s, l.s);
        g.restore();
      }
      wish.draw(g, W / 2, 666, Math.min(46, gap() / 2.5), gap());
      if (hint > 0) {
        g.save();
        g.globalAlpha = Math.abs(Math.sin(hint * 5));
        g.strokeStyle = '#F2789F';
        g.lineWidth = 7;
        for (const f of fish) {
          if (f.out || !wish.wants(f.kind)) continue;
          g.beginPath();
          g.ellipse(f.x, f.y, f.size * 0.6, f.size * 0.36, f.a, 0, TAU);
          g.stroke();
        }
        g.restore();
      }
      if (!under) paper(g);
      ring(g);
      for (const q of flying) {
        const t = q.f.out;
        swim(g, q.f, q.x + (q.to - q.x) * t, q.y + (666 - q.y) * t - Math.sin(t * Math.PI) * 130, q.f.a * (1 - t), q.f.size * (1 - t * 0.3), false);
      }
    },
  };

  // 把魚切成幾條直的，愈靠尾巴擺得愈大
  function swim(g, f, x, y, a, s, shadow) {
    const img = ctx.img(`goldfish/fish-${f.kind}.svg`);
    const n = 10;
    if (shadow) {
      g.fillStyle = 'rgba(18,80,110,.16)';
      g.beginPath();
      g.ellipse(x + 10, y + 20, s * 0.38, s * 0.13, a, 0, TAU);
      g.fill();
    }
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const w = img.width / n;
    for (let i = 0; i < n; i++) {
      const back = 1 - (i + 0.5) / n;
      const off = Math.sin(f.t * 2.4 - back * 3) * s * 0.075 * back * back * 1.6;
      g.drawImage(img, i * w, 0, w, img.height, -s / 2 + (i * s) / n, -s / 4 + off, s / n + 0.6, s / 2);
    }
    g.restore();
  }

  function paper(g) {
    if (net.torn) return;
    g.save();
    g.globalAlpha = 0.72 * net.fresh;
    g.fillStyle = net.deep > 0.5 ? '#E3F6FC' : '#FFFFFF';
    g.beginPath();
    g.arc(net.x, net.y, NET - 4, 0, TAU);
    // 快破的時候邊緣開始出現小洞
    const holes = Math.floor(net.wet * 6);
    for (let i = 0; i < holes; i++) {
      const a = i * 2.4 + 0.7;
      const d = NET * (0.35 + 0.1 * (i % 4));
      const h = 4 + net.wet * 9;
      g.moveTo(net.x + Math.cos(a) * d + h, net.y + Math.sin(a) * d);
      g.arc(net.x + Math.cos(a) * d, net.y + Math.sin(a) * d, h, 0, TAU, true);
    }
    g.fill();
    g.restore();
  }

  function ring(g) {
    g.save();
    g.translate(net.x, net.y);
    if (net.torn) {
      g.fillStyle = 'rgba(255,255,255,.8)';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        g.beginPath();
        g.moveTo(Math.cos(a) * NET, Math.sin(a) * NET);
        g.lineTo(Math.cos(a + 0.7) * NET, Math.sin(a + 0.7) * NET);
        g.lineTo(Math.cos(a + 0.3) * NET * 0.5, Math.sin(a + 0.3) * NET * 0.5);
        g.fill();
      }
    }
    g.lineCap = 'round';
    for (const [color, w, h] of [['#12343B', 15, 34], ['#F2789F', 7, 25]]) {
      g.strokeStyle = color;
      g.lineWidth = h;
      g.beginPath();
      g.moveTo(NET * 0.74 + 12, NET * 0.74 + 12);
      g.lineTo(NET * 0.74 + 100, NET * 0.74 + 100);
      g.stroke();
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, NET, 0, TAU);
      g.stroke();
    }
    g.restore();
  }
}
