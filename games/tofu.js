import { Button, pic, tile } from '../js/core/kit.js';
import { bar, Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const TOPS = [
  { name: '粉圓', color: '#3A2A26' }, { name: '花生', color: '#D9A566' }, { name: '紅豆', color: '#8E2F2B' }, { name: '綠豆', color: '#7F9A3E' },
  { name: '芋圓', color: '#A98BD0' }, { name: '地瓜圓', color: '#F2A03A' }, { name: '仙草', color: '#1F2B2B' }, { name: '薏仁', color: '#F4F0E2' },
];
const LIVES = 3;
const [BX, BY] = [762, 470];
const spot = (i) => [92 + (i % 4) * 134, 432 + Math.floor(i / 4) * 160];
export const needs = () => ({ assets: ['tofu/bg.svg', 'tofu/bowl.svg', 'tofu/ladle.svg', ...TOPS.map((_, i) => `tofu/t-${i + 1}.svg`), ...[1, 2, 3, 4, 5, 6].map((i) => `drink/guest-${i}.svg`)] });

export default function tofu(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 7, 22);
  const crowd = () => (free ? Math.min(6, 3 + Math.floor(served / 8)) : rampInt(lv, 3, 6));
  const amount = () => (free ? Math.min(5, 2 + Math.floor(served / 12)) : rampInt(lv, 2, 5));
  const patience = () => (free ? Math.max(8, 17 - served * 0.15) : ramp(lv, 17, 10.5));
  const faces = r.shuffle([1, 2, 3, 4, 5, 6]);
  const usual = new Map(); // 每位熟客的老樣子
  const serve = new Button(BX - 112, 612, 224, 74, '淋糖水上桌');
  const floats = new Floats();
  let bowl = [];
  let guest = null;
  let past = null;
  let served = 0;
  let lives = LIVES;
  let row = 0;
  let clock = 0;
  let wait = 0.4;
  let over = false;
  let pour = 0;
  let prev = 0;
  const pops = TOPS.map(() => 0);
  ctx.say('第一次來的客人會說要加什麼，記住他。下次他只會說「老樣子」。');

  const draw = (n) => r.shuffle([...TOPS.keys()]).slice(0, n).sort((a, b) => a - b);
  function come() {
    const known = [...usual.keys()].filter((f) => f !== prev);
    const fresh = usual.size < crowd() && (known.length < 2 || r() < 0.42);
    const face = fresh ? faces[usual.size] : r.pick(known);
    let mode = 'usual';
    if (fresh) {
      let list = draw(Math.max(2, amount() - (r() < 0.4 ? 1 : 0)));
      while ([...usual.values()].some((q) => q.join() === list.join())) list = draw(Math.max(2, amount()));
      usual.set(face, list);
      mode = 'new';
    }
    let want = [...usual.get(face)];
    let extra = null;
    if (!fresh && (free ? served > 10 : lv >= 3) && r() < 0.35) {
      // 今天有點不一樣：少一樣或多一樣
      const rest = [...TOPS.keys()].filter((i) => !want.includes(i));
      if (want.length > 2 && r() < 0.5) { extra = ['不要', r.pick(want)]; want = want.filter((i) => i !== extra[1]); } else { extra = ['再加', r.pick(rest)]; want.push(extra[1]); }
      mode = 'twist';
    } else if (!fresh && (free ? served > 16 : lv >= 6) && r() < 0.16) {
      want = draw(want.length);
      usual.set(face, want);
      mode = 'change';
    }
    prev = face;
    guest = { face, want, mode, extra, in: 0, left: patience() + (fresh || mode === 'change' ? 3 : 0), show: fresh || mode === 'change' ? ramp(free ? 5 : lv, 6, 3) : 0, peek: 0 };
    guest.full = guest.left;
    bowl = [];
    ctx.audio.step();
  }
  function leave(ok, words) {
    past = { ...guest, ok, t: 0 };
    guest = null;
    wait = ok ? 0.75 : 1.7;
    if (ok) {
      served++;
      row = past.mode === 'new' ? row : row + 1;
      if (row === 10) ctx.event('usual');
      ctx.audio.coin(Math.min(12, row));
      ctx.fx.sparkle(250, 190, 7, 80);
      floats.add(words, 250, 70, '#FFCF33', 40);
      if (free) ctx.score(served);
      ctx.setProgress(served / goal);
      if (served >= goal) { over = true; ctx.finish('大家的口味你都記得，收攤。'); }
    } else {
      lives--;
      row = 0;
      ctx.audio.hurt();
      floats.add(words, 250, 70, '#FF9A8A', 38);
      ctx.say(`他要的是：${past.want.map((i) => TOPS[i].name).join('、')}。`);
      if (!lives) { over = true; ctx.fail(free ? '客人都跑去隔壁攤了。' : `招待了 ${served} 位，還差 ${goal - served} 位。這位要的是${past.want.map((i) => TOPS[i].name).join('、')}。`); }
    }
  }
  return {
    timed: true,
    get state() { return { guest, usual, bowl }; },
    hint() {
      if (!guest) return;
      guest.peek = 1.6;
      guest.left = Math.max(2, guest.left - 3);
      ctx.say('偷看一眼小抄，不過客人會更急。');
    },
    bot() {
      if (over || !guest || guest.in < 1 || pour) return null;
      const extra = bowl.find((i) => !guest.want.includes(i));
      const miss = extra ?? guest.want.find((i) => !bowl.includes(i));
      return { tap: miss === undefined ? serve.mid : spot(miss) };
    },
    down(p) {
      if (over || !guest || guest.in < 0.6 || pour) return;
      if (serve.hit(p)) {
        if (!bowl.length) { ctx.say('先加點料。'); return; }
        pour = 0.45;
        ctx.audio.whoosh();
        return;
      }
      const i = TOPS.findIndex((_, k) => { const [x, y] = spot(k); return Math.abs(p.x - x) < 65 && Math.abs(p.y - y) < 74; });
      if (i < 0) return;
      pops[i] = 1;
      if (bowl.includes(i)) { bowl = bowl.filter((k) => k !== i); ctx.audio.crumble(); } else { bowl.push(i); ctx.audio.pluck(); }
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      pops.forEach((_, i) => { pops[i] = Math.max(0, pops[i] - dt * 4); });
      if (past && (past.t += dt) > 1.6) past = null;
      if (over) return;
      if (!guest) { wait -= dt; if (wait <= 0) come(); return; }
      guest.in = Math.min(1, guest.in + dt * 3.5);
      guest.show = Math.max(0, guest.show - dt);
      guest.peek = Math.max(0, guest.peek - dt);
      if (pour) {
        pour = Math.max(0, pour - dt);
        if (!pour) {
          const ok = bowl.length === guest.want.length && bowl.every((i) => guest.want.includes(i));
          leave(ok, ok ? r.pick(guest.mode === 'new' ? ['好吃！', '我會再來'] : ['你記得！', '就是這味', '老闆真棒']) : '不是這碗啦');
        }
        return;
      }
      guest.left -= dt;
      if (guest.left <= 0) leave(false, '等太久了');
    },
    draw(g) {
      g.drawImage(ctx.img('tofu/bg.svg'), 0, 0, W, H);
      const q = guest || past;
      if (q) {
        const out = guest ? 0 : clamp(past.t * 1.6 - (past.ok ? 0.3 : 1.4)) * 420;
        g.save();
        g.beginPath();
        g.rect(0, 0, W, 330);
        g.clip();
        pic(g, ctx.img(`drink/guest-${q.face}.svg`), 150 - out - (1 - q.in) * 300, 226 + Math.sin(clock * 3) * 3 + (past && !guest && past.ok ? -Math.abs(Math.sin(past.t * 12)) * 12 : 0), 230);
        g.restore();
        if (guest && guest.in >= 1) bubble(g, guest);
        if (guest) bar(g, 60, 92, 180, 18, guest.left / guest.full, guest.left / guest.full < 0.3 ? '#E8533F' : '#6CBF4B');
      }
      TOPS.forEach((t, i) => {
        const [x, y] = spot(i);
        const on = bowl.includes(i);
        tile(g, x - 62, y - 68, 124, 146, on ? '#FFCF33' : '#FFF3D1', { r: 16, line: on ? 5 : 3, shine: false });
        pic(g, ctx.img(`tofu/t-${i + 1}.svg`), x, y - 12 - pops[i] * 6, 108);
        text(g, t.name, x, y + 58, { size: 26, fill: '#12343B', line: null });
      });
      drawBowl(g);
      serve.draw(g, { on: true, off: !guest || !bowl.length, size: 32 });
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 800, 12, 146, 46, free ? `${served} 碗` : `${served} / ${goal}`, { size: 25, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
  function bubble(g, q) {
    const list = q.show || q.peek ? (q.mode === 'new' || q.mode === 'change' || q.peek ? q.want : null) : null;
    const [x, y, w, h] = [292, 78, 480, 206];
    tile(g, x, y, w, h, '#fff', { r: 24, shine: false });
    g.fillStyle = '#fff';
    g.strokeStyle = '#12343B';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(x + 3, 170); g.lineTo(x - 34, 196); g.lineTo(x + 3, 208); g.fill(); g.stroke();
    g.fillRect(x + 1, 172, 8, 34);
    const line = (s, yy, size = 34) => text(g, s, x + w / 2, yy, { size, fill: '#12343B', line: null });
    if (list) {
      line(q.peek ? '小抄' : q.mode === 'new' ? '我要加這些，記住喔' : '以後改吃這個', y + 38, 30);
      const s = Math.min(92, 440 / list.length);
      list.forEach((i, k) => { const cx = x + w / 2 + (k - (list.length - 1) / 2) * s; pic(g, ctx.img(`tofu/t-${i + 1}.svg`), cx, y + 106, s * 0.94); text(g, TOPS[i].name, cx, y + 172, { size: 24, fill: '#12343B', line: null }); });
    } else if (q.mode === 'new' || q.mode === 'change') line('就剛剛說的那些', y + 104, 40);
    else if (q.mode === 'twist') {
      line('老樣子，今天', y + 56, 38);
      text(g, q.extra[0], x + 160, y + 136, { size: 44, fill: q.extra[0] === '不要' ? '#E8533F' : '#2F8F83', line: null });
      pic(g, ctx.img(`tofu/t-${q.extra[1] + 1}.svg`), x + 268, y + 134, 86);
      text(g, TOPS[q.extra[1]].name, x + 370, y + 136, { size: 32, fill: '#12343B', line: null });
    } else line('老闆，老樣子！', y + 104, 48);
  }
  function drawBowl(g) {
    const gone = past && !guest ? 1 : 0;
    if (gone && !past.ok) g.globalAlpha = 0.4;
    g.drawImage(ctx.img('tofu/bowl.svg'), BX - 150, BY - 98, 300, 195);
    // 豆花和料，放在碗口的橢圓裡
    const [cx, cy, rx, ry] = [BX, BY - 35, 122, 42];
    g.save();
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    g.clip();
    g.fillStyle = '#FFF9E8';
    g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
    g.fillStyle = `rgba(217,138,50,${pour ? 0.45 : 0.16})`;
    g.fillRect(cx - rx, cy + ry * 0.2, rx * 2, ry);
    bowl.forEach((i, k) => {
      const a = (k / Math.max(1, bowl.length)) * TAU - 1.2;
      const [px, py] = bowl.length === 1 ? [cx, cy] : [cx + Math.cos(a) * 62, cy + Math.sin(a) * 20];
      for (let n = 0; n < 13; n++) { const b = n * 2.4; const d = Math.sqrt(n / 13); g.fillStyle = TOPS[i].color; g.strokeStyle = 'rgba(18,52,59,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(px + Math.cos(b) * d * 40, py + Math.sin(b) * d * 17, 9, 0, TAU); g.fill(); g.stroke(); }
    });
    g.restore();
    g.globalAlpha = 1;
    if (pour) { g.strokeStyle = '#D98A32'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(BX + 40, BY - 130); g.lineTo(BX + 20, BY - 40); g.stroke(); pic(g, ctx.img('tofu/ladle.svg'), BX + 90, BY - 150, 110, { a: -0.5 }); } else pic(g, ctx.img('tofu/ladle.svg'), 900, BY + 40, 84);
  }
}
