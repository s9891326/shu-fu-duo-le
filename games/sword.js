import { Button, INK, near, pic, tile } from '../js/core/kit.js';
import { bar, Floats, plate, shadow, text } from '../js/core/hud.js';
import { clamp, lerp, ramp, W, H } from '../js/core/util.js';

const GROUND = 600;
const INKMAX = 620; // 一把劍最多畫多長
const SCALE = 0.5; // 畫的大小 → 上場的大小
const rad = Math.PI / 180;
// hp 體力、reach 攻擊距離、wind 出手前的預備、rest 出手後休息、hit 傷害、go 走路速度、armor 擋掉的傷害
const FOES = [
  { name: '白蘿蔔武士', hp: 58, reach: 190, wind: 0.85, rest: 1.1, hit: 16, go: 90, armor: 0, tip: '很普通的對手，什麼劍都可以。', w: [[0, 0], [70, -10], [140, 0]] },
  { name: '黑貓忍者', hp: 46, reach: 160, wind: 0.48, rest: 0.65, hit: 10, go: 190, armor: 0, tip: '手腳很快。太重的劍會來不及揮。', w: [[0, 0], [40, 6], [90, 0], [110, -14]] },
  { name: '棕熊力士', hp: 105, reach: 215, wind: 1.15, rest: 1.25, hit: 30, go: 70, armor: 0, tip: '打一下很痛，但是很慢。看準了再擋。', w: [[0, 0], [90, 0], [110, -34], [165, -30], [165, 30], [110, 34], [95, 6]] },
  { name: '烏龜師傅', hp: 62, reach: 165, wind: 0.8, rest: 0.95, hit: 15, go: 65, armor: 9, tip: '殼很硬，輕飄飄的劍砍不動。多畫一點墨水。', w: [[0, 0], [50, -20], [80, 20], [115, 0]] },
  { name: '白鷺鷥劍客', hp: 66, reach: 300, wind: 0.8, rest: 0.95, hit: 15, go: 100, armor: 0, tip: '槍很長，要嘛比牠長，要嘛擋下來再衝進去。', w: [[0, 0], [250, 0], [225, -14], [252, 0], [225, 14]] },
  { name: '青蛙浪人', hp: 78, reach: 200, wind: 0.6, rest: 0.8, hit: 16, go: 230, armor: 0, tip: '會突然跳過來，別被嚇到。', w: [[0, 0], [60, -18], [120, 14], [150, -6]] },
  { name: '柴犬將軍', hp: 98, reach: 230, wind: 0.72, rest: 0.8, hit: 20, go: 120, armor: 5, tip: '穿了盔甲，又不慢。劍頭畫重一點才打得痛。', w: [[0, 0], [170, 0], [180, -16], [150, -8]] },
  { name: '熊貓宗師', hp: 125, reach: 245, wind: 0.58, rest: 0.62, hit: 20, go: 150, armor: 3, tip: '預備動作很短，還會假動作。', w: [[0, 0], [190, 0]], feint: 0.35 },
];
const RUNS = [[0, 1], [1, 2], [0, 3, 2], [4, 1, 3], [5, 2, 4], [1, 5, 3, 6], [4, 2, 6, 7], [5, 3, 7, 6], [2, 4, 5, 6, 7], [0, 1, 2, 3, 4, 5, 6, 7]];
const CRAYON = ['#E8533F', '#5CC3E8', '#6CBF4B', '#F2789F', '#FF9F4A', '#B497D6'];
export const needs = () => ({ assets: ['bg', 'paper', 'hero', ...FOES.map((_, i) => `foe-${i + 1}`)].map((q) => `sword/${q}.svg`) });

const lengthOf = (pts) => pts.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0);
// 把畫的線轉成劍：起點是劍柄，最遠的地方朝前；切成一小段一小段，打中幾段就有多痛
function forge(raw) {
  const ink = lengthOf(raw);
  const [x0, y0] = raw[0];
  const tip = raw.reduce((a, b) => (Math.hypot(b[0] - x0, b[1] - y0) > Math.hypot(a[0] - x0, a[1] - y0) ? b : a));
  const a = -Math.atan2(tip[1] - y0, tip[0] - x0);
  const pts = raw.map(([x, y]) => [((x - x0) * Math.cos(a) - (y - y0) * Math.sin(a)) * SCALE, ((x - x0) * Math.sin(a) + (y - y0) * Math.cos(a)) * SCALE]);
  const bits = [];
  for (let i = 1; i < pts.length; i++) {
    const n = Math.max(1, Math.round(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / 5));
    for (let k = 1; k <= n; k++) bits.push([lerp(pts[i - 1][0], pts[i][0], k / n), lerp(pts[i - 1][1], pts[i][1], k / n)]);
  }
  const w = clamp(ink / INKMAX);
  return { raw, pts, bits, w, reach: Math.hypot(tip[0] - x0, tip[1] - y0) * SCALE, wind: 0.07 + 0.2 * w, cut: 0.15 + 0.13 * w, rest: 0.1 + 0.28 * w };
}

