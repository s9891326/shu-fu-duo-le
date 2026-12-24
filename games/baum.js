import { INK, pic } from '../js/core/kit.js';
import { bar, Floats, plate, shadow, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const N = 144;
const [CX, CY, CORE] = [480, 350, 46];
const OUT = 262;
const STEPS = [{ icon: 'baum/bowl', label: '淋麵糊' }, { icon: 'tools/knife', label: '修圓' }, { icon: 'pottery/i-fire', label: '烤上色' }];
export const needs = () => ({ assets: ['baum/bg.svg', 'baum/bowl.svg', 'baum/plate.svg'], tools: ['knife'] });
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], clamp(t))))})`;
const crust = (d) => (d < 1 ? mix([250, 226, 160], [206, 128, 52], d) : mix([206, 128, 52], [78, 46, 34], (d - 1) * 1.6));

export default function baum(ctx) {
  const lv = ctx.level;
  const layers = rampInt(lv, 4, 9);
  const step = (OUT - CORE) / layers;
  const slack = ramp(lv, 0.62, 0.34) * step; // 多出多少以內不用修
  const sag = ramp(lv, 0.05, 0.42); // 麵糊往下流的速度
  const quick = ramp(lv, 0.5, 0.95); // 上色的速度
  const floats = new Floats();
  let now = Array(N).fill(CORE);
  let base = [...now];
  const rings = [];
  let phase = 0;
  let hand = null;
  let heat = 0;
  let clock = 0;
  let neat = 0;
  let golden = 0;
  let show = 0;
  let over = false;
  ctx.setSteps(STEPS);
  ctx.setStep(0);
  ctx.say('按住，繞著蛋糕一圈一圈淋麵糊，要淋到虛線。停在同一個地方會鼓一包。');
  const goal = () => CORE + (rings.length + 1) * step;
  const at = (p) => ((Math.atan2(p.y - CY, p.x - CX) / TAU) * N + N) % N;
  const gapOf = (i, k) => { const d = Math.abs(i - k); return Math.min(d, N - d); };
  const spot = (i, d = now[i]) => [CX + Math.cos((i / N) * TAU) * d, CY + Math.sin((i / N) * TAU) * d];

  function poured() {
    const over_ = Math.max(...now) - goal();
    if (over_ > slack) { phase = 1; ctx.setStep(1); ctx.audio.click(); ctx.say('有地方鼓出來了。按住凸起來的地方，把它削回虛線。'); } else { neat++; floats.add('好圓！', CX, 150, '#FFCF33', 44); ctx.audio.coin(neat); bake(); }
    hand = null;
  }
  function bake() {
    phase = 2;
    heat = 0;
    ctx.setStep(2);
    ctx.say('轉到爐火前面了。烤到金黃色就點一下拿出來。');
  }
  function baked() {
    if (heat < 0.78) { floats.add('還沒上色', CX, 150, '#fff', 36); ctx.audio.thud(); return; }
    const good = heat < 1.22;
    if (good) golden++;
    floats.add(good ? '金黃剛好！' : '有點焦，也很香', CX, 150, good ? '#FFCF33' : '#fff', 42);
    ctx.audio.step();
    ctx.fx.sparkle(CX, CY, 8, 200);
    rings.push({ line: [...now], heat });
    base = [...now];
    ctx.setProgress(rings.length / layers);
    if (rings.length < layers) { phase = 0; ctx.setStep(0); ctx.say(`第 ${rings.length + 1} 層。手轉快一點，會比較均勻。`); return; }
    phase = 3;
    over = true;
    if (neat === layers) ctx.event('compass');
    ctx.finish(neat === layers ? '每一層都不用修，根本是圓規。' : golden === layers ? '每一圈都烤得金黃，切開來像年輪。' : '切開來一圈一圈的，好漂亮。');
  }
  return {
    hint() {
      if (phase === 0) { let k = 0; now.forEach((v, i) => { if (v < now[k]) k = i; }); ctx.fx.sparkle(...spot(k), 6, 20); ctx.say('這裡最薄，多淋一點。'); } else if (phase === 1) { let k = 0; now.forEach((v, i) => { if (v > now[k]) k = i; }); ctx.fx.sparkle(...spot(k), 6, 20); } else ctx.say('看右邊的顏色條，到綠色那一段就點一下。');
    },
    down(p) { if (over) return; if (phase === 2) baked(); else hand = p; },
    up() { hand = null; },
    bot() {
      if (over) return null;
      if (phase === 0) return { drag: Array.from({ length: 25 }, (_, i) => [CX + Math.cos((i / 24) * TAU) * 230, CY + Math.sin((i / 24) * TAU) * 230]), n: 2 };
      if (phase === 1) { let k = 0; now.forEach((v, i) => { if (v > now[k]) k = i; }); const q = spot(k); return { drag: [q, q], n: 5 }; }
      return heat > 0.95 ? { tap: [CX, CY] } : null;
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      if (phase === 3) { show = Math.min(1, show + dt * 1.2); return; }
      if (phase === 0) {
        if (hand && Math.hypot(hand.x - CX, hand.y - CY) > 24) {
          const k = at(hand);
          for (let i = 0; i < N; i++) { const d = gapOf(i, k); if (d < 12) now[i] += step * 6.2 * Math.exp(-((d / 4.4) ** 2)) * dt; }
          ctx.audio.loop('foam', 0.35);
        }
        // 還沒烤的麵糊會往下流
        const move = now.map((v, i) => (v - base[i]) * sag * Math.cos((i / N) * TAU) * dt * 3);
        const next = [...now];
        move.forEach((m, i) => { next[i] -= Math.abs(m); next[(i + (m > 0 ? 1 : N - 1)) % N] += Math.abs(m); });
        // 表面會自己慢慢變平
        now = next.map((v, i) => Math.max(base[i], v + ((next[(i + 1) % N] + next[(i + N - 1) % N]) / 2 - v) * Math.min(0.5, dt * 7)));
        if (Math.min(...now) >= goal() - step * 0.12) poured();
        else ctx.setProgress((rings.length + 0.6 * clamp((now.reduce((s, v) => s + v, 0) / N - goal() + step) / step)) / layers);
      } else if (phase === 1) {
        if (hand) {
          const k = at(hand);
          let cut = 0;
          for (let i = 0; i < N; i++) if (gapOf(i, k) < 6 && now[i] > goal()) { const d = Math.min(now[i] - goal(), step * 3 * dt); now[i] -= d; cut += d; }
          if (cut > 0.05) { ctx.audio.loop('scrape', 0.35); if (Math.random() < dt * 24) ctx.fx.add({ x: hand.x, y: hand.y, vx: Math.random() * 160 - 80, vy: -90, g: 700, r: 6, life: 0.6, kind: 'chip', color: '#FAE2A0' }); }
        }
        if (Math.max(...now) < goal() + slack * 0.4) { ctx.audio.step(); bake(); }
      } else {
        heat = Math.min(1.7, heat + dt * quick);
        ctx.audio.loop('hose', 0.12);
      }
    },
    draw(g) {
      g.drawImage(ctx.img('baum/bg.svg'), 0, 0, W, H);
      const lift = show * 10;
      if (phase === 3) { shadow(g, CX, 690, 250, 18); pic(g, ctx.img('baum/plate.svg'), CX, 676, 600); }
      if (phase === 2) { const f = g.createRadialGradient(CX, CY, 150, CX, CY, 360); f.addColorStop(0, 'rgba(255,150,50,.55)'); f.addColorStop(1, 'rgba(255,150,50,0)'); g.fillStyle = f; g.fillRect(100, 0, 760, 720); }
      g.save();
      g.translate(0, -lift);
      const loop = (line) => { g.beginPath(); for (let i = 0; i < N; i++) g.lineTo(...spot(i, line[i])); g.closePath(); };
      g.lineJoin = 'round';
      loop(now);
      g.strokeStyle = INK; g.lineWidth = 12; g.stroke();
      g.fillStyle = phase === 2 ? crust(heat) : phase === 3 ? crust(rings.at(-1).heat) : '#FBE7AE';
      g.fill();
      for (let k = rings.length - 1; k >= 0; k--) {
        loop(rings[k].line);
        g.fillStyle = '#FBDD95'; g.fill();
        g.strokeStyle = crust(rings[k].heat); g.lineWidth = 8; g.stroke();
      }
      g.save();
      loop(now); g.clip();
      g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(CX - 60, CY - 110, 190, 90, -0.5, 0, TAU); g.fill();
      if (phase === 3) for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(CX + Math.cos(i * 2.4) * (40 + i * 7.4), CY + Math.sin(i * 2.4) * (40 + i * 7.4), 3 * show, 0, TAU); g.fill(); }
      g.restore();
      for (const [c, w] of [[INK, CORE - 4], ['#C9DADB', CORE - 11], [phase === 3 ? '#8A5A3B' : '#F4FAFA', CORE - 24]]) { g.fillStyle = c; g.beginPath(); g.arc(CX, CY, w, 0, TAU); g.fill(); }
      if (phase < 2) {
        g.setLineDash([12, 10]); g.lineWidth = 5; g.strokeStyle = '#E8533F';
        g.beginPath(); g.arc(CX, CY, goal(), 0, TAU); g.stroke(); g.setLineDash([]);
        if (phase === 1) { g.lineWidth = 9; g.strokeStyle = '#E8533F'; for (let i = 0; i < N; i++) if (now[i] > goal() + slack * 0.4) { g.beginPath(); g.moveTo(...spot(i)); g.lineTo(...spot((i + 1) % N)); g.stroke(); } }
      }
      g.restore();
      if (hand && phase === 0) {
        const k = Math.round(at(hand)) % N;
        const [x, y] = spot(k);
        g.strokeStyle = INK; g.lineWidth = 25; g.lineCap = 'round'; g.beginPath(); g.moveTo(hand.x, hand.y); g.lineTo(x, y); g.stroke();
        g.strokeStyle = '#FBE7AE'; g.lineWidth = 16; g.stroke();
        pic(g, ctx.img('baum/bowl.svg'), hand.x, hand.y - 34, 150);
      } else if (phase === 0) pic(g, ctx.img('baum/bowl.svg'), 850, 600, 170);
      if (phase === 2) {
        const [x, y, h] = [842, 150, 400];
        g.save();
        g.beginPath(); g.roundRect(x, y, 56, h, 18); g.lineWidth = 10; g.strokeStyle = INK; g.stroke(); g.clip();
        for (let i = 0; i < 40; i++) { g.fillStyle = crust((i / 40) * 1.7); g.fillRect(x, y + h - ((i + 1) * h) / 40, 56, h / 40 + 1); }
        g.restore();
        g.strokeStyle = '#6CBF4B'; g.lineWidth = 9; g.strokeRect(x - 5, y + h * (1 - 1.22 / 1.7), 66, h * (0.44 / 1.7));
        const my = y + h * (1 - heat / 1.7);
        g.fillStyle = INK; g.beginPath(); g.moveTo(x - 4, my); g.lineTo(x - 38, my - 18); g.lineTo(x - 38, my + 18); g.fill();
        text(g, heat > 0.78 && heat < 1.22 ? '點一下！' : '烤爐', x + 26, 116, { size: 30, fill: heat > 0.78 && heat < 1.22 ? '#FFCF33' : '#fff' });
      }
      plate(g, 24, 20, 200, 52, `第 ${Math.min(layers, rings.length + 1)} / ${layers} 層`, { size: 28, fill: '#FFCF33' });
      if (phase === 0) { bar(g, 380, 24, 200, 26, clamp((Math.min(...now) - goal() + step) / (step * 0.88)), '#FFCF33'); text(g, '最薄的地方', 480, 72, { size: 22 }); }
      floats.draw(g);
    },
  };
}
