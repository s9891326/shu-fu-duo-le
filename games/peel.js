import { Layer } from '../js/core/layer.js';
import { patches } from '../js/core/textures.js';
import { clamp, makeCanvas, ramp, TAU, W, H } from '../js/core/util.js';

const BIG = 5000;

// 每個商品要貼膜的範圍（對應 assets/peel/item-N.svg）
const FACES = {
  1: { x: 330, y: 60, w: 300, h: 600, r: 36 },
  2: { x: 150, y: 120, w: 660, h: 400, r: 12 },
  3: { x: 300, y: 50, w: 360, h: 620, r: 24 },
  4: { x: 150, y: 100, w: 660, h: 440, r: 20 },
  5: { x: 280, y: 60, w: 400, h: 590, r: 20 },
  6: { x: 330, y: 210, w: 300, h: 300, r: 70 },
};
// strips：膜被裁成幾條；glue：撕完貼紙會留殘膠，要再擦掉
const LEVELS = [
  { art: 2, labels: 4, strips: 1 },
  { art: 1, labels: 5, strips: 2 },
  { art: 3, labels: 6, strips: 2 },
  { art: 4, labels: 6, strips: 2, glue: 0.28 },
  { art: 5, labels: 8, strips: 2, glue: 0.24 },
  { art: 6, labels: 6, strips: 3, glue: 0.2 },
  { art: 2, labels: 9, strips: 3, glue: 0.18 },
  { art: 1, labels: 9, strips: 4, glue: 0.16 },
  { art: 3, labels: 12, strips: 5, glue: 0.13 },
  { art: 5, labels: 14, strips: 6, glue: 0.11 },
];
const COLORS = ['#FFCF33', '#F2789F', '#5CC3E8', '#E8533F', '#B7D968'];

export const needs = (lv) => ({
  assets: [`peel/item-${LEVELS[lv].art}.svg`],
  tools: ['hand', ...(LEVELS[lv].glue ? ['towel'] : [])],
});

function build(level, r) {
  const { art, labels, strips } = LEVELS[level];
  const f = FACES[art];
  const out = [];
  // 膜沿長邊切成幾條，只有最外側的角是圓的
  const tall = f.h >= f.w;
  for (let i = 0; i < strips; i++) {
    const a = i === 0 ? f.r : 0;
    const b = i === strips - 1 ? f.r : 0;
    out.push(tall
      ? { x: f.x, y: f.y + (f.h / strips) * i, w: f.w, h: f.h / strips, r: [a, a, b, b], kind: 'film' }
      : { x: f.x + (f.w / strips) * i, y: f.y, w: f.w / strips, h: f.h, r: [a, b, b, a], kind: 'film' });
  }
  const pad = Math.max(16, f.r * 0.4);
  const placed = [];
  let size = Math.min(190, Math.sqrt((f.w * f.h * 0.3) / labels) * 1.15);
  for (let tries = 0; placed.length < labels && tries < 6000; tries++) {
    if (tries % 400 === 399) size *= 0.9;
    const round = r() < 0.35;
    const w = round ? size * 0.8 : size * r.range(0.85, 1.25);
    const h = round ? w : size * r.range(0.6, 0.95);
    if (w > f.w - pad * 2 || h > f.h - pad * 2) continue;
    const x = r.range(f.x + pad, f.x + f.w - pad - w);
    const y = r.range(f.y + pad, f.y + f.h - pad - h);
    if (placed.some((q) => x < q.x + q.w + 10 && q.x < x + w + 10 && y < q.y + q.h + 10 && q.y < y + h + 10)) continue;
    placed.push({ x, y, w, h, r: round ? w / 2 : 10, round, kind: 'label', color: COLORS[placed.length % COLORS.length] });
  }
  return [...out, ...placed];
}

