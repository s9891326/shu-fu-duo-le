import { Button, INK, pic, tile } from '../js/core/kit.js';
import { Floats, hearts, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, W, H } from '../js/core/util.js';

const LIVES = 4;
const [X, Y] = [380, 392]; // 郵戳落下的地方
const [GREAT, OK] = [13, 36];
const PETS = { cat: [240, 0], bento: [240, 6], tea: [120, -30] };
export const needs = () => ({ assets: ['bg', 'mail-1', 'mail-2', 'mail-3', 's-1', 's-2', 's-3', 's-4', 'bad', 'cat', 'bento', 'tea', 'stamper', 'mark', 'hook'].map((q) => `post/${q}.svg`) });

export default function post(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const goal = free ? Infinity : rampInt(lv, 12, 42);
  const floats = new Floats();
  const stampIt = new Button(60, 596, 400, 96, '蓋章');
  const toss = new Button(500, 596, 400, 96, '退件');
  let belt = [];
  let lives = LIVES;
  let score = 0;
  let made = 0;
  let row = 0;
  let clock = 0;
  let roll = 0;
  let press = 0;
  let punch = 0;
  let over = false;
  let stop = 0;
  let mood = 3;
  const hard = () => (free ? Math.min(14, score / 7) : lv);
  const flawed = free || lv >= 1;
  ctx.say(`郵票滑到郵戳正下方就蓋下去。${flawed ? '沒貼郵票或蓋過的舊郵票要退件，' : ''}貓咪跟便當都別碰。`);

  function more() {
    const h = hard();
    const last = belt.at(-1);
    const x = last ? last.x + last.w / 2 + r.range(60, 150) + 140 : W + 180;
    if (x > W + 700) return;
    if (made > 1 && h >= 0.5 && last?.kind === 'mail' && r() < 0.2) {
      const kind = r.pick(['cat', 'bento', 'tea']);
      belt.push({ kind, w: PETS[kind][0], x: x + PETS[kind][0] / 2 - 140, dy: PETS[kind][1] });
      return;
    }
    const bad = flawed && made > 1 && r() < Math.min(0.3, 0.12 + h * 0.018);
    const flip = h >= 2 && r() < 0.35;
    const spots = bad && r() < 0.5 ? [] : [[88, -36]];
    if (!bad && h >= 4 && r() < Math.min(0.4, h * 0.04)) spots.push([4, -36]);
    belt.push({ kind: 'mail', w: 280, x, dy: 0, art: r.int(1, 3), flip, bad, a: r.range(-0.05, 0.05), marks: [], spots: spots.map(([sx, sy]) => ({ x: flip ? -sx : sx, y: flip ? -sy : sy, art: r.int(1, 4), hit: false })) });
    made++;
  }
  function lose(words, q) {
    lives--;
    row = 0;
    ctx.audio.hurt();
    floats.add(words, 480, 230, '#FF9A8A', 42);
    if (q) q.bye = true;
    if (!lives) { over = true; ctx.fail(free ? '局長請你明天不用來了。' : `處理了 ${score} 封，還差 ${goal - score} 封。`); }
  }
  function good(q) {
    q.bye = true;
    score++;
    if (free) ctx.score(score);
    else ctx.setProgress(score / goal);
    if (score >= goal) { over = true; ctx.finish('今天的信全部寄出去了，準時下班！'); }
  }
  const under = (reach) => belt.filter((q) => !q.fly && Math.abs(q.x - X) < q.w / 2 + reach).sort((a, b) => Math.abs(a.x - X) - Math.abs(b.x - X))[0];
  function stamp() {
    if (over || press > 0.35) return;
    press = 1;
    ctx.audio.thud();
    ctx.audio.hit({ f: 700, q: 0.8, t: 0.09, gain: 0.7 });
    const q = under(-6);
    if (!q) { row = 0; floats.add('蓋空了', X, 280, '#fff', 30); return; }
    if (q.kind !== 'mail') { q.mark = X - q.x; lose({ cat: '喵！蓋到貓了', bento: '便當被蓋扁了', tea: '珍奶爆開了' }[q.kind], q); return; }
    q.marks.push([X - q.x, q.spots[0]?.y ?? 0]);
    if (q.bye) return;
    if (q.bad) { lose(q.spots.length ? '那是用過的郵票' : '這封沒貼郵票', q); return; }
    const s = q.spots.filter((k) => !k.hit).sort((a, b) => Math.abs(q.x + a.x - X) - Math.abs(q.x + b.x - X))[0];
    const off = s ? Math.abs(q.x + s.x - X) : 99;
    if (off > OK) { lose('蓋歪了', q); return; }
    s.hit = true;
    q.marks.at(-1)[1] = s.y;
    const top = off < GREAT;
    row = top ? row + 1 : 0;
    if (row === 10) ctx.event('postal');
    ctx.fx.sparkle(X, Y + s.y, top ? 6 : 2, 50);
    floats.add(top ? (row > 1 ? `完美 ×${row}` : '完美！') : '可以', X, 250, top ? '#FFCF33' : '#fff', top ? 42 : 30);
    if (top) ctx.audio.coin(Math.min(12, row));
    if (q.spots.every((k) => k.hit)) good(q);
  }
  function reject() {
    if (over || punch > 0.35) return;
    punch = 1;
    ctx.audio.whoosh();
    const q = under(20);
    if (!q || q.bye) return;
    q.fly = 0.01;
    ctx.audio.pop();
    if (q.kind !== 'mail') { lose(q.kind === 'cat' ? '不可以打貓！' : '那是同事的午餐！', q); return; }
    if (!q.bad) { lose('這封是好的', q); return; }
    floats.add('退件！', X, 250, '#5CC3E8', 38);
    good(q);
  }
  return {
    timed: true,
    keys: ['Space', 'Enter'],
    key(c) { if (c === 'Space') stamp(); else reject(); },
    down(p) { if (p.y > 580 && p.x > 480) reject(); else stamp(); },
    bot() {
      if (over) return null;
      for (const q of belt) {
        if (q.kind !== 'mail' || q.bye || q.fly) continue;
        if (q.bad) { if (Math.abs(q.x - X) < 60) return { key: 'Enter' }; } else if (press < 0.3 && q.spots.some((s) => !s.hit && Math.abs(q.x + s.x - X) < 9)) return { key: 'Space' };
      }
      return null;
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      press = Math.max(0, press - dt * 5);
      punch = Math.max(0, punch - dt * 4);
      if (over) return;
      for (let i = 0; i < 4; i++) more();
      const h = hard();
      let v = ramp(Math.min(9, h), 190, 385) + Math.max(0, h - 9) * 22;
      if (h >= 3) v *= 1 + 0.28 * Math.sin(clock * 1.3);
      // 輸送帶卡一下再衝出去
      if (h >= 5) { mood -= dt; if (mood < 0) { stop = 0.45; mood = r.range(2.5, 5); ctx.audio.chip(); } }
      if (stop > 0) { stop -= dt; v *= stop > 0.12 ? 0.12 : 1.4; }
      roll += v * dt;
      for (const q of belt) {
        q.x -= v * dt;
        if (q.fly) { q.fly += dt; continue; }
        if (q.kind !== 'mail' || q.bye) continue;
        const end = q.bad ? q.x + 150 : Math.min(...q.spots.filter((s) => !s.hit).map((s) => q.x + s.x)) + OK + 4;
        if (end < X) { lose(q.bad ? '有問題的信混過去了' : '漏蓋了', q); if (over) return; }
      }
      belt = belt.filter((q) => q.x > -200 && !(q.fly > 1.2));
    },
    draw(g) {
      g.drawImage(ctx.img('post/bg.svg'), 0, 0, W, H);
      // 輸送帶
      tile(g, -20, Y - 112, W + 40, 224, '#5B6B73', { r: 8, line: 7, shine: false });
      g.fillStyle = 'rgba(255,255,255,.09)';
      for (let x = -(roll % 70); x < W; x += 70) g.fillRect(x, Y - 108, 10, 216);
      tile(g, -20, Y + 104, W + 40, 30, '#FFCF33', { r: 4, line: 6, shine: false });
      g.fillStyle = INK;
      for (let x = -(roll % 60) - 60; x < W; x += 60) { g.beginPath(); g.moveTo(x, Y + 131); g.lineTo(x + 18, Y + 107); g.lineTo(x + 38, Y + 107); g.lineTo(x + 20, Y + 131); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.2)';
      g.fillRect(X - OK, Y - 108, OK * 2, 212);
      g.fillStyle = 'rgba(255,207,51,.55)';
      g.fillRect(X - 3, Y - 108, 6, 212);
      for (const q of belt) {
        if (q.x > W + 200) continue;
        g.save();
        g.translate(q.x, Y + q.dy);
        if (q.fly) { g.translate(q.fly * 500, -q.fly * 700 + q.fly * q.fly * 500); g.rotate(q.fly * 9); }
        if (q.kind === 'mail') {
          g.rotate(q.a);
          pic(g, ctx.img(`post/mail-${q.art}.svg`), 0, 0, 280, { a: q.flip ? Math.PI : 0 });
          for (const s of q.spots) pic(g, ctx.img(q.bad ? 'post/bad.svg' : `post/s-${s.art}.svg`), s.x, s.y, 62, { a: q.flip ? Math.PI : 0 });
          for (const [mx, my] of q.marks) pic(g, ctx.img('post/mark.svg'), mx, my, 82, { a: 0.2 });
        } else {
          pic(g, ctx.img(`post/${q.kind}.svg`), 0, q.kind === 'cat' ? Math.sin(clock * 3) * 2 : 0, q.w);
          if (q.mark !== undefined) pic(g, ctx.img('post/mark.svg'), q.mark, 0, 82);
        }
        g.restore();
      }
      const k = Math.sin(clamp(press) * Math.PI) ** 0.6;
      pic(g, ctx.img('post/stamper.svg'), X, 118 + (Y - 250) * k, 120);
      if (punch > 0) pic(g, ctx.img('post/hook.svg'), X + 420 - Math.sin(punch * Math.PI) * 330, Y - 20, 240);
      stampIt.draw(g, { fill: '#FF9A8A', size: 42 });
      toss.draw(g, { fill: '#9FDDF2', size: 42 });
      if (!ctx.narrow) { text(g, '空白鍵', 400, 672, { size: 20, fill: INK, line: null }); text(g, 'Enter', 842, 672, { size: 20, fill: INK, line: null }); }
      hearts(g, 40, 34, lives, LIVES);
      plate(g, 740, 14, 190, 46, free ? `${score} 封` : `${score} / ${goal} 封`, { size: 26, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
}