export default function sword(ctx) {
  const r = ctx.rand;
  const { free, level: lv } = ctx;
  const list = RUNS[lv];
  const floats = new Floats();
  const done = new Button(640, 580, 230, 72, '上場！');
  const again = new Button(410, 580, 200, 72, '擦掉重畫');
  let phase = 'draw';
  let round = 0;
  let raw = null;
  let drawing = false;
  let blade = null;
  let foe = null;
  let color = CRAYON[0];
  let clock = 0;
  let wait = 0;
  let shake = 0;
  let over = false;
  let hurt = false;
  let press = null; // 按住：走過去；點一下：揮劍
  const me = { x: 230, hp: 100, act: null, t: 0, red: 0, stun: 0 };

  function meet() {
    const k = free ? (round < 8 ? round : r.int(0, 7)) : list[round];
    const kind = FOES[k];
    const h = free ? round * 0.75 + Math.max(0, round - 8) * 1.6 : lv;
    const hp = Math.round(kind.hp * (1 + h * 0.035));
    foe = { ...kind, k, hp, max: hp, hit: kind.hit * (1 + h * 0.03), wind: kind.wind * (1 - Math.min(0.42, h * 0.018)), x: 760, mode: 'walk', t: 0, red: 0, hop: 0 };
    me.x = 230;
    me.act = null;
    me.stun = 0;
    hurt = false;
    phase = 'draw';
    press = null;
    ctx.say(`下一位是${kind.name}。${kind.tip}`);
  }
  meet();

  function swing() {
    if (phase !== 'fight' || me.act || me.stun > 0 || wait > 0) return;
    me.act = 'wind';
    me.t = 0;
    me.hits = new Set();
    me.struck = false;
  }
  const hand = (who, s) => [who.x + s * 42, GROUND - 92];
  // 劍的角度：預備往後舉，再往前劈下來
  const angle = (act, k) => (act === 'wind' ? lerp(-60, -125, k) : act === 'cut' ? lerp(-125, 32, k * k * (3 - 2 * k)) : act === 'rest' ? lerp(32, -60, k) : -60) * rad;
  const mine = () => angle(me.act, me.act ? clamp(me.t / blade[me.act]) : 0);
  function land() {
    const dmg = Math.max(2, 5 + 46 * (me.hits.size / (INKMAX * SCALE / 5)) - foe.armor);
    me.struck = true;
    foe.hp -= dmg;
    foe.red = 0.25;
    foe.x = Math.min(880, foe.x + 14 + dmg * 1.3);
    if (foe.mode === 'wind' && dmg > 9) { foe.mode = 'rest'; foe.t = foe.rest * 0.55; }
    shake = Math.min(12, dmg * 0.5);
    ctx.audio.hit({ f: 900 + (1 - blade.w) * 2200, q: 1, t: 0.12, gain: 0.6 });
    ctx.audio.thud();
    ctx.fx.spray(foe.x - 30, GROUND - 120, 8 + dmg * 0.4, { color: ['#fff', color, '#FFCF33'], speed: 320, kind: 'chip', r: 7 });
    floats.add(`${Math.round(dmg)}${dmg < 6 && foe.armor ? '　好硬！' : ''}`, foe.x, GROUND - 270, dmg > 20 ? '#FFCF33' : '#fff', 30 + dmg * 0.7);
    if (foe.hp > 0) return;
    foe.mode = 'out';
    foe.t = 0;
    wait = 1.7;
    round++;
    ctx.audio.step();
    if (!hurt) ctx.event('unscathed');
    if (free) ctx.score(round);
    else ctx.setProgress(round / list.length);
    floats.add(hurt ? '贏了！' : '毫髮無傷！', 480, 200, '#FFCF33', 64);
  }
  function strike() {
    const gap = foe.x - me.x;
    foe.mode = 'cut';
    foe.t = 0.22;
    ctx.audio.whoosh();
    if (gap > foe.reach + 20) { floats.add('閃過了', me.x, GROUND - 270, '#fff', 32); return; }
    if (me.act === 'cut') {
      foe.mode = 'stun';
      foe.t = 0.9;
      // 無限模式打久了，對手力氣大到擋住也會痛
      if (free && round > 10) me.hp = Math.max(1, me.hp - (round - 10) * 1.5);
      foe.x = Math.min(880, foe.x + 40);
      shake = 8;
      ctx.audio.hit({ f: 5200, q: 6, t: 0.35, gain: 0.7 });
      ctx.fx.sparkle((me.x + foe.x) / 2, GROUND - 130, 8, 40);
      floats.add('鏘！擋住了', (me.x + foe.x) / 2, GROUND - 290, '#5CC3E8', 44);
      return;
    }
    hurt = true;
    me.hp -= foe.hit;
    me.red = 0.3;
    me.act = null;
    me.stun = 0.3;
    me.x = Math.max(90, me.x - 50);
    shake = 10;
    ctx.audio.hurt();
    floats.add(`-${Math.round(foe.hit)}`, me.x, GROUND - 270, '#FF9A8A', 42);
    if (me.hp <= 0) { over = true; ctx.fail(free ? `敗給了${foe.name}。` : `輸給${foe.name}。${foe.tip}`); }
  }
  function brain(dt) {
    const gap = foe.x - me.x;
    foe.t -= dt;
    foe.hop = Math.max(0, foe.hop - dt * 2.4);
    if (foe.mode === 'walk') {
      foe.x = near(foe.x, me.x + foe.reach * 0.82, foe.go * dt);
      if (foe.k === 5 && gap > foe.reach + 60 && !foe.hop) foe.hop = 1;
      if (gap < foe.reach * 0.94) { foe.mode = 'wind'; foe.t = foe.wind; foe.fake = foe.feint && r() < foe.feint; }
    } else if (foe.mode === 'wind' && foe.t <= 0) {
      if (foe.fake) { foe.fake = false; foe.t = foe.wind * 0.8; floats.add('假動作', foe.x, GROUND - 270, '#fff', 28); } else strike();
    } else if ((foe.mode === 'cut' || foe.mode === 'stun') && foe.t <= 0) { foe.mode = 'rest'; foe.t = foe.rest * r.range(0.8, 1.15); } else if (foe.mode === 'rest') {
      if (gap < 150) foe.x = Math.min(880, foe.x + foe.go * 0.5 * dt);
      if (foe.t <= 0) foe.mode = 'walk';
    }
  }
  const ready = () => raw && lengthOf(raw) > 70;
  function start() {
    blade = forge(raw);
    phase = 'fight';
    wait = 0.7;
    press = null;
    ctx.audio.step();
    ctx.say('按住走過去，點一下揮劍。對手亮出驚嘆號、劈下來的瞬間揮劍，就能擋住。');
  }
  return {
    timed: true,
    keys: ['Space', 'ArrowLeft', 'ArrowRight'],
    key(c) { if (c !== 'Space') return; if (phase === 'draw') { if (ready()) start(); } else swing(); },
    down(p) {
      if (over) return;
      if (phase === 'fight') { press = { x: p.x, y: p.y, t: 0, walk: false }; return; }
      if (ready() && done.hit(p)) { start(); return; }
      if (raw && again.hit(p)) { raw = null; ctx.audio.click(); return; }
      if (p.y > 565) return;
      raw = [[p.x, p.y]];
      drawing = true;
    },
    move(p) {
      if (!p.down) return;
      if (press) { if (Math.abs(p.x - press.x) > 26) press.walk = true; press.to = p.x; return; }
      if (!drawing) return;
      const [x, y] = [clamp(p.x, 60, 900), clamp(p.y, 90, 555)];
      const last = raw.at(-1);
      const d = Math.hypot(x - last[0], y - last[1]);
      if (d < 7) return;
      const left = INKMAX - lengthOf(raw);
      const k = Math.min(1, left / d);
      if (left > 0.5) { raw.push([lerp(last[0], x, k), lerp(last[1], y, k)]); ctx.audio.loop('wipe', 0.4); }
    },
    up() {
      if (drawing) { drawing = false; if (!ready()) { raw = null; ctx.say('太短了，再畫長一點。'); } else ctx.audio.click(); return; }
      if (press && !press.walk && press.t < 0.24) swing();
      press = null;
    },
    bot() {
      if (over) return null;
      if (phase === 'draw') {
        if (!raw) {
          if (foe.k === 1) return { drag: [[200, 300], [430, 300]] };
          return { drag: [[200, 300], [470, 300], [440, 270], [500, 330], [510, 270], [470, 330], [450, 280], [520, 300]] };
        }
        return { tap: done.mid };
      }
      if (wait > 0) return { hold: [] };
      const gap = foe.x - me.x;
      if (!me.act && foe.mode === 'wind' && !foe.fake && foe.t < blade.wind + blade.cut * 0.55 && gap < foe.reach + 40) return { key: 'Space' };
      const can = gap < blade.reach + 62;
      if (!me.act && can && ['rest', 'stun'].includes(foe.mode) && foe.t > 0.1) return { key: 'Space' };
      if (!me.act && can && foe.mode === 'walk') return { key: 'Space' };
      return { hold: !can && ['rest', 'stun', 'walk', 'cut'].includes(foe.mode) ? ['ArrowRight'] : [] };
    },
    update(dt, p) {
      clock += dt;
      floats.update(dt);
      shake = Math.max(0, shake - dt * 40);
      me.red = Math.max(0, me.red - dt);
      foe.red = Math.max(0, foe.red - dt);
      if (over || phase === 'draw') return;
      if (wait > 0) {
        wait -= dt;
        if (foe.mode === 'out') foe.t += dt;
        if (me.act) { me.t += dt; if (me.t > 0.3) me.act = null; }
        if (wait <= 0 && foe.mode === 'out') {
          if (!free && round === list.length) { over = true; ctx.finish(`${list.length} 位對手全部倒下，這把劍值得裱起來。`); return; }
          me.hp = Math.min(100, me.hp + (free ? Math.max(8, 34 - round) : 40));
          color = CRAYON[round % CRAYON.length];
          raw = null;
          meet();
        }
        return;
      }
      me.stun = Math.max(0, me.stun - dt);
      if (press) { press.t += dt; if (press.t > 0.2) press.walk = true; }
      let dir = (ctx.keys.has('ArrowRight') ? 1 : 0) - (ctx.keys.has('ArrowLeft') ? 1 : 0);
      if (press?.walk && Math.abs(p.x - me.x) > 12) dir = Math.sign(p.x - me.x);
      if (!me.stun) me.x = clamp(me.x + dir * (me.act ? 90 : 260 - 70 * blade.w) * dt, 90, foe.x - 118);
      if (dir) me.step = clock;
      if (me.act) {
        me.t += dt;
        if (me.act === 'cut') {
          const a = mine();
          const [hx, hy] = hand(me, 1);
          blade.bits.forEach(([x, y], i) => {
            const X = hx + x * Math.cos(a) - y * Math.sin(a);
            const Y = hy + x * Math.sin(a) + y * Math.cos(a);
            if (Math.abs(X - foe.x) < 60 && Y > GROUND - 215 && Y < GROUND) me.hits.add(i);
          });
        }
        if (me.t >= blade[me.act]) {
          me.t = 0;
          if (me.act === 'wind') { me.act = 'cut'; ctx.audio.whoosh(); } else if (me.act === 'cut') { me.act = 'rest'; if (me.hits.size) land(); } else me.act = null;
        }
      }
      if (foe.mode !== 'out') brain(dt);
    },
    draw(g) {
      if (phase === 'draw') { paper(g); return; }
      g.save();
      if (shake) g.translate(Math.sin(clock * 90) * shake, 0);
      g.drawImage(ctx.img('sword/bg.svg'), 0, 0, W, H);
      shadow(g, me.x, GROUND, 74, 14);
      shadow(g, foe.x, GROUND, 80, 14);
      const out = foe.mode === 'out' ? clamp(foe.t * 2) : 0;
      const hop = Math.sin(foe.hop * Math.PI) * 60;
      const wind = foe.mode === 'wind' ? 1 - clamp(foe.t / foe.wind) : 0;
      if (!out) weapon(g, foe.w, ...hand(foe, -1).map((v, i) => (i ? v - hop : v)), -1, angle(foe.mode === 'wind' ? 'wind' : foe.mode === 'cut' ? 'cut' : 'none', foe.mode === 'cut' ? 1 - clamp(foe.t / 0.22) : wind), '#F4FAFA', 1);
      body(g, `sword/foe-${foe.k + 1}.svg`, foe.x + out * 60, foe.red, out * 1.4, hop, foe.mode === 'stun' ? Math.sin(clock * 20) * 0.08 : 0);
      if (foe.mode === 'wind') text(g, '！', foe.x, GROUND - 265 - hop, { size: 50 + wind * 34, fill: wind > 0.6 ? '#E8533F' : '#FFCF33' });
      if (foe.mode === 'stun') text(g, '？？', foe.x, GROUND - 260, { size: 38 });
      body(g, 'sword/hero.svg', me.x, me.red, 0, me.step === clock ? Math.abs(Math.sin(clock * 14)) * 10 : 0, me.stun ? -0.14 : 0);
      if (blade) weapon(g, blade.pts, ...hand(me, 1), 1, mine(), color, 1);
      g.restore();
      plate(g, 40, 22, 90, 40, '小雞', { size: 22 });
      bar(g, 140, 28, 250, 28, me.hp / 100, me.hp < 35 ? '#E8533F' : '#6CBF4B');
      plate(g, 740, 22, 180, 40, foe.name, { size: 22 });
      bar(g, 480, 28, 250, 28, foe.hp / foe.max, '#FF9F4A');
      plate(g, 410, 66, 140, 38, free ? `第 ${round + (foe.mode === 'out' ? 0 : 1)} 位` : `${Math.min(list.length, round + (foe.mode === 'out' ? 0 : 1))} / ${list.length}`, { size: 22, fill: '#FFCF33' });
      floats.draw(g);
    },
  };
  function body(g, name, x, red, a, up, lean) {
    g.save();
    g.translate(x, GROUND - up);
    g.rotate(a + lean);
    if (red && Math.floor(red * 24) % 2 === 0) g.globalAlpha = 0.45;
    g.drawImage(ctx.img(name), -100, -232, 200, 240);
    g.restore();
  }
  function weapon(g, pts, x, y, flip, a, fill, s) {
    g.save();
    g.translate(x, y);
    g.scale(flip * s, s);
    g.rotate(a);
    line(g, pts, fill);
    g.restore();
  }
  function line(g, pts, fill, w = 1) {
    g.lineCap = g.lineJoin = 'round';
    for (const [c, k] of [[INK, 19], [fill, 11]]) {
      g.strokeStyle = c;
      g.lineWidth = k * w;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
  }
  function paper(g) {
    g.drawImage(ctx.img('sword/paper.svg'), 0, 0, W, H);
    text(g, raw ? '這就是你的劍' : '一筆畫一把劍，從劍柄開始畫', 420, 92, { size: 34, fill: INK, line: null });
    const f = ctx.img(`sword/foe-${foe.k + 1}.svg`);
    pic(g, f, 806, 196, 150);
    text(g, foe.name, 806, 312, { size: 25, fill: INK, line: null });
    if (!raw) {
      g.setLineDash([12, 12]);
      g.strokeStyle = 'rgba(18,52,59,.3)';
      g.lineWidth = 6;
      g.beginPath(); g.moveTo(180, 340); g.quadraticCurveTo(370, 290, 560, 340); g.stroke();
      g.setLineDash([]);
      g.beginPath(); g.arc(180, 340, 14, 0, 7); g.stroke();
      text(g, '長的打得遠，墨水多的打得痛，短的揮得快', 400, 470, { size: 25, fill: 'rgba(18,52,59,.65)', line: null });
    } else {
      line(g, raw, color, 1.7);
      g.fillStyle = '#8A5A33';
      g.beginPath(); g.arc(...raw[0], 17, 0, 7); g.fill();
      g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
      const b = forge(raw.length > 1 ? raw : [raw[0], [raw[0][0] + 1, raw[0][1]]]);
      [['距離', b.reach / (INKMAX * SCALE), '#5CC3E8'], ['力道', b.w, '#E8533F'], ['速度', 1 - b.w * 0.85, '#6CBF4B']].forEach(([name, k, c], i) => {
        text(g, name, 120, 578 + i * 32, { size: 23, fill: INK, line: null });
        bar(g, 156, 568 + i * 32, 210, 20, k, c);
      });
      again.draw(g);
      done.draw(g, { on: true, off: !ready() || drawing });
    }
    tile(g, 64, 128, 26, 400, '#fff', { r: 13, shine: false });
    const left = 1 - (raw ? lengthOf(raw) : 0) / INKMAX;
    if (left > 0.02) { g.fillStyle = INK; g.beginPath(); g.roundRect(68, 132 + 392 * (1 - left), 18, 392 * left, 9); g.fill(); }
    text(g, '墨水', 78, 548, { size: 21, fill: INK, line: null });
  }
}