export default function peel(ctx) {
  const { art, glue: glueForce } = LEVELS[ctx.level];
  // 進度用邊長算，不然小貼紙幾乎不會動到進度條
  const list = build(ctx.level, ctx.rand).map((f) => ({ ...f, area: Math.sqrt(f.w * f.h), depth: 0, corner: null, gone: 0 }));
  const area = list.reduce((s, f) => s + f.area, 0);
  const marks = list.filter((f) => f.kind === 'label');
  const glue = glueForce ? new Layer({
    cell: 8,
    paint(g) {
      for (const f of marks) {
        g.save();
        g.beginPath();
        g.roundRect(f.x, f.y, f.w, f.h, f.r);
        g.clip();
        g.fillStyle = 'rgba(226,214,178,.62)';
        g.fillRect(f.x, f.y, f.w, f.h);
        patches(g, ctx.rand, { n: 14, lo: 6, hi: 15, colors: ['#B8A878', '#D8CCA0', '#9A8C62'], alpha: 0.75, edge: null, box: [f.x, f.y, f.x + f.w, f.y + f.h] });
        g.restore();
      }
    },
  }) : null;
  let wiping = false;
  let settle = 0;
  if (glue) {
    ctx.setSteps([{ label: '撕乾淨', icon: 'hand' }, { label: '擦殘膠', icon: 'towel' }]);
    ctx.setStep(0);
  }
  let held = null;
  let hint = 0;
  let clock = 0;
  ctx.say('從角落按住，往對面慢慢撕。先撕貼紙，再撕大張的膜。');

  const inside = (f, x, y) => x > f.x - 10 && x < f.x + f.w + 10 && y > f.y - 10 && y < f.y + f.h + 10;
  function setCorner(f, x, y) {
    const left = x < f.x + f.w / 2;
    const top = y < f.y + f.h / 2;
    const ax = left ? f.x : f.x + f.w;
    const ay = top ? f.y : f.y + f.h;
    f.len = Math.hypot(f.w, f.h);
    f.corner = [ax, ay];
    f.dir = [(left ? f.w : -f.w) / f.len, (top ? f.h : -f.h) / f.len];
  }
  const depthAt = (f, x, y) => (x - f.corner[0]) * f.dir[0] + (y - f.corner[1]) * f.dir[1];
  function refresh() {
    ctx.setProgress(list.reduce((s, f) => s + f.area * (f.gone ? 1 : clamp(f.depth / (f.len || 1)) * 0.95), 0) / area);
  }

  function peeled() {
    if (!glue) { setTimeout(() => ctx.finish(), 450); return; }
    wiping = true;
    ctx.audio.step();
    ctx.setStep(1);
    ctx.setProgress(0);
    ctx.say('貼紙留下黏黏的殘膠，用布來回擦掉。');
  }
  function wipe(dt, p) {
    if (settle > 0) {
      settle -= dt;
      glue.settle(clamp(dt * 9), 'erase');
      if (settle <= 0) { glue.set(false); ctx.finish(); }
      return;
    }
    if (!p.down) return;
    let n = 0;
    for (const s of p.segs) n += glue.stroke(...s, ctx.brush(ramp(ctx.level, 44, 28)), 1 - (1 - glueForce) ** (dt * 60));
    ctx.audio.loop('wipe', clamp(p.speed / 900) * (n > 0.05 ? 1 : 0.35));
    if (n > 1 && Math.random() < 0.3) ctx.fx.sparkle(p.x, p.y, 1, 24);
    const done = glue.progress() / 0.95;
    ctx.setProgress(done);
    if (done >= 1) settle = 0.5;
  }

  return {
    get state() { return { list, wiping }; },
    get cursor() { return wiping ? 'towel' : 'hand'; },
    hint() { hint = 1.8; },
    down(p) {
      if (wiping) return;
      const f = [...list].reverse().find((q) => !q.gone && inside(q, p.x, p.y));
      if (!f) return;
      if (!f.corner) {
        setCorner(f, p.x, p.y);
        f.depth = 12;
      }
      held = { f, off: f.depth - depthAt(f, p.x, p.y) };
      ctx.audio.hit({ f: 2600, q: 3, t: 0.05, gain: 0.35 });
    },
    move(p) {
      if (!held) return;
      const { f } = held;
      // 游標會慢慢追上摺線，之後摺線就跟著手走
      held.off *= 0.94;
      const next = Math.max(f.depth, Math.min(f.len, depthAt(f, p.x, p.y) + held.off));
      const moved = next - f.depth;
      f.depth = next;
      if (moved > 0.5) ctx.audio.loop('peel', 0.35 + moved / 26);
      refresh();
      if (f.depth > f.len * 0.88) {
        held = null;
        f.gone = 0.001;
        ctx.audio.whoosh();
        ctx.audio.pluck();
        ctx.fx.sparkle(f.x + f.w / 2, f.y + f.h / 2, 10, Math.min(f.w, f.h) / 2);
        refresh();
        if (list.every((q) => q.gone)) peeled();
      }
    },
    up() { held = null; },
    update(dt, p) {
      clock += dt;
      if (wiping) wipe(dt, p);
      hint = Math.max(0, hint - dt);
      for (const f of list) if (f.gone) f.gone = Math.min(1, f.gone + dt * 1.7);
    },
    draw(g) {
      g.drawImage(ctx.img(`peel/item-${art}.svg`), 0, 0, W, H);
      if (glue) glue.draw(g);
      for (const f of list) if (f.gone < 1) sheet(g, f);
      if (hint > 0 && wiping) glue.drawHint(g, 'erase', Math.abs(Math.sin(hint * 5)));
      if (hint > 0) {
        g.save();
        g.globalAlpha = Math.abs(Math.sin(hint * 5));
        g.strokeStyle = '#F2789F';
        g.lineWidth = 9;
        for (const f of list) {
          if (f.gone) continue;
          g.beginPath();
          g.roundRect(f.x, f.y, f.w, f.h, f.r);
          g.stroke();
        }
        g.restore();
      }
    },
  };

  // 以摺線為 x=0 的半平面；side=1 是還黏著的那邊
  function half(g, side) {
    g.beginPath();
    if (side > 0) g.rect(0, -BIG, BIG, BIG * 2);
    else g.rect(-BIG, -BIG, BIG, BIG * 2);
    g.clip();
  }

  function sheet(g, f) {
    if (!f.corner) {
      face(g, f);
      // 翹起來的一角，提示可以從這裡撕
      const s = (f.round ? -99 : Math.min(34, f.w * 0.3, f.h * 0.3)) + Math.sin(clock * 3) * 3;
      if (s > 10) {
        const x = f.x + f.w;
        const y = f.y;
        g.fillStyle = f.kind === 'film' ? '#F4FAFA' : '#fff';
        g.strokeStyle = '#12343B';
        g.lineWidth = 3;
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(x - s, y);
        g.lineTo(x - s, y + s);
        g.lineTo(x, y + s);
        g.closePath();
        g.fill();
        g.stroke();
      }
      return;
    }
    const th = Math.atan2(f.dir[1], f.dir[0]);
    const cx = f.corner[0] + f.dir[0] * f.depth;
    const cy = f.corner[1] + f.dir[1] * f.depth;
    const fly = f.gone * f.gone;
    g.save();
    if (f.gone) {
      g.globalAlpha = 1 - f.gone;
      g.translate(f.dir[0] * 520 * fly, f.dir[1] * 520 * fly - 160 * f.gone);
    }
    // 還黏著的部分
    g.save();
    g.translate(cx, cy);
    g.rotate(th);
    half(g, 1);
    g.rotate(-th);
    g.translate(-cx, -cy);
    face(g, f);
    g.restore();
    // 翻過來的部分：對摺線鏡射並壓縮，看起來像捲起來
    const curl = 0.55 - 0.25 * (f.depth / f.len);
    g.save();
    g.translate(cx, cy);
    g.rotate(th);
    half(g, 1);
    g.scale(-curl, 1);
    g.rotate(-th);
    g.translate(-cx, -cy);
    g.beginPath();
    g.roundRect(f.x, f.y, f.w, f.h, f.r);
    g.fillStyle = f.kind === 'film' ? 'rgba(232,245,250,.93)' : '#F7F4EC';
    g.fill();
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.stroke();
    g.restore();
    // 摺線旁的陰影與亮邊
    g.save();
    g.beginPath();
    g.roundRect(f.x, f.y, f.w, f.h, f.r);
    g.clip();
    g.translate(cx, cy);
    g.rotate(th);
    const sh = g.createLinearGradient(0, 0, 46, 0);
    sh.addColorStop(0, 'rgba(255,255,255,.9)');
    sh.addColorStop(0.25, 'rgba(255,255,255,.1)');
    sh.addColorStop(0.5, 'rgba(18,52,59,.16)');
    sh.addColorStop(1, 'rgba(18,52,59,0)');
    g.fillStyle = sh;
    g.fillRect(0, -BIG, 46, BIG * 2);
    g.restore();
    g.restore();
  }

  // 貼紙和膜的花紋不會變，先畫成一張圖，每一格直接貼（對齊實際像素，不會糊）
  function face(g, f) {
    const s = ctx.scale;
    if (f.sprite?.s !== s) {
      const x = Math.floor((f.x - 4) * s);
      const y = Math.floor((f.y - 4) * s);
      const c = makeCanvas((f.w + 8) * s + 1, (f.h + 8) * s + 1);
      const sg = c.getContext('2d');
      sg.setTransform(s, 0, 0, s, -x, -y);
      paintFace(sg, f);
      f.sprite = { c, s, x: x / s, y: y / s };
    }
    const { c, x, y } = f.sprite;
    g.drawImage(c, x, y, c.width / s, c.height / s);
  }

  function paintFace(g, f) {
    g.save();
    g.beginPath();
    g.roundRect(f.x, f.y, f.w, f.h, f.r);
    if (f.kind === 'film') {
      g.fillStyle = 'rgba(158,205,226,.62)';
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = 'rgba(255,255,255,.3)';
      for (let i = -H; i < W; i += 130) {
        g.beginPath();
        g.moveTo(f.x + i, f.y + f.h);
        g.lineTo(f.x + i + f.h * 0.7, f.y);
        g.lineTo(f.x + i + f.h * 0.7 + 44, f.y);
        g.lineTo(f.x + i + 44, f.y + f.h);
        g.fill();
      }
      g.strokeStyle = 'rgba(255,255,255,.75)';
      g.lineWidth = 2.5;
      for (let i = 0; i < 16; i++) {
        g.beginPath();
        g.arc(f.x + ((i * 97) % f.w), f.y + ((i * 173) % f.h), 5 + (i % 4) * 4, 0, TAU);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = 'rgba(18,52,59,.75)';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(f.x, f.y, f.w, f.h, f.r);
      g.stroke();
    } else {
      g.fillStyle = f.color;
      g.fill();
      g.strokeStyle = '#12343B';
      g.lineWidth = 4;
      g.stroke();
      g.clip();
      g.fillStyle = 'rgba(255,255,255,.95)';
      const cx = f.x + f.w / 2;
      const cy = f.y + f.h / 2;
      if (f.round) {
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU - Math.PI / 2;
          const q = f.w * (i % 2 ? 0.15 : 0.33);
          g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
        }
        g.fill();
      } else {
        const n = Math.floor((f.h - 40) / 24);
        g.fillRect(f.x + 18, f.y + 18, f.w * 0.5, 18);
        g.fillStyle = 'rgba(18,52,59,.55)';
        for (let i = 1; i < n; i++) g.fillRect(f.x + 18, f.y + 24 + i * 24, (f.w - 36) * (i % 3 ? 1 : 0.7), 8);
      }
    }
    g.restore();
  }
}
