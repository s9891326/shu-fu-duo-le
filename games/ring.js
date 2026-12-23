import { Scene } from '../js/core/scene.js';
import { Floats, plate, shadow, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, TAU, W, H } from '../js/core/util.js';

// rows：每排擺幾個；need：套中幾個；rings：幾個圈；sway：獎品台會左右移動
const LEVELS = [
  { rows: [4, 4], need: 4, rings: 9 }, { rows: [4, 4], need: 5, rings: 10 }, { rows: [4, 4, 3], need: 5, rings: 10 },
  { rows: [4, 4, 4], need: 6, rings: 11 }, { rows: [4, 4, 4], need: 6, rings: 11, sway: 50 }, { rows: [5, 4, 4], need: 7, rings: 12, sway: 65 },
  { rows: [5, 5, 4], need: 7, rings: 12, sway: 80 }, { rows: [5, 5, 4], need: 8, rings: 13, sway: 90 }, { rows: [5, 5, 5], need: 8, rings: 12, sway: 100 },
  { rows: [5, 5, 5], need: 9, rings: 13, sway: 110 },
];
const NEAR = 540;
const FAR = 270;
const HAND = { x: 480, y: 650 };
const PULL = 160; // 往下拉多遠是最遠
const SIDE = 2.2; // 往旁邊拉 1，落點往另一邊偏多少

export const needs = () => ({
  assets: ['ring/bg.svg', ...[1, 2, 3].map((i) => `ring/bottle-${i}.svg`), ...Array.from({ length: 10 }, (_, i) => `claw/doll-${i + 1}.svg`)],
});

