import { pic } from '../js/core/kit.js';
import { Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

const EASY = 'FJDKSLAGHRUEIWOTYQPVNCMXBZ';
const WORDS = {
  2: 'HI GO UP ME WE IT NO OK BY SO AT ON',
  3: 'CAT DOG SUN PIG EGG CUP HAT BUS TEA PIE JAM FOX BED BOX RUN ZOO KEY SKY',
  4: 'CAKE FISH DUCK MILK MOON STAR FROG LION TREE BIRD SNOW RAIN BOOK KITE JUMP PLAY BEAR GOLD',
  5: 'APPLE BREAD CANDY HAPPY HORSE LEMON MUSIC PIZZA QUEEN ROBOT TIGER WATER ZEBRA HOUSE JUICE',
};
// [最短, 最長] 一滴有幾個字母
const LEVELS = [[1, 1], [1, 1], [1, 2], [2, 2], [2, 3], [3, 3], [3, 3], [3, 4], [4, 4], [4, 5]];
const FLOOR = 668;
export const needs = () => ({ assets: ['typing/bg.svg', 'typing/drop.svg'] });

export default function typing(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const { free } = ctx;
  const goal = free ? Infinity : rampInt(lv, 16, 34);
  const hard = () => (free ? Math.min(9, Math.floor(got / 10)) : lv); // 無限模式每十滴變難一次
  const letters = EASY.slice(0, [16][lv] || 26);
  let list = [];
  let made = 0;
  let wait = 0;
  let got = 0;
  let lives = 5;
  let miss = 0;
  let clock = 0;
  let shake = 0;
  let over = false;
  let lock = null; // 正在打的那滴
  const floats = new Floats();
  ctx.say('雨滴掉到地上之前，用鍵盤打出上面的字母。手機可以直接點雨滴。');
  const word = () => { const [lo, hi] = LEVELS[hard()]; const n = r.int(lo, hi); return n === 1 ? r.pick([...letters]) : r.pick(WORDS[n].split(' ')); };
  function add() {
    for (let k = 0; k < 30; k++) {
      const w = word();
      if (list.some((q) => q.w[0] === w[0])) continue; // 開頭都不一樣，才知道在打哪一滴
      const x = r.range(90, 870);
      if (list.some((q) => q.y < 150 && Math.abs(q.x - x) < 110) && k < 25) continue;
      list.push({ w, n: 0, x, y: -50, v: ramp(hard(), 62, 78) * (free ? 1 + Math.min(0.8, made / 220) : 1) * r.range(0.9, 1.15), k: r() * 7 });
      made++;
      return;
    }
  }
  function hit(q) {
    q.n++;
    ctx.audio.pluck();
    lock = q;
    if (q.n < q.w.length) return;
    lock = null;
    q.gone = true;
    got++;
    ctx.audio.coin(got % 12);
    ctx.fx.spray(q.x, q.y, 14, { color: ['#5CC3E8', '#BFE9F8', '#fff'], speed: 240, up: 60 });
    ctx.setProgress(got / goal);
    if (free) ctx.score(got);
    if (got >= goal) { over = true; if (!miss && lives === 5) ctx.event('flawless'); ctx.finish(`打中 ${got} 滴，打錯 ${miss} 次。`); }
  }
  return {
    timed: true,
    css: 'pointer',
    keys: [...EASY].map((c) => `Key${c}`),
    key(code) {
      if (over) return;
      const c = code[3];
      if (lock?.gone) lock = null;
      const q = lock ? (lock.w[lock.n] === c ? lock : null) : list.filter((o) => !o.gone && o.w[o.n] === c).sort((a, b) => b.y - a.y)[0];
      if (q) hit(q); else { miss++; shake = 0.25; ctx.audio.thud(); }
    },
    down(p) { if (over) return; const q = list.filter((o) => !o.gone && Math.hypot(o.x - p.x, o.y - p.y) < 66).sort((a, b) => b.y - a.y)[0]; if (q) hit(q); },
    bot() { if (over) return null; const q = lock && !lock.gone ? lock : [...list].filter((o) => o.y > 40).sort((a, b) => b.y - a.y)[0]; return q && Math.floor(clock * 60) % 10 === 0 ? { key: `Key${q.w[q.n]}` } : null; },
    update(dt) {
      clock += dt;
      shake = Math.max(0, shake - dt);
      floats.update(dt);
      if (over) return;
      wait -= dt;
      if (wait <= 0 && list.length < 7) { add(); wait = 1.72 * r.range(0.8, 1.2) * (free ? Math.max(0.5, 1 - made / 260) : 1 - 0.25 * (made / goal)); }
      for (const q of list) {
        q.y += q.v * (1 + (got / goal) * 0.3) * dt;
        if (q.y < FLOOR || q.gone) continue;
        q.gone = true;
        if (lock === q) lock = null;
        lives--;
        ctx.audio.hurt();
        ctx.fx.spray(q.x, FLOOR, 16, { color: ['#5CC3E8', '#fff'], speed: 220, up: 120 });
        floats.add(q.w, clamp(q.x, 80, 880), FLOOR - 40, '#FF7A6B', 40);
        if (!lives) { over = true; ctx.fail(free ? `淹水了，打錯 ${miss} 次。` : `淹水了，打中 ${got} 滴，還差 ${goal - got} 滴。`); return; }
      }
      list = list.filter((q) => !q.gone);
    },
    draw(g) {
      g.drawImage(ctx.img('typing/bg.svg'), 0, 0, W, H);
      g.fillStyle = 'rgba(92,195,232,.55)';
      const deep = (5 - lives) * 14 + 20;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 24) g.lineTo(x, H - deep + Math.sin(x / 60 + clock * 2) * 4);
      g.lineTo(W, H);
      g.fill();
      for (const q of list) {
        const x = q.x + Math.sin(clock * 2 + q.k) * 4 + (shake && q === lock ? Math.sin(clock * 60) * 5 : 0);
        pic(g, ctx.img('typing/drop.svg'), x, q.y, 84 + q.w.length * 9);
        const size = [0, 46, 38, 34, 29, 26][q.w.length];
        g.font = `${size}px Huninn, sans-serif`;
        const w = g.measureText(q.w).width;
        let at = x - w / 2;
        [...q.w].forEach((c, i) => { const cw = g.measureText(c).width; text(g, c, at + cw / 2, q.y + 14, { size, fill: i < q.n ? '#FFCF33' : '#fff' }); g.font = `${size}px Huninn, sans-serif`; at += cw; });
      }
      hearts(g, 40, 30, lives, 5, 34);
      plate(g, 800, 8, 144, 42, free ? `${got} 滴` : `${got} / ${goal}`, { size: 25, fill: shake ? '#FF7A6B' : '#FFCF33' });
      floats.draw(g);
    },
  };
}
