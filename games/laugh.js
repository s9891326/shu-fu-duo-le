import { INK, pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

const LIVES = 3;
const [X0, X1, Y] = [130, 830, 652];
const RANTS = ['我當年啊……', '這個要有溫度', '先對齊一下顆粒度', '全部都很急', '再發散一下', '感覺少了點什麼', '改回第一版好了', '我只講兩分鐘', '回去再想想', '要大氣又要活潑'];
const GAGS = ['鼻孔插筆', '假髮飛了', '睡到流口水', '椅子一直沉', '牙縫有菜', '偷做鬼臉'];
export const needs = () => ({ assets: ['bg', 'boss', 'boss-look', ...[1, 2, 3, 4, 5].map((i) => `me-${i}`), ...GAGS.map((_, i) => `gag-${i + 1}`)].map((q) => `laugh/${q}.svg`) });

export default function laugh(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 26, 62);
  const floats = new Floats();
  let clock = 0;
  let lives = LIVES;
  let x = 0; // -1 臭臉到 1 爆笑
  let v = 0;
  let safe = 0;
  let side = 0; // 手指按著哪一邊
  let events = [];
  let soon = 1.6;
  let stare = null;
  let ask = null;
  let turn = r.range(7, 10);
  let over = false;
  let calm = 0;
  let shake = 0;
  let row = 0;
  const hard = () => (free ? Math.min(40, clock / 7) : lv);
  const edge = () => (stare && stare.t < stare.t1 && stare.t > 0.9 ? ramp(Math.min(9, hard()), 0.72, 0.5) : 1);
  ctx.say('按住左邊會繃緊，按住右邊會放鬆。別笑出來，也別臭臉，撐到散會。');

  function slip(words) {
    lives--;
    row = 0;
    safe = 1.8;
    x = 0;
    v = 0;
    events = [];
    ask = null;
    stare = null;
    soon = 1.5;
    shake = 1;
    ctx.audio.hurt();
    floats.add(words, 480, 250, '#FF9A8A', 46);
    if (!lives) { over = true; ctx.fail(free ? '你被請出會議室了。' : `再撐 ${Math.ceil(goal - clock)} 秒就散會了。`); }
  }
  function add() {
    const h = hard();
    const gag = r() < 0.6;
    const k = r.int(0, 5);
    events.push({ gag, k, words: gag ? GAGS[k] : r.pick(RANTS), t: 0, wait: 0.55, long: r.range(1, 1.7), force: (gag ? 1 : -1) * r.range(0.8, 1.15) * ramp(Math.min(9, h), 1.5, 3.1) * (1 + Math.max(0, h - 9) * 0.07) });
    if (gag) ctx.audio.pluck(); else ctx.audio.tone({ f: 130, to: 95, t: 0.3, type: 'sawtooth', gain: 0.12 });
  }
  return {
    timed: true,
    keys: ['ArrowLeft', 'ArrowRight'],
    down(p) { side = p.x < 480 ? -1 : 1; },
    move(p) { if (p.down) side = p.x < 480 ? -1 : 1; },
    up() { side = 0; },
    bot() {
      if (over) return null;
      const to = ask ? (ask.a + ask.b) / 2 : 0;
      const e = x - to + v * 0.32 + events.reduce((s, q) => s + (q.t > q.wait - 0.1 ? q.force * 0.05 : 0), 0);
      return { hold: Math.abs(e) < 0.035 ? [] : [e > 0 ? 'ArrowLeft' : 'ArrowRight'] };
    },
    update(dt) {
      floats.update(dt);
      shake = Math.max(0, shake - dt * 2);
      if (over) return;
      clock += dt;
      safe = Math.max(0, safe - dt);
      const h = hard();
      soon -= dt;
      if (soon <= 0) { add(); soon = r.range(0.8, 1.25) * ramp(Math.min(9, h), 3, 1.75) * (1 - Math.max(0, h - 9) * 0.05); }
      let push = 0;
      for (const q of events) { q.t += dt; if (q.t > q.wait) push += q.force * Math.sin(clamp((q.t - q.wait) / q.long) * Math.PI) ** 0.5; }
      events = events.filter((q) => q.t < q.wait + q.long);
      // 老闆轉頭盯著看，或是問你好不好笑
      turn -= dt;
      if (turn <= 0 && !stare && !ask) {
        if (h >= 2 && r() < 0.5) { const a = r.pick([0.28, 0.42, -0.62]); ask = { a, b: a + ramp(Math.min(9, h), 0.42, 0.28), t: 0, k: 0, long: 4.6, words: a > 0 ? '好笑吧？笑一個' : '嚴肅！這很重要' }; ctx.audio.step(); } else { stare = { t: 0, t1: ramp(Math.min(9, h), 2.6, 4) }; ctx.audio.tone({ f: 220, to: 330, t: 0.3, type: 'square', gain: 0.15 }); }
        turn = r.range(6, 9.5) * ramp(Math.min(9, h), 1, 0.7);
      }
      if (stare && (stare.t += dt) > stare.t1) { stare = null; row++; }
      const u = ctx.keys.has('ArrowLeft') ? -1 : ctx.keys.has('ArrowRight') ? 1 : side;
      v += (x * ramp(Math.min(9, h), 1.7, 3.1) + push + u * 6.2 - v * 1.5) * dt;
      x += v * dt;
      if (Math.abs(x) > 0.75) ctx.audio.loop('scrape', 0.12);
      if (ask) {
        ask.t += dt;
        const ok = x > ask.a && x < ask.b;
        ask.k = clamp(ask.k + (ok ? dt : -dt * 0.4), 0, 1);
        if (ask.k >= 0.9) { floats.add('老闆很滿意', 480, 250, '#FFCF33', 40); ctx.audio.coin(row); row++; ask = null; if (row >= 5) ctx.event('poker'); } else if (ask.t > ask.long) { if (safe) ask = null; else { slip('老闆不高興了'); return; } }
      }
      if (Math.abs(x) > edge()) {
        if (safe || (stare && stare.t < 1.2 && Math.abs(x) < 1)) { x = clamp(x, -edge(), edge()); v *= -0.2; } else { slip(x > 0 ? (stare ? '被看到在偷笑！' : '噗哈哈哈哈哈！') : stare ? '你那什麼表情？' : '臉太臭了！'); return; }
      }
      calm += dt;
      if (free) ctx.score(Math.floor(clock));
      else ctx.setProgress(clock / goal);
      if (clock >= goal) { over = true; ctx.finish('散會！衝到樓梯間笑了整整十分鐘。'); }
    },
    draw(g) {
      g.drawImage(ctx.img('laugh/bg.svg'), 0, 0, W, H);
      const look = Boolean(stare) || Boolean(ask);
      pic(g, ctx.img(look ? 'laugh/boss-look.svg' : 'laugh/boss.svg'), 165, 330 + Math.sin(calm * (look ? 1 : 7)) * 4, 250 * (stare ? 1.08 : 1));
      const f = over && !lives ? 5 : x < -0.62 ? 1 : x < -0.26 ? 2 : x < 0.26 ? 3 : x < 0.72 ? 4 : 5;
      const tense = Math.abs(x) > 0.6 ? (Math.abs(x) - 0.6) * 14 : 0;
      for (const q of events) if (q.gag) { const k = Math.sin(clamp(q.t / (q.wait + q.long)) * Math.PI) ** 0.35; pic(g, ctx.img(`laugh/gag-${q.k + 1}.svg`), 800, 640 - k * 270 + Math.sin(calm * 14) * 5, 230); if (q.t < q.wait + 0.9) text(g, q.words, 790, 205, { size: 30, fill: '#FFCF33' }); } else bubble(g, q.words);
      pic(g, ctx.img(`laugh/me-${f}.svg`), 480 + Math.sin(calm * 60) * tense + Math.sin(calm * 50) * shake * 8, 400, 300);
      g.fillStyle = 'rgba(18,52,59,.16)';
      g.fillRect(0, 572, W, 148);
      if (stare) bubble(g, '……（盯）');
      if (ask) bubble(g, ask.words);
      // 表情尺
      const px = (q) => X0 + ((q + 1) / 2) * (X1 - X0);
      tile(g, X0 - 12, Y - 34, X1 - X0 + 24, 68, '#fff', { r: 20, line: 6, shine: false });
      g.save();
      g.beginPath(); g.roundRect(X0 - 6, Y - 28, X1 - X0 + 12, 56, 15); g.clip();
      const c = g.createLinearGradient(X0, 0, X1, 0);
      for (const [k, q] of [[0, '#7C8FA8'], [0.3, '#B9E08A'], [0.7, '#B9E08A'], [1, '#FF9F4A']]) c.addColorStop(k, q);
      g.fillStyle = c;
      g.fillRect(X0 - 6, Y - 28, X1 - X0 + 12, 56);
      if (stare) { const e = stare.t > 0.9 ? edge() : 1 - (1 - ramp(Math.min(9, hard()), 0.72, 0.5)) * clamp(stare.t / 0.9); g.fillStyle = 'rgba(232,83,63,.85)'; g.fillRect(X0 - 6, Y - 28, px(-e) - X0 + 6, 56); g.fillRect(px(e), Y - 28, X1 - px(e) + 6, 56); }
      if (ask) { g.fillStyle = '#FFCF33'; g.fillRect(px(ask.a), Y - 28, px(ask.b) - px(ask.a), 56); g.fillStyle = '#6CBF4B'; g.fillRect(px(ask.a), Y + 14, (px(ask.b) - px(ask.a)) * (ask.k / 0.9), 14); }
      g.restore();
      const nx = px(clamp(x, -1, 1));
      g.fillStyle = INK;
      g.beginPath(); g.roundRect(nx - 6, Y - 42, 12, 84, 6); g.fill();
      g.beginPath(); g.moveTo(nx - 20, Y - 58); g.lineTo(nx + 20, Y - 58); g.lineTo(nx, Y - 34); g.fill();
      text(g, '臭臉', 62, Y, { size: 32, fill: side < 0 ? '#FFCF33' : '#fff' });
      text(g, '爆笑', 900, Y, { size: 32, fill: side > 0 ? '#FFCF33' : '#fff' });
      if (ask) bar(g, 380, 596, 200, 18, 1 - ask.t / ask.long, '#E8533F');
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 380, 14, 200, 48, free ? `${Math.floor(clock)} 秒` : `散會倒數 ${Math.max(0, Math.ceil(goal - clock))}`, { size: 26, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
  function bubble(g, words) {
    g.fillStyle = '#fff';
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.lineJoin = 'round';
    g.beginPath(); g.roundRect(60, 84, 330, 76, 24); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(170, 158); g.lineTo(178, 186); g.lineTo(212, 158); g.fill();
    g.beginPath(); g.moveTo(170, 160); g.lineTo(178, 186); g.lineTo(212, 160); g.stroke();
    text(g, words, 225, 124, { size: 32, fill: INK, line: null });
  }
}
