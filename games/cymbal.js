import { pic, tile } from '../js/core/kit.js';
import { Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';
import { read, SONGS } from './piano.js';

const LINE = 190; // 音符走到這裡就要敲
const Y = 632;
const LIVES = 5;
const OK = 0.15; // 前後差幾秒以內算敲到
export const needs = () => ({ assets: ['bg', 'left', 'right', 'conductor', 'angry', 'player-1', 'player-2', 'player-3'].map((q) => `cymbal/${q}.svg`) });

export default function cymbal(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const bars = free ? Infinity : rampInt(lv, 10, 26);
  const hard = (bar) => (free ? Math.min(11, bar / 4) : lv);
  const bpm = (bar) => (free ? Math.min(190, 96 + bar * 1.5) : ramp(lv, 84, 150));
  const floats = new Floats();
  const notes = []; // 要敲的 { t, kind }；kind：hit 敲、rest 不能敲
  const sounds = []; // 樂團自己演奏的
  let made = 0;
  let end = 2.4; // 下一小節從第幾秒開始
  let time = 0;
  let lives = LIVES;
  let clash = 0;
  let mad = 0;
  let row = 0;
  let best = 0;
  let hits = 0;
  let over = false;
  let tune = [];
  const order = r.shuffle([...SONGS.keys()]);
  let song = 0;
  const cover = () => (free ? made > 24 : lv >= 4);
  ctx.say(`銅鈸走到圈圈裡的時候敲下去。${lv >= 2 || free ? '看到睡著的寶寶，千萬別敲。' : ''}${cover() ? '最後一段會被布幕遮住，跟著拍子數。' : ''}`);

  // 一次多排幾個小節：低音、和弦、旋律，再決定哪幾拍要敲
  const CHORDS = [[131, 330, 392], [175, 349, 440], [196, 294, 392], [131, 330, 392]];
  function more() {
    const beat = 60 / bpm(made);
    const h = hard(made);
    const [low, a, b] = CHORDS[made % 4];
    for (let i = 0; i < 4; i++) {
      sounds.push({ t: end + i * beat, f: i % 2 ? 0 : low, low: true });
      if (i % 2) sounds.push({ t: end + i * beat, f: a, chord: b });
    }
    let left = 4;
    while (left > 0) {
      if (!tune.length) tune = [...read(SONGS[order[song++ % order.length]])];
      const q = tune[0];
      const n = Math.min(left, q.beat);
      sounds.push({ t: end + (4 - left) * beat, f: q.f / 2, len: n * beat });
      if (q.beat > n) q.beat -= n; else tune.shift();
      left -= n;
    }
    const styles = [[0], [0, 2], [2], [0, 3]];
    if (h >= 1) styles.push([0, 2, 3], [1, 3]);
    if (h >= 3) styles.push([0, 1, 2], [0, 1.5, 3], [0.5, 2]);
    if (h >= 5) styles.push([0, 1.5, 2.5], [0, 2, 2.5, 3], [0, 0.5, 2]);
    if (h >= 8) styles.push([0, 0.5, 1.5, 2, 3], [0, 1, 1.5, 2.5, 3], [0.5, 1.5, 2.5, 3]);
    const pick = r.pick(h >= 6 ? styles.slice(3) : styles);
    for (const k of pick) notes.push({ t: end + k * beat, kind: h >= 1.5 && r() < Math.min(0.26, 0.1 + h * 0.015) ? 'rest' : 'hit' });
    if (pick.every((_, i) => notes.at(-1 - i).kind === 'rest')) notes.at(-1).kind = 'hit';
    end += beat * 4;
    made++;
    if (made >= bars) notes.push({ t: end, kind: 'hit', last: true });
  }
  const total = () => notes.length;
  function lose(words) {
    lives--;
    row = 0;
    mad = 1.2;
    ctx.audio.hurt();
    floats.add(words, 480, 270, '#FF9A8A', 42);
    if (!lives) { over = true; ctx.fail(free ? '指揮把你請下台了。' : '指揮氣到摔棒子。跟著拍子數一二三四再試一次。'); }
  }
  function bang() {
    if (over) return;
    clash = 1;
    ctx.audio.hit({ f: 6500, q: 0.4, t: 0.7, gain: 0.55 });
    ctx.audio.hit({ f: 3800, q: 1.2, t: 0.3, gain: 0.3 });
    const q = notes.filter((n) => !n.done && Math.abs(n.t - time) < OK + 0.03).sort((a, b) => Math.abs(a.t - time) - Math.abs(b.t - time))[0];
    if (!q) { lose('還沒輪到你！'); return; }
    q.done = true;
    if (q.kind === 'rest') { lose('把寶寶吵醒了！'); return; }
    const d = Math.abs(q.t - time);
    q.hit = true;
    hits++;
    row = d < 0.065 ? row + 1 : 0;
    best = Math.max(best, row);
    if (row === 20) ctx.event('onbeat');
    floats.add(d < 0.065 ? (row > 2 ? `完美 ×${row}` : '完美！') : q.t > time ? '早了一點' : '晚了一點', 480, 270, d < 0.065 ? '#FFCF33' : '#fff', d < 0.065 ? 46 : 34);
    ctx.fx.sparkle(480, 420, d < 0.065 ? 7 : 3, 90);
    if (free) ctx.score(hits);
  }
  return {
    timed: true,
    keys: ['Space', 'Enter'],
    key: bang,
    down: bang,
    bot() { const q = notes.find((n) => !n.done && n.kind === 'hit'); return !over && q && time >= q.t - 0.02 ? { tap: [480, 400] } : null; },
    update(dt) {
      floats.update(dt);
      clash = Math.max(0, clash - dt * 4);
      mad = Math.max(0, mad - dt);
      if (over) return;
      time += dt;
      while (end < time + 6 && made < bars) more();
      while (sounds.length && sounds[0].t <= time) {
        const s = sounds.shift();
        if (s.low) { if (s.f) ctx.audio.tone({ f: s.f, t: 0.22, type: 'triangle', gain: 0.3 }); } else if (s.chord) { ctx.audio.tone({ f: s.f, t: 0.12, gain: 0.07 }); ctx.audio.tone({ f: s.chord, t: 0.12, gain: 0.07 }); } else ctx.audio.tone({ f: s.f, t: Math.min(0.9, s.len * 1.1), type: 'triangle', gain: 0.13 });
      }
      sounds.sort((a, b) => a.t - b.t);
      for (const q of notes) {
        if (q.done || time < q.t + OK) continue;
        q.done = true;
        if (q.kind === 'hit') { lose('漏掉了'); if (over) return; }
      }
      const past = notes.filter((q) => q.done).length;
      if (free) { while (notes.length && notes[0].t < time - 2) notes.shift(); } else {
        ctx.setProgress(clamp(time / (end + 0.2)));
        if (made >= bars && past === total()) { over = true; ctx.finish(best > 9 ? `全場起立鼓掌！連續 ${best} 次完美。` : '演出成功，觀眾都在拍手。'); }
      }
    },
    draw(g) {
      g.drawImage(ctx.img('cymbal/bg.svg'), 0, 0, W, H);
      const beat = 60 / bpm(Math.max(0, made - 2));
      const sway = Math.sin((time / beat) * Math.PI);
      [[96, 480, 1], [864, 490, 2], [840, 330, 3]].forEach(([x, y, i]) => pic(g, ctx.img(`cymbal/player-${i}.svg`), x, y - Math.abs(sway) * 7, 140));
      pic(g, ctx.img(mad ? 'cymbal/angry.svg' : 'cymbal/conductor.svg'), 210 + (mad ? Math.sin(mad * 60) * 5 : 0), 250 - Math.abs(sway) * 5, 160, { a: sway * 0.05 });
      const gap = 26 + (1 - clash) ** 2 * 82;
      pic(g, ctx.img('cymbal/left.svg'), 480 - gap - 40, 420, 190);
      pic(g, ctx.img('cymbal/right.svg'), 480 + gap + 40, 420, 190);
      if (clash > 0.4) { g.strokeStyle = '#FFCF33'; g.lineWidth = 7; g.lineCap = 'round'; for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; const d = 130 + (1 - clash) * 110; g.beginPath(); g.moveTo(480 + Math.cos(a) * d, 420 + Math.sin(a) * d); g.lineTo(480 + Math.cos(a) * (d + 32), 420 + Math.sin(a) * (d + 32)); g.stroke(); } }
      tile(g, 20, Y - 58, W - 40, 116, '#FFF3D1', { r: 22, line: 6, shine: false });
      const v = 270;
      g.save();
      g.beginPath();
      g.roundRect(23, Y - 55, W - 46, 110, 19);
      g.clip();
      // 每一拍一條淡淡的線
      g.fillStyle = 'rgba(18,52,59,.12)';
      const base = notes[0]?.t ?? end;
      for (let t = base - Math.floor((base - time + 1) / beat) * beat; t < time + 3; t += beat) g.fillRect(LINE + (t - time) * v - 2, Y - 55, 4, 110);
      g.fillStyle = 'rgba(92,195,232,.35)';
      g.strokeStyle = '#12343B';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(LINE, Y, 48 + clash * 6, 0, TAU);
      g.fill();
      g.stroke();
      for (const q of notes) {
        const x = LINE + (q.t - time) * v;
        if (x < -40 || x > W + 40 || q.hit) continue;
        g.globalAlpha = q.done ? 0.3 : 1;
        if (q.kind === 'hit') note(g, x, q.last ? 40 : 33); else baby(g, x);
        g.globalAlpha = 1;
      }
      if (cover()) {
        const w = free ? Math.min(260, 60 + made * 4) : ramp(lv, 60, 330);
        g.fillStyle = '#B8322C';
        g.fillRect(LINE + 62, Y - 56, w, 112);
        g.fillStyle = 'rgba(18,52,59,.22)';
        for (let x = LINE + 62; x < LINE + 62 + w; x += 26) g.fillRect(x, Y - 56, 10, 112);
      }
      g.restore();
      hearts(g, 40, 34, lives, LIVES);
      if (free) plate(g, 800, 12, 146, 46, `${hits} 下`, { size: 25, fill: '#FFCF33' });
      if (time < 2.2) text(g, '準備……', 480, 180, { size: 48 });
      floats.draw(g);
    },
  };
  function note(g, x, s) {
    g.fillStyle = '#FFCF33';
    g.strokeStyle = '#12343B';
    g.lineWidth = 5;
    g.beginPath(); g.arc(x, Y, s, 0, TAU); g.fill(); g.stroke();
    g.lineWidth = 3;
    g.strokeStyle = '#D99A1E';
    g.beginPath(); g.arc(x, Y, s * 0.62, 0, TAU); g.stroke();
    g.fillStyle = '#E8533F';
    g.beginPath(); g.arc(x, Y, s * 0.24, 0, TAU); g.fill();
  }
  function baby(g, x) {
    g.fillStyle = '#FAD4B8';
    g.strokeStyle = '#12343B';
    g.lineWidth = 5;
    g.beginPath(); g.arc(x, Y + 2, 31, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#5CC3E8';
    g.beginPath(); g.arc(x, Y + 2, 31, Math.PI, TAU); g.fill(); g.stroke();
    g.lineWidth = 3;
    for (const o of [-12, 12]) { g.beginPath(); g.arc(x + o, Y + 10, 6, 0, Math.PI); g.stroke(); }
    text(g, 'z', x + 28, Y - 36, { size: 28, fill: '#fff' });
  }
}
