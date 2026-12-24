import { INK, pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, shadow, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const LIVES = 3;
const [MX, MY] = [480, 372]; // 刷卡機
const NEAR = 118; // 手伸到這裡就付掉了
const FAR = 560;
const WHO = ['阿伯', '阿姨', '阿嬤', '叔叔'];
const SAY = [['我來我來！', '這攤算我的！'], ['哎唷不要跟我搶！', '你們年輕人留著用！'], ['阿嬤有錢啦！', '乖，收起來！'], ['小錢小錢！', '下次再換你！']];
export const needs = () => ({ assets: ['bg', 'machine', 'hand-1', 'hand-2', 'hand-3', 'hand-4', 'tea', 'kid', 'face-1', 'face-2', 'face-3', 'face-4', 'slap'].map((q) => `bill/${q}.svg`) });

export default function bill(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 2, 4);
  const floats = new Floats();
  let paid = 0;
  let k = 0; // 這張帳單刷了多少
  let hands = [];
  let wait = 1.2;
  let lives = LIVES;
  let slaps = 0;
  let slap = null;
  let row = 0;
  let clock = 0;
  let think = 0;
  let busy = false; // 有按在刷卡機上
  let over = false;
  const hard = () => (free ? Math.min(20, paid * 1.1 + k) : lv);
  const h9 = () => Math.min(9, hard());
  const crew = () => clamp(2 + Math.floor(hard() / 2), 2, 4);
  ctx.say('按住刷卡機刷你的卡。長輩伸手要付錢，就點他的手拍掉。端茶和拿棒棒糖的手不要打！');

  const palm = (q) => { const d = FAR - (FAR - NEAR) * q.t; return [MX + Math.cos(q.a) * d, MY + Math.sin(q.a) * d * 0.86]; };
  function reach() {
    const h = h9();
    const kind = r() < ramp(h, 0.1, 0.27) ? r.pick(['tea', 'kid']) : r.int(1, crew());
    let a = 0;
    for (let i = 0; i < 20; i++) { a = r() * TAU; if (hands.every((q) => Math.abs(Math.atan2(Math.sin(q.a - a), Math.cos(q.a - a))) > 0.62)) break; }
    const elder = typeof kind === 'number';
    const T = ramp(h, 2.7, 1.8) * r.range(0.85, 1.2) * (kind === 4 ? 0.8 : 1) * Math.max(0.6, 1 - Math.max(0, hard() - 9) * 0.035);
    hands.push({ kind, a, elder, t: 0, v: 1 / T, hp: kind === 3 ? 2 : 1, feint: (kind === 4 || (elder && h >= 5 && r() < 0.3)) ? r.range(0.4, 0.6) : 0, back: 0, out: false, stay: 0 });
    if (elder) { ctx.audio.tone({ f: 300 + kind * 60, to: 420 + kind * 60, t: 0.1, gain: 0.12 }); if (r() < 0.45) { const [x, y] = [MX + Math.cos(a) * 270, MY + Math.sin(a) * 210]; floats.add(r.pick(SAY[kind - 1]), clamp(x, 180, 780), clamp(y, 120, 640), '#fff', 28); } }
  }
  function hurt(words, why) {
    lives--;
    row = 0;
    ctx.audio.hurt();
    floats.add(words, MX, 210, '#FF9A8A', 42);
    if (!lives) { over = true; ctx.fail(free ? why : `${why}搶到 ${paid} 張帳單，還差 ${goal - paid} 張。`); }
  }
  function hit(q) {
    const [x, y] = palm(q);
    slap = { x, y, t: 0 };
    if (!q.elder) { q.out = true; ctx.fx.spray(x, y, 16, { color: q.kind === 'tea' ? ['#C98B4E', '#F2C14E'] : ['#F2789F', '#5CC3E8'], speed: 280, r: 7 }); hurt(q.kind === 'tea' ? '打翻熱茶了！' : '把小朋友弄哭了！', '打錯人，場面很尷尬。'); return; }
    q.hp--;
    row++;
    slaps++;
    ctx.audio.hit({ f: 1500, q: 0.8, t: 0.09, gain: 0.7 }); ctx.audio.thud();
    ctx.fx.spray(x, y, 10, { color: ['#FFCF33', '#fff'], speed: 260, g: 0 });
    if (q.hp > 0) { q.back = 0.34; q.v *= 1.15; floats.add('還來？', x, y - 60, '#fff', 30); } else { q.out = true; floats.add(row >= 5 ? `擋下 ${row} 次` : '擋下！', x, y - 60, '#FFCF33', 32); }
    if (row === 12) ctx.event('mytreat');
  }
  return {
    timed: true,
    down(p) {
      if (over) return;
      const q = hands.filter((o) => !o.out).map((o) => ({ o, d: Math.hypot(palm(o)[0] - p.x, palm(o)[1] - p.y) })).filter((o) => o.d < (ctx.narrow ? 92 : 78)).sort((a, b) => a.d - b.d)[0];
      if (q) { hit(q.o); return; }
      if (Math.hypot(p.x - MX, p.y - MY) > 125) { slap = { x: p.x, y: p.y, t: 0 }; ctx.audio.whoosh(); }
    },
    bot() {
      if (over) return null;
      if (think-- > 0) return null;
      const q = hands.filter((o) => o.elder && !o.out && !o.back && o.t > 0.42).sort((a, b) => b.t - a.t)[0];
      if (q) { if (busy) { busy = false; return { release: [MX, MY] }; } think = 9; return { tap: palm(q) }; }
      if (!busy) { busy = true; return { press: [MX, MY] }; }
      return null;
    },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      if (slap && (slap.t += dt) > 0.22) slap = null;
      if (over) return;
      const on = p.down && Math.hypot(p.x - MX, p.y - MY) < 125;
      if (on) {
        k += dt / (ramp(h9(), 5.2, 7) + Math.max(0, hard() - 9) * 0.25);
        ctx.audio.loop('scrape', 0.12);
        if (Math.floor(k * 12) !== Math.floor((k - dt / 6) * 12)) ctx.audio.tone({ f: 700 + k * 500, t: 0.05, gain: 0.08 });
      }
      if (k >= 1) {
        k = 0;
        paid++;
        ctx.audio.step(); ctx.audio.coin(paid);
        ctx.fx.sparkle(MX, MY, 12, 90);
        floats.add('刷卡成功！這攤我請', MX, 220, '#FFCF33', 46);
        for (const q of hands) q.out = true;
        wait = 1.4;
        if (free) ctx.score(paid); else ctx.setProgress(paid / goal);
        if (paid >= goal) { over = true; ctx.finish(`擋下 ${slaps} 次，長輩說下次一定要讓他請。`); return; }
      } else if (!free) ctx.setProgress((paid + k) / goal);
      wait -= dt;
      const max = hard() < 4 ? 2 : hard() < 12 ? 3 : 4;
      if (wait <= 0 && hands.filter((q) => !q.out).length < max) { reach(); wait = ramp(h9(), 1.7, 1.08) * r.range(0.7, 1.3) * Math.max(0.6, 1 - Math.max(0, hard() - 9) * 0.035); }
      for (const q of hands) {
        if (q.out) { q.t -= dt * 2.6; continue; }
        if (q.back > 0) { q.back -= dt; q.t = Math.max(0.12, q.t - dt * 1.5); continue; }
        if (q.feint && q.t > q.feint) { q.feint = 0; q.back = 0.24; q.v *= 1.3; continue; }
        if (!q.elder && q.t > 0.62) { q.stay += dt; if (q.stay > 0.5) q.out = true; continue; }
        q.t += q.v * dt;
        if (q.t >= 1) {
          for (const o of hands) o.out = true;
          k = Math.max(0, k - 0.3);
          wait = 1.2;
          hurt(`被${WHO[q.kind - 1]}付走了！`, '又讓長輩請客了。');
          if (over) return;
          break;
        }
      }
      hands = hands.filter((q) => !(q.out && q.t < -0.05));
    },
    draw(g) {
      g.drawImage(ctx.img('bill/bg.svg'), 0, 0, W, H);
      shadow(g, MX + 6, MY + 92, 110, 26);
      pic(g, ctx.img('bill/machine.svg'), MX, MY, 206);
      g.lineCap = 'round';
      for (const [c, w, to] of [[INK, 24, 1], ['#fff', 15, 1], ['#6CBF4B', 15, k]]) { if (!to) continue; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(MX, MY, 132, -Math.PI / 2, -Math.PI / 2 + TAU * to); g.stroke(); }
      for (const q of [...hands].sort((a, b) => a.t - b.t)) {
        const [x, y] = palm(q);
        const img = ctx.img(`bill/${q.elder ? `hand-${q.kind}` : q.kind}.svg`);
        if (q.elder && !q.out && q.t > 0.62) { g.strokeStyle = `rgba(232,83,63,${0.5 + Math.sin(clock * 22) * 0.4})`; g.lineWidth = 8; g.beginPath(); g.arc(x, y, 74, 0, TAU); g.stroke(); }
        g.save();
        g.translate(x, y); g.rotate(q.a - Math.PI / 2);
        g.drawImage(img, -75, -80, 150, 520);
        g.restore();
      }
      if (slap) { g.globalAlpha = 1 - slap.t * 3.5; pic(g, ctx.img('bill/slap.svg'), slap.x, slap.y, 130 + slap.t * 200, { a: -0.3 }); g.globalAlpha = 1; }
      // 今天同桌的長輩
      for (let i = 0; i < crew(); i++) { const on = hands.some((q) => q.kind === i + 1 && !q.out); pic(g, ctx.img(`bill/face-${i + 1}.svg`), 62 + i * 88, 668 - (on ? 10 + Math.abs(Math.sin(clock * 12)) * 9 : 0), 84); }
      tile(g, 716, 636, 226, 62, '#fff', { r: 14, shine: false });
      text(g, '你的卡', 762, 668, { size: 23, fill: INK, line: null });
      bar(g, 806, 654, 122, 26, k, '#6CBF4B');
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 736, 12, 204, 48, free ? `${paid} 張帳單` : `${paid} / ${goal} 張帳單`, { size: 25, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