export default function ring(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { rows, need, rings, sway = 0 } = LEVELS[lv];
  const guide = lv < 3; // 前幾關看得到落點
  const RING = ramp(lv, 46, 37);
  const near = ramp(lv, 1, 0.8); // 套中的寬容度
  const size = (y) => lerp(0.62, 1.08, (y - FAR) / (NEAR - FAR));
  const things = [];
  const dolls = r.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  rows.forEach((n, i) => {
    const y = lerp(NEAR - 26, FAR + 16, rows.length > 1 ? i / (rows.length - 1) : 0);
    const wide = lerp(640, 460, i / Math.max(1, rows.length - 1));
    for (let k = 0; k < n; k++) {
      const doll = r() < 0.5;
      things.push({ x: 480 + (k - (n - 1) / 2) * (wide / n), y, row: i, dir: i % 2 ? 1 : -1, img: doll ? `claw/doll-${dolls[(k + i * 4) % 10]}.svg` : `ring/bottle-${r.int(1, 3)}.svg`, doll, got: 0, wob: 0 });
    }
  });
  const loops = []; // 飛行中和掉在地上的圈
  const floats = new Floats();
  let left = rings;
  let got = 0;
  let streak = 0;
  let pull = null;
  let clock = 0;
  let over = false;
  let ghost = null;
  const scene = new Scene(ctx, (g) => g.drawImage(ctx.img('ring/bg.svg'), 0, 0, W, H));
  ctx.say(`像彈弓一樣往下拉再放開，把圈圈丟出去。${rings} 個圈套中 ${need} 個就贏。`);

  const place = (t) => t.x + Math.sin(clock * (0.8 + t.row * 0.18)) * sway * t.dir;
  // 拉的方向和距離換成落點，兩個方向都成正比，比較好抓
  function target({ x, y }) {
    const k = clamp((y - HAND.y + 60) / PULL);
    return { x: HAND.x + (HAND.x - x) * SIDE, y: lerp(NEAR + 40, FAR - 34, k) };
  }
  function toss(to) {
    left--;
    loops.push({ x: HAND.x, y: HAND.y - 20, fx: HAND.x, fy: HAND.y - 20, to, t: 0, a: 0, on: null, fade: 1 });
    ctx.audio.whoosh();
  }
  function land(q) {
    const s = size(q.to.y);
    const hit = things.filter((t) => !t.got).map((t) => ({ t, d: Math.hypot(place(t) - q.to.x, (t.y - q.to.y) * 1.8) })).sort((a, b) => a.d - b.d)[0];
    if (hit && hit.d < RING * s * near) {
      const { t } = hit;
      q.on = t;
      t.got = 0.001;
      got++;
      streak++;
      ctx.audio.coin(got + 2);
      ctx.fx.sparkle(place(t), t.y - 50 * s, 6, 40);
      floats.add(streak > 1 ? `連中 ${streak} 個！` : '套中了！', place(t), t.y - 110 * s, '#FFCF33', 32 + streak * 4);
      if (streak >= 4) ctx.event('ringer');
      ctx.setProgress(got / need);
      if (got >= need) { over = true; ctx.finish(`套中 ${got} 個，獎品全部打包。`); }
      return;
    }
    q.down = true;
    streak = 0;
    ctx.audio.hit({ f: 1200, q: 3, t: 0.07, gain: 0.35 });
    if (hit && hit.d < RING * s * 2) { hit.t.wob = 1; ctx.audio.chip(); floats.add('差一點', q.to.x, q.to.y - 60 * s, '#fff', 30); q.vx = Math.sign(q.to.x - place(hit.t) || 1) * 70; }
  }

  return {
    get state() {
      return { things, place, left, over, HAND, PULL, busy: loops.some((q) => !q.on && !q.down), clock, sway,
        // 自動測試用：要丟到 (x, y) 該拉到哪裡
        aim(x, y) {
          return [HAND.x - (x - HAND.x) / SIDE, HAND.y - 60 + ((NEAR + 40 - y) / (NEAR - FAR + 74)) * PULL];
        } };
    },
    timed: Boolean(sway),
    css: 'grab',
    down(p) { if (!over && left) pull = { x: p.x, y: p.y, x0: p.x, y0: p.y }; },
    move(p) {
      if (!pull) return;
      // 從哪裡開始拉都可以，只看拉了多遠
      pull.x = p.x;
      pull.y = p.y;
      ghost = target(hand());
    },
    up() {
      if (!pull) return;
      const h = hand();
      const far = Math.hypot(pull.x - pull.x0, pull.y - pull.y0);
      pull = null;
      ghost = null;
      if (far > 16 && !loops.some((q) => !q.on && !q.down)) toss(target(h));
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const t of things) { if (t.got) t.got = Math.min(1, t.got + dt * 3); t.wob = Math.max(0, t.wob - dt * 2); }
      for (const q of loops) {
        if (q.on) continue;
        if (q.down) { q.fade = Math.max(0, q.fade - dt * 0.9); q.to.x += (q.vx || 0) * dt * q.fade; continue; }
        q.t = Math.min(1, q.t + dt * 1.75);
        q.a += dt * 9;
        if (q.t >= 1) land(q);
      }
      if (!over && !left && !loops.some((q) => !q.on && !q.down)) { over = true; ctx.fail(`圈圈丟完了，套中 ${got} 個，還差 ${need - got} 個。`); }
    },
    draw(g) {
      scene.draw(g);
      const order = [...things].sort((a, b) => a.y - b.y);
      for (const t of order) {
        const s = size(t.y);
        const x = place(t);
        const h = (t.doll ? 92 : 116) * s;
        const img = ctx.img(t.img);
        const w = (h * img.w) / img.h;
        shadow(g, x, t.y + 2, w * 0.5, 9 * s);
        const loop = loops.find((q) => q.on === t);
        if (loop) hoop(g, x, t.y - 4 * s, RING * s, '#FFCF33', 'back');
        g.save();
        g.translate(x, t.y);
        g.rotate(Math.sin(clock * 30) * t.wob * 0.12);
        g.drawImage(img, -w / 2, -h + 5, w, h);
        g.restore();
        if (loop) hoop(g, x, t.y - 4 * s - (1 - t.got) * h * 0.8, RING * s, '#FFCF33', 'front');
      }
      if (ghost && guide) {
        g.save();
        g.globalAlpha = 0.8;
        g.setLineDash([10, 8]);
        g.strokeStyle = '#fff';
        g.lineWidth = 5;
        g.beginPath();
        g.ellipse(ghost.x, ghost.y, RING * size(ghost.y), RING * size(ghost.y) * 0.42, 0, 0, TAU);
        g.stroke();
        g.restore();
      }
      for (const q of loops) {
        if (q.on) continue;
        if (q.down) { g.globalAlpha = q.fade; hoop(g, q.to.x, q.to.y, RING * size(q.to.y), '#FFCF33'); g.globalAlpha = 1; continue; }
        const t = q.t;
        const x = lerp(q.fx, q.to.x, t);
        const y = lerp(q.fy, q.to.y, t) - Math.sin(t * Math.PI) * 190;
        shadow(g, x, lerp(q.fy, q.to.y, t), RING * 0.7 * lerp(1.2, size(q.to.y), t), 9);
        hoop(g, x, y, RING * lerp(1.25, size(q.to.y), t), '#FFCF33', 'all', 0.42 + Math.sin(q.a) * 0.16);
      }
      if (!over && left && !loops.some((q) => !q.on && !q.down)) {
        const h = pull ? hand() : { x: HAND.x, y: HAND.y - 60 };
        if (pull) {
          const to = target(h);
          g.strokeStyle = '#fff';
          g.lineWidth = 6;
          g.lineCap = 'round';
          g.setLineDash([2, 16]);
          g.beginPath();
          const reach = guide ? 1 : ramp(lv, 0.7, 0.34);
          for (let t = 0.05; t < reach; t += 0.04) g.lineTo(lerp(HAND.x, to.x, t), lerp(HAND.y - 20, to.y, t) - Math.sin(t * Math.PI) * 190);
          g.stroke();
          g.setLineDash([]);
        }
        hoop(g, clamp(h.x, 60, 900), clamp(h.y, 560, 700), RING * 1.25, '#FFCF33');
      }
      plate(g, 20, 14, 170, 48, `圈圈 ${left}`, { size: 27 });
      plate(g, 770, 14, 170, 48, `${got} / ${need} 個`, { size: 27, fill: '#FFF3D1' });
      if (!pull && left === rings && !over) text(g, '往下拉，放開就丟', 480, 700, { size: 24 });
      floats.draw(g);
    },
  };

  function hand() { return { x: HAND.x + (pull.x - pull.x0), y: HAND.y - 60 + Math.max(0, pull.y - pull.y0) }; }
  function hoop(g, x, y, s, color, part = 'all', flat = 0.42) {
    const [a, b] = part === 'back' ? [Math.PI, TAU] : part === 'front' ? [0, Math.PI] : [0, TAU];
    for (const [c, w] of [['#12343B', 0.32], [color, 0.18]]) {
      g.strokeStyle = c;
      g.lineWidth = s * w;
      g.lineCap = 'butt';
      g.beginPath();
      g.ellipse(x, y, s, s * Math.abs(flat), 0, a, b);
      g.stroke();
    }
    if (part === 'back') return;
    g.strokeStyle = 'rgba(255,255,255,.6)';
    g.lineWidth = s * 0.05;
    g.beginPath();
    g.ellipse(x, y - s * 0.03, s, s * Math.abs(flat), 0, 1.9, 2.7);
    g.stroke();
  }
}
