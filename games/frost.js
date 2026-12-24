import { INK, pic } from '../js/core/kit.js';
import { bar, Floats, plate, shadow, text } from '../js/core/hud.js';
import { clamp, makeCanvas, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

// 奶油是一張高度圖：抹刀把高的刮走、推到低的地方。
const N = 128;
const C = 5; // 一格幾像素
const [CX, CY, R] = [480, 362, 300];
const X0 = CX - (N * C) / 2;
const Y0 = CY - (N * C) / 2;
const CREAM = [[255, 246, 226], [255, 205, 218], [206, 235, 205], [214, 196, 240], [150, 98, 66], [190, 226, 244]];
const FROM_PIPE = 2; // 第 3 關起要擠一圈花邊
export const needs = () => ({ assets: ['bg', 'stand', 'spatula', 'cherry'].map((q) => `frost/${q}.svg`) });

export default function frost(ctx) {
  const lv = ctx.level;
  const r = ctx.rand;
  const cakes = lv < 3 ? 1 : lv < 7 ? 2 : 3;
  const marksN = rampInt(lv, 3, 8);
  const floats = new Floats();
  const flavors = r.shuffle([...CREAM.keys()]);
  const inside = [];
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (Math.hypot((x + 0.5) * C - (N * C) / 2, (y + 0.5) * C - (N * C) / 2) < R - 3) inside.push(y * N + x);
  const on = new Uint8Array(N * N);
  for (const k of inside) on[k] = 1;
  const small = makeCanvas(N, N);
  const sg = small.getContext('2d');
  const image = sg.createImageData(N, N);
  let h = new Float32Array(N * N);
  let cake = 0;
  let phase = 0;
  let first = 1; // 一開始有多不平
  let rough = 1;
  let need = 1;
  let pits = 0; // 還有多少明顯的坑和包
  let level = 1;
  let carry = [];
  let hand = null; // { x, y, a }
  let marks = [];
  let blooms = [];
  let pipeFrom = 0;
  let rolled = 0;
  let clock = 0;
  let turn = 0;
  let over = false;
  let dirty = true;
  const parts = lv >= FROM_PIPE ? 3 : 2;
  ctx.setSteps([{ icon: 'frost/spatula', label: '抹平' }, { icon: 'frost/cherry', label: '放櫻桃' }, ...(parts > 2 ? [{ icon: 'tools/syrup', label: '擠花邊' }] : [])]);

  const cell = (x, y) => { const [a, b] = [Math.floor((x - X0) / C), Math.floor((y - Y0) / C)]; return a > 0 && b > 0 && a < N - 1 && b < N - 1 ? b * N + a : -1; };
  function measure() {
    let sum = 0;
    for (const k of inside) sum += h[k];
    level = sum / inside.length;
    let dev = 0;
    pits = 0;
    for (const k of inside) { const e = h[k] - level; dev += e * e; if (Math.abs(e) > 0.2) pits++; }
    rough = Math.sqrt(dev / inside.length);
  }
  function fresh() {
    h = new Float32Array(N * N);
    const n = rampInt(lv, 16, 46);
    const bumps = Array.from({ length: n }, () => ({ x: r.range(0, N), y: r.range(0, N), s: r.range(5, ramp(lv, 17, 11)), v: r.range(0.35, 1) * (r() < 0.55 ? 1 : -0.85) }));
    for (const k of inside) {
      const [x, y] = [k % N, Math.floor(k / N)];
      let v = 1;
      for (const b of bumps) { const d = ((x - b.x) ** 2 + (y - b.y) ** 2) / (b.s * b.s); if (d < 6) v += b.v * Math.exp(-d); }
      h[k] = v;
    }
    measure();
    first = rough;
    need = ramp(lv, 0.08, 0.06);
    phase = 0;
    dirty = true;
    blooms = [];
    const a0 = r() * TAU;
    marks = Array.from({ length: marksN }, (_, i) => ({ x: CX + Math.cos(a0 + (i / marksN) * TAU) * 165, y: CY + Math.sin(a0 + (i / marksN) * TAU) * 165, on: false }));
    ctx.setStep(0);
    ctx.say(cake ? `第 ${cake + 1} 顆。順著同一個方向慢慢推，最後往蛋糕外面收刀。` : '用抹刀把奶油抹平。高的會被推到低的地方；收刀往蛋糕外面滑，才不會留一條。');
  }
  fresh();
  const report = (k) => ctx.setProgress((cake + (phase + clamp(k)) / parts) / cakes);

  // 刀子和移動方向垂直，每個位置各自帶著一點奶油
  function spread(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 0.5) return 0;
    const a = Math.atan2(y1 - y0, x1 - x0);
    hand.a += Math.atan2(Math.sin(a - hand.a), Math.cos(a - hand.a)) * Math.min(1, d / 26);
    const [nx, ny] = [-Math.sin(hand.a), Math.cos(hand.a)];
    const half = ctx.brush(ramp(lv, 84, 58));
    const m = Math.ceil((half * 2) / 4);
    if (carry.length !== m) carry = Array(m).fill(0);
    const bite = ramp(lv, 0.62, 0.42);
    let moved = 0;
    const steps = Math.ceil(d / 3);
    for (let i = 1; i <= steps; i++) {
      const [x, y] = [x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps];
      for (let t = 0; t < m; t++) {
        const o = (t / (m - 1) - 0.5) * 2 * half;
        const k = cell(x + nx * o, y + ny * o);
        if (k < 0 || !on[k]) { carry[t] *= 0.7; continue; }
        h[k] += (level - h[k]) * 0.045; // 抹過就會順一點，不必追最後一個小坑
        const ex = h[k] - level;
        if (ex > 0) { const take = ex * bite; h[k] -= take; carry[t] += take; moved += take; } else if (carry[t] > 0) { const give = Math.min(carry[t], -ex * 0.7); h[k] += give; carry[t] -= give; moved += give; }
      }
      for (let t = 1; t < m; t++) { const e = (carry[t] - carry[t - 1]) * 0.12; carry[t] -= e; carry[t - 1] += e; }
    }
    // 刀子經過的地方順一順，才不會留下一格一格的紋路
    const [ax, bx] = [Math.min(x0, x1) - half, Math.max(x0, x1) + half].map((v) => clamp(Math.floor((v - X0) / C), 1, N - 2));
    const [ay, by] = [Math.min(y0, y1) - half, Math.max(y0, y1) + half].map((v) => clamp(Math.floor((v - Y0) / C), 1, N - 2));
    const old = h.slice();
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const k = y * N + x;
      if (!on[k]) continue;
      const [px, py] = [X0 + (x + 0.5) * C - x1, Y0 + (y + 0.5) * C - y1];
      const along = px * Math.cos(hand.a) + py * Math.sin(hand.a);
      if (Math.abs(px * nx + py * ny) > half || along > 6 || along < -d - 14) continue;
      let [sum, n] = [0, 0];
      for (const q of [k - 1, k + 1, k - N, k + N, k - N - 1, k - N + 1, k + N - 1, k + N + 1]) if (on[q]) { sum += old[q]; n++; }
      if (n) h[k] = old[k] * 0.3 + (sum / n) * 0.7;
    }
    dirty = true;
    return moved;
  }
  function lift() {
    if (!hand) return;
    // 在蛋糕上停刀，會留下一條
    if (carry.length) {
      const [nx, ny] = [-Math.sin(hand.a), Math.cos(hand.a)];
      const half = ctx.brush(ramp(lv, 84, 58));
      carry.forEach((v, t) => { const o = (t / (carry.length - 1) - 0.5) * 2 * half; for (let q = 0; q < 4; q++) { const k = cell(hand.x + nx * o + Math.cos(hand.a) * q * C, hand.y + ny * o + Math.sin(hand.a) * q * C); if (k >= 0 && on[k]) h[k] += Math.min(0.3, v * 0.1); } });
    }
    carry = [];
    hand = null;
    dirty = true;
    measure();
  }
  function smoothOut() {
    ctx.audio.step();
    ctx.fx.sparkle(CX, CY, 10, 220);
    phase = 1;
    ctx.setStep(1);
    ctx.say('平不平，放櫻桃就知道。點虛線圈放上去，太斜會滾走。');
    carry = []; hand = null;
  }
  const slope = (x, y) => {
    const avg = (px, py) => { let [s, n] = [0, 0]; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const k = cell(px + a * C, py + b * C); if (k >= 0 && on[k]) { s += h[k]; n++; } } return n ? s / n : 0; };
    return [avg(x - 16, y) - avg(x + 16, y), avg(x, y - 16) - avg(x, y + 16)];
  };
  function drop(p) {
    const q = marks.filter((m) => !m.on).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (!q || Math.hypot(q.x - p.x, q.y - p.y) > 90) return;
    Object.assign(q, { on: true, bx: q.x, by: q.y, vx: 0, vy: 0, z: 1, t: 0 });
    ctx.audio.pluck();
  }
  function done() {
    cake++;
    if (cake >= cakes) { over = true; if (!rolled) ctx.event('level'); ctx.finish(rolled ? '平得像鏡子，櫻桃也乖乖站好。' : '一顆櫻桃都沒滾走，平得可以打撞球。'); return; }
    turn = 1;
    ctx.audio.whoosh();
    phase = 0;
    fresh();
  }
  const bloomN = 28;
  const ring = (i) => [CX + Math.cos((i / bloomN) * TAU) * 262, CY + Math.sin((i / bloomN) * TAU) * 262];
  let row = 0;
  return {
    hint() {
      if (phase === 1) { const q = marks.find((m) => !m.on); if (q) ctx.fx.sparkle(q.x, q.y, 5, 20); return; }
      if (phase === 2) { const i = Array.from({ length: bloomN }, (_, k) => k).find((k) => !blooms.includes(k)); if (i !== undefined) ctx.fx.sparkle(...ring(i), 5, 20); return; }
      const worst = [...inside].sort((a, b) => Math.abs(h[b] - level) - Math.abs(h[a] - level));
      for (let i = 0; i < 5; i++) { const k = worst[i * 60]; ctx.fx.sparkle(X0 + (k % N) * C, Y0 + Math.floor(k / N) * C, 2, 10); }
      ctx.say('亮亮的地方最不平。');
    },
    down(p) {
      if (over) return;
      if (phase === 0) { hand = { x: p.x, y: p.y, a: hand?.a ?? 0 }; carry = []; } else if (phase === 1) drop(p);
    },
    up() { if (phase === 0) lift(); },
    bot() {
      if (over) return null;
      if (phase === 0) {
        row = (row + 1) % 22;
        const o = ((row % 11) - 5) * 54;
        const flip = row % 2 ? 1 : -1;
        const pts = [[-340 * flip, o], [340 * flip, o]];
        return { drag: pts.map(([a, b]) => (row < 11 ? [CX + a, CY + b] : [CX + b, CY + a])).map(([x, y]) => [x, clamp(y, 4, 716)]), n: 22 };
      }
      if (phase === 1) { const q = marks.find((m) => !m.on); return q ? { tap: [q.x, q.y] } : null; }
      return { drag: Array.from({ length: bloomN + 2 }, (_, i) => ring(i)), n: 4 };
    },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      turn = Math.max(0, turn - dt * 1.4);
      if (over) return;
      if (phase === 0) {
        if (p.down && hand) {
          let moved = 0;
          for (const s of p.segs) moved += spread(...s);
          hand.x = p.x; hand.y = p.y;
          if (moved > 0.4) ctx.audio.loop('wipe', clamp(0.25 + moved / 40));
          measure();
          report(0.98 * (1 - (rough - need) / Math.max(0.01, first - need)));
          if (rough < need && pits < 40) smoothOut();
        }
      } else if (phase === 1) {
        for (const q of marks) {
          if (!q.on || q.set) continue;
          if (q.z > 0) { q.z = Math.max(0, q.z - dt * 3.4); if (!q.z) { ctx.audio.thud(); ctx.fx.spray(q.bx, q.by, 5, { color: '#fff', speed: 90, r: 4 }); } continue; }
          q.t += dt;
          const [sx, sy] = slope(q.bx, q.by);
          const s = Math.hypot(sx, sy);
          if (s > ramp(lv, 0.17, 0.125) || Math.hypot(q.vx, q.vy) > 12) { q.vx += sx * 2600 * dt; q.vy += sy * 2600 * dt; }
          q.vx *= 1 - 1.6 * dt; q.vy *= 1 - 1.6 * dt;
          q.bx += q.vx * dt; q.by += q.vy * dt;
          if (Math.hypot(q.bx - CX, q.by - CY) > R || Math.hypot(q.bx - q.x, q.by - q.y) > 46) {
            rolled++;
            Object.assign(q, { on: false });
            ctx.audio.hurt();
            floats.add('滾走了！', q.x, q.y - 50, '#FF9A8A', 40);
            ctx.fx.spray(q.bx, q.by, 10, { color: ['#E8533F', '#fff'], speed: 220 });
            // 這附近還有點斜，抹一下再放
            for (const o of marks) if (!o.set) o.on = false;
            need = Math.max(0.03, need * 0.86);
            measure();
            if (rough < need) need = rough * 0.92;
            first = Math.max(first * 0.3, rough * 1.6);
            phase = 0;
            ctx.setStep(0);
            ctx.say('櫻桃滾走了，表示這裡還有點斜。再抹幾下。');
            return;
          }
          if (q.t > 0.7 && Math.hypot(q.vx, q.vy) < 14) { q.set = true; ctx.audio.coin(marks.filter((m) => m.set).length); }
        }
        const n = marks.filter((m) => m.set).length;
        report(n / marks.length);
        if (n === marks.length) {
          if (parts > 2) { phase = 2; ctx.setStep(2); ctx.audio.step(); ctx.say('沿著邊邊按住繞一圈，擠一朵一朵的小花。'); } else done();
        }
      } else if (p.down) {
        for (const [x0, y0, x1, y1] of p.segs) for (let t = 0; t <= 1; t += 0.25) {
          const [x, y] = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
          if (Math.abs(Math.hypot(x - CX, y - CY) - 262) > 62) continue;
          const i = Math.round(((Math.atan2(y - CY, x - CX) / TAU) * bloomN + bloomN) % bloomN) % bloomN;
          if (!blooms.includes(i)) { blooms.push(i); ctx.audio.pop(); }
        }
        ctx.audio.loop('foam', 0.3);
        report(blooms.length / bloomN);
        if (blooms.length === bloomN) done();
      }
    },
    draw(g) {
      g.drawImage(ctx.img('frost/bg.svg'), 0, 0, W, H);
      const slide = turn * turn * 900;
      g.save();
      g.translate(slide, 0);
      shadow(g, CX + 6, CY + 16, 338, 334);
      pic(g, ctx.img('frost/stand.svg'), CX, CY, 680);
      const color = CREAM[flavors[cake % flavors.length] ?? 0];
      if (dirty) {
        dirty = false;
        const px = image.data;
        for (let k = N; k < N * N - N; k++) {
          const i = k * 4;
          if (!on[k]) { px[i + 3] = 0; continue; }
          const at = (q) => (on[q] ? h[q] : h[k]);
          const light = clamp(0.97 + (at(k + 1) - at(k - 1) + at(k + N) - at(k - N)) * 1.9 + (h[k] - level) * 0.12, 0.5, 1.14);
          px[i] = color[0] * light; px[i + 1] = color[1] * light; px[i + 2] = color[2] * light * 0.99; px[i + 3] = 255;
        }
        sg.putImageData(image, 0, 0);
      }
      g.save();
      g.beginPath(); g.arc(CX, CY, R, 0, TAU); g.closePath();
      g.fillStyle = `rgb(${color.map((v) => v * 0.8)})`; g.fill();
      g.clip();
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(small, X0, Y0, N * C, N * C);
      g.restore();
      g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.arc(CX, CY, R, 0, TAU); g.stroke();
      const tint = `rgb(${color.map((v) => Math.min(255, v * 1.04) | 0)})`;
      for (const i of blooms) {
        const [x, y] = ring(i);
        g.fillStyle = tint; g.strokeStyle = 'rgba(18,52,59,.55)'; g.lineWidth = 3;
        for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x + Math.cos((k / 6) * TAU + i) * 14, y + Math.sin((k / 6) * TAU + i) * 14, 11, 0, TAU); g.stroke(); g.fill(); }
        g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill(); g.stroke();
      }
      if (phase === 1) for (const q of marks) if (!q.on) { g.setLineDash([10, 9]); g.strokeStyle = '#E8533F'; g.lineWidth = 5; g.beginPath(); g.arc(q.x, q.y, 30 + Math.sin(clock * 5) * 3, 0, TAU); g.stroke(); g.setLineDash([]); }
      if (phase === 2) { g.setLineDash([14, 12]); g.strokeStyle = 'rgba(232,83,63,.8)'; g.lineWidth = 5; g.beginPath(); g.arc(CX, CY, 262, 0, TAU); g.stroke(); g.setLineDash([]); }
      if (phase > 0 || over) for (const q of marks) if (q.on) { const z = q.z * 120; shadow(g, q.bx + 4, q.by + 14, 24 - q.z * 8, 10); pic(g, ctx.img('frost/cherry.svg'), q.bx, q.by - 12 - z, 74, { a: (q.bx - q.x) / 28 }); }
      g.restore();
      if (phase === 0 && hand) pic(g, ctx.img('frost/spatula.svg'), hand.x + 53 * Math.cos(hand.a + Math.PI / 2), hand.y + 53 * Math.sin(hand.a + Math.PI / 2), 300, { a: hand.a + Math.PI / 2 });
      if (phase === 0) { bar(g, 24, 80, 180, 24, 1 - clamp((rough - need) / Math.max(0.01, first - need)), '#FFCF33'); text(g, '平整度', 114, 124, { size: 24 }); }
      plate(g, 24, 20, 180, 48, `第 ${Math.min(cakes, cake + 1)} / ${cakes} 顆`, { size: 26, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
