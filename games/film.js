import { INK, pic } from '../js/core/kit.js';
import { Floats, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const [SX, SY, SW, SH] = [290, 50, 380, 620]; // 螢幕
const [MX, MY] = [SX + SW / 2, SY + SH / 2];
const CARD = 62; // 刮卡半寬
const STEPS = [{ icon: 'film/dust', label: '黏灰塵' }, { icon: 'film/phone-1', label: '對準' }, { icon: 'film/card', label: '推氣泡' }];
export const needs = () => ({ assets: ['bg', 'phone-1', 'phone-2', 'phone-3', 'card', 'tape', 'dust'].map((q) => `film/${q}.svg`) });

export default function film(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const phones = 1 + (lv >= 3) + (lv >= 7);
  const slack = ramp(lv, 15, 7); // 可以歪多少
  const rush = ramp(lv, 1500, 760); // 推太快氣泡會裂開
  const slip = ramp(lv, 0.05, 0.3);
  const floats = new Floats();
  const first = r.int(0, 2);
  let n = 0;
  let phase = 0;
  let dust = [];
  let bubbles = [];
  let sheet = null;
  let area = 1;
  let split = 0;
  let hand = null;
  let way = [0, -1];
  let ran = 0;
  let v = 0;
  let clock = 0;
  let wait = 0;
  let over = false;
  ctx.setSteps(STEPS);

  function fresh() {
    phase = 0;
    hand = null;
    dust = Array.from({ length: rampInt(lv, 6, 20) }, () => ({ x: r.range(SX + 26, SX + SW - 26), y: r.range(SY + 30, SY + SH - 30), a: r.range(0, 6), s: r.range(0.6, 1.15) * ramp(lv, 1, 0.72) }));
    sheet = { x: MX + r.pick([-1, 1]) * r.range(80, 170), y: MY + r.range(-40, 40), a: r.pick([-1, 1]) * ramp(lv, 0.08, 0.3) };
    ctx.setStep(0);
    ctx.say('先用膠帶把螢幕上的灰塵黏乾淨，按住滑過去就好。');
  }
  fresh();
  const size = (list) => list.reduce((s, b) => s + b.r * b.r, 0);
  function corner(i, s = sheet) {
    const [x, y] = [(i % 2 ? 1 : -1) * SW * 0.5, (i < 2 ? -1 : 1) * SH * 0.5];
    return [s.x + x * Math.cos(s.a) - y * Math.sin(s.a), s.y + x * Math.sin(s.a) + y * Math.cos(s.a)];
  }
  const level = { x: MX, y: MY, a: 0 };
  const miss = () => Math.max(...[0, 1, 2, 3].map((i) => { const [a, b] = [corner(i), corner(i, level)]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }));
  function lay() {
    phase = 2;
    hand = null;
    Object.assign(sheet, level);
    bubbles = [];
    const want = rampInt(lv, 7, 19);
    for (let i = 0; i < 400 && bubbles.length < want; i++) {
      const q = { r: r.range(15, ramp(lv, 34, 44)), x: r.range(SX + 60, SX + SW - 60), y: r.range(SY + 60, SY + SH - 60), k: r() * 9 };
      if (!bubbles.some((b) => Math.hypot(b.x - q.x, b.y - q.y) < b.r + q.r + 8)) bubbles.push(q);
    }
    area = size(bubbles);
    ctx.setStep(2);
    ctx.audio.whoosh();
    ctx.audio.step();
    ctx.say('按住刮卡，把氣泡一路推到螢幕外面。推太快會裂成兩顆。');
  }
  function push(dx, dy) {
    const d = Math.hypot(dx, dy);
    if (d < 0.5) return;
    const k = Math.min(1, d / 26);
    way = [way[0] + (dx / d - way[0]) * k, way[1] + (dy / d - way[1]) * k];
    const w = Math.hypot(...way) || 1;
    way = [way[0] / w, way[1] / w];
    ran += d;
    const [ux, uy] = way;
    for (const b of [...bubbles]) {
      const [ox, oy] = [b.x - hand.x, b.y - hand.y];
      const ahead = ox * ux + oy * uy;
      const side = -ox * uy + oy * ux;
      if (Math.abs(side) > CARD + b.r * 0.5 || ahead < -d - 12 || ahead > b.r + 8) continue;
      const go = b.r + 8 - ahead;
      const drift = Math.sign(side) * Math.min(go, d) * slip * clamp(Math.abs(side) / CARD);
      b.x += ux * go - uy * drift;
      b.y += uy * go + ux * drift;
      b.wet = 0.2;
      if (v > rush && b.r > 15 && split <= 0) {
        split = 0.35;
        const small = b.r * 0.72;
        b.r = small;
        const s = small + 6;
        bubbles.push({ x: b.x - uy * s, y: b.y + ux * s, r: small, k: b.k + 2 });
        b.x += uy * s;
        b.y -= ux * s;
        ctx.audio.chip();
        floats.add('太快，裂成兩顆了', clamp(b.x, 220, 740), b.y - 30, '#FF9A8A', 30);
      }
    }
    // 碰在一起就黏成一顆大的
    for (let i = 0; i < bubbles.length; i++) for (let j = i + 1; j < bubbles.length; j++) {
      const [a, b] = [bubbles[i], bubbles[j]];
      if (Math.hypot(a.x - b.x, a.y - b.y) > (a.r + b.r) * 0.72 || a.r * a.r + b.r * b.r > 3000) continue;
      const m = a.r * a.r + b.r * b.r;
      a.x = (a.x * a.r * a.r + b.x * b.r * b.r) / m;
      a.y = (a.y * a.r * a.r + b.y * b.r * b.r) / m;
      a.r = Math.sqrt(m);
      bubbles.splice(j--, 1);
      ctx.audio.pluck();
    }
    const out = bubbles.filter((b) => b.x < SX + 6 || b.x > SX + SW - 6 || b.y < SY + 6 || b.y > SY + SH - 6);
    if (out.length > 2) ctx.event('sweep');
    for (const b of out) { ctx.audio.pop(); ctx.fx.add({ x: b.x, y: b.y, r: b.r, life: 0.35, kind: 'ring', color: '#fff' }); ctx.fx.sparkle(b.x, b.y, 2, 20); }
    if (out.length) bubbles = bubbles.filter((b) => !out.includes(b));
    if (!bubbles.length) next();
  }
  function next() {
    n++;
    hand = null;
    ctx.fx.sparkle(MX, MY, 16, 220);
    if (n >= phones) { over = true; ctx.finish('一顆氣泡都沒有，跟沒貼一樣透。'); return; }
    ctx.audio.step();
    floats.add('下一支！', 480, 340, '#FFCF33', 50);
    wait = 1.1;
  }
  return {
    hint() {
      if (phase === 0 && dust[0]) ctx.fx.sparkle(dust[0].x, dust[0].y, 6, 20);
      else if (phase === 1) ctx.say('抓著保護貼的角落拖，可以順便轉正；抓中間就只會平移。');
      else if (bubbles[0]) { const b = bubbles[0]; ctx.fx.sparkle(b.x, b.y, 6, 30); ctx.say('從氣泡後面往最近的邊推。'); }
    },
    down(p) {
      if (over || wait > 0) return;
      hand = p;
      if (phase === 0) wipe(p);
      if (phase === 2) way = [0, 0];
    },
    move(p) {
      if (!hand || !p.down || over) return;
      if (phase === 0) wipe(p);
      else if (phase === 1) {
        const [rx, ry] = [p.x - p.dx - sheet.x, p.y - p.dy - sheet.y];
        const da = (rx * p.dy - ry * p.dx) / (rx * rx + ry * ry + 14000);
        sheet.a = clamp(sheet.a + da, -0.6, 0.6);
        const [c, s] = [Math.cos(da), Math.sin(da)];
        sheet.x = p.x - (rx * c - ry * s);
        sheet.y = p.y - (rx * s + ry * c);
      } else push(p.dx, p.dy);
    },
    up() {
      if (phase === 1 && hand && !over) {
        const m = miss();
        if (m < slack) lay();
        else if (m < 60) { floats.add('還有一點歪', 480, 340, '#fff', 38); ctx.audio.thud(); }
      }
      hand = null;
    },
    bot() {
      if (over || wait > 0) return null;
      if (phase === 0) { const q = dust[0]; return q ? { tap: [q.x, q.y] } : null; }
      if (phase === 1) {
        const far = [0, 1, 2, 3].map((i) => [corner(i), corner(i, level)]).sort((a, b) => Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]) - Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]))[0];
        return { drag: far, n: 6 };
      }
      const edge = (b) => [[b.x - SX, -1, 0], [SX + SW - b.x, 1, 0], [b.y - SY, 0, -1], [SY + SH - b.y, 0, 1]].sort((p, q) => p[0] - q[0])[0];
      const b = [...bubbles].sort((p, q) => edge(p)[0] - edge(q)[0])[0];
      if (!b) return null;
      const [d, x, y] = edge(b);
      const from = [b.x - x * (b.r + 22), b.y - y * (b.r + 22)];
      const far = d + b.r + 30;
      return { drag: [from, [from[0] + x * far, from[1] + y * far]], n: Math.ceil((far / (rush * 0.7)) * 60) };
    },
    update(dt) {
      clock += dt;
      floats.update(dt);
      split = Math.max(0, split - dt);
      v += (ran / Math.max(dt, 0.004) - v) * 0.35;
      ran = 0;
      if (over) return;
      if (wait > 0) { wait -= dt; if (wait <= 0) fresh(); return; }
      if (phase === 2 && hand) ctx.audio.loop('wipe', clamp(v / 900) * 0.6);
      for (const b of bubbles) b.wet = Math.max(0, (b.wet || 0) - dt);
      const part = phase === 0 ? 0.1 : phase === 1 ? 0.25 : 0.3 + 0.7 * (1 - size(bubbles) / area);
      ctx.setProgress((n + part) / phones);
    },
    draw(g) {
      g.drawImage(ctx.img('film/bg.svg'), 0, 0, W, H);
      g.fillStyle = 'rgba(18,52,59,.25)';
      g.beginPath(); g.roundRect(284, 46, 410, 652, 60); g.fill();
      pic(g, ctx.img(`film/phone-${((first + Math.min(n, phones - 1)) % 3) + 1}.svg`), MX, MY, 420);
      for (const q of dust) pic(g, ctx.img('film/dust.svg'), q.x, q.y, 40 * q.s, { a: q.a });
      if (phase > 0) {
        g.save();
        g.translate(sheet.x, sheet.y);
        g.rotate(sheet.a);
        g.beginPath(); g.roundRect(-SW / 2, -SH / 2, SW, SH, 44);
        g.fillStyle = phase === 1 ? 'rgba(170,222,242,.42)' : 'rgba(190,230,245,.12)';
        g.fill();
        g.lineWidth = phase === 1 ? 6 : 3;
        g.strokeStyle = phase === 1 ? (miss() < slack ? '#6CBF4B' : '#fff') : 'rgba(255,255,255,.75)';
        g.stroke();
        g.clip();
        g.fillStyle = 'rgba(255,255,255,.2)';
        g.beginPath(); g.moveTo(-190, 60); g.lineTo(40, -310); g.lineTo(120, -310); g.lineTo(-190, 200); g.fill();
        g.restore();
      }
      if (phase === 2) for (const b of bubbles) {
        const k = 1 + Math.sin(clock * 3 + b.k) * 0.03 + b.wet * 0.4;
        g.beginPath(); g.ellipse(b.x, b.y, b.r * k, b.r / k, 0, 0, TAU);
        g.fillStyle = 'rgba(255,255,255,.4)'; g.fill();
        g.strokeStyle = 'rgba(18,52,59,.65)'; g.lineWidth = 5; g.stroke();
        g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.24, b.r * 0.14, -0.6, 0, TAU); g.fill();
      }
      if (hand && phase === 0) pic(g, ctx.img('film/tape.svg'), hand.x, hand.y, 90);
      if (phase === 2) {
        const at = hand || { x: 810, y: 600 };
        pic(g, ctx.img('film/card.svg'), at.x - way[0] * 34, at.y - way[1] * 34, CARD * 2 + 20, { a: way[0] || way[1] ? Math.atan2(way[1], way[0]) - Math.PI / 2 : -0.3 });
        plate(g, 716, 24, 220, 52, `氣泡 ${bubbles.length} 顆`, { size: 28, fill: '#FFCF33' });
        if (hand && v > rush * 0.75) text(g, '慢一點', at.x, Math.max(60, at.y - 90), { size: 30, fill: '#FF9A8A' });
      }
      if (phase === 0) plate(g, 716, 24, 220, 52, `灰塵 ${dust.length} 點`, { size: 28, fill: '#FFCF33' });
      if (phase === 1) plate(g, 716, 24, 220, 52, miss() < slack ? '放手！' : `歪 ${Math.round(miss())} 點`, { size: 28, fill: miss() < slack ? '#B9E08A' : '#fff', color: INK });
      if (phones > 1) plate(g, 24, 24, 200, 52, `第 ${Math.min(phones, n + 1)} / ${phones} 支`, { size: 28 });
      floats.draw(g);
    },
  };
  function wipe(p) {
    const got = dust.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < ctx.brush(27));
    if (!got.length) return;
    dust = dust.filter((q) => !got.includes(q));
    ctx.audio.pop();
    ctx.fx.sparkle(p.x, p.y, 2, 18);
    if (!dust.length) { phase = 1; hand = null; ctx.setStep(1); ctx.audio.step(); ctx.say('把保護貼拖到螢幕上，抓角落可以轉正。邊框變綠就放手。'); }
  }
}
