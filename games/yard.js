import { Scene } from '../js/core/scene.js';
import { Floats, bar, plate, text } from '../js/core/hud.js';
import { clamp, ramp, rampInt, TAU, W, H } from '../js/core/util.js';

const GROUND = 620;
const G = 900;
const STEP = 1 / 120;
const ME = { x: 150, y: 520 };
const FOE = { x: 810, y: 520 };
const BTN = [{ id: 'big', label: '大罐頭' }, { id: 'twice', label: '丟兩次' }, { id: 'heal', label: '吃點心' }];

export const needs = () => ({ assets: ['bg', 'cat', 'cat-hurt', 'dog', 'dog-hurt', 'can', 'bone'].map((n) => `yard/${n}.svg`) });

export default function yard(ctx) {
  const r = ctx.rand;
  const lv = ctx.level;
  const wall = ramp(lv, 150, 330);
  const ANGLE = (ramp(lv, 58, 66) * Math.PI) / 180; // 牆愈高丟得愈高
  const gust = lv < 2 ? 0 : ramp(lv, 60, 260);
  const cat = { ...ME, max: 7, hp: 7, hurt: 0, swing: 0 };
  const dog = { ...FOE, max: rampInt(lv, 4, 7), hp: rampInt(lv, 4, 7), hurt: 0, swing: 0 };
  const left = { big: 1, twice: 1, heal: 1 };
  const floats = new Floats();
  let wind = 0;
  let turn = 'me'; // me → fly → foe → fly → me
  let power = 0;
  let charging = 0;
  let mark = null; // 上一次的力道
  let extra = 0;
  let big = false;
  let shot = null;
  let wait = 0;
  let miss = ramp(lv, 0.22, 0.12);
  let clock = 0;
  let over = false;
  const trail = [];
  const scene = new Scene(ctx, paint);
  const speedOf = (k) => 430 + k * 850;
  const tip = gust ? '按住蓄力，放開就丟。看一下風往哪邊吹。' : '按住蓄力，放開就丟過牆去。空白鍵也可以。';
  ctx.say(tip);
  // 風太大會怎麼丟都丟不到，所以兩邊都丟得到才算數
  const blow = () => {
    for (let n = 0; n < 20; n++) {
      wind = gust ? Math.round(r.range(-gust, gust) / 20) * 20 : 0;
      if (aims(cat, 1).length > 6 && aims(dog, -1).length > 6) return;
    }
    wind = 0;
  };
  blow();

  function throwIt(from, dir, v, size) {
    shot = { x: from.x + dir * 34, y: from.y - 60, vx: Math.cos(ANGLE) * v * dir, vy: -Math.sin(ANGLE) * v, size, dir, a: 0, to: dir > 0 ? dog : cat };
    from.swing = 1;
    trail.length = 0;
    ctx.audio.whoosh();
  }
  // 走一小步；回傳 'wall'、'ground'、'hit' 或 null
  function fly(s) {
    s.vx += wind * STEP;
    s.vy += G * STEP;
    s.x += s.vx * STEP;
    s.y += s.vy * STEP;
    const rad = 20 * s.size;
    if (Math.abs(s.x - 480) < 20 + rad && s.y > GROUND - wall - rad) return 'wall';
    if (Math.hypot((s.x - s.to.x) / 58, (s.y - s.to.y) / 82) < 1 + (rad - 20) / 70) return 'hit';
    if (s.y > GROUND - rad) return 'ground';
    return null;
  }
  // 找出丟得最準的力道（電腦和自動測試用）
  function solve(from, dir, size = 1) {
    const good = aims(from, dir, size);
    return good.length ? good[good.length >> 1] : 0.6;
  }
  function aims(from, dir, size = 1) {
    const to = dir > 0 ? dog : cat;
    const good = [];
    for (let k = 0; k <= 1; k += 0.01) {
      const v = speedOf(k);
      const s = { x: from.x + dir * 34, y: from.y - 60, vx: Math.cos(ANGLE) * v * dir, vy: -Math.sin(ANGLE) * v, size, to };
      let end = null;
      while (!end) end = fly(s);
      if (end === 'hit') good.push(k);
    }
    return good;
  }

  function finishTurn() {
    if (dog.hp <= 0) {
      over = true;
      ctx.setProgress(1);
      ctx.finish('贏了！後院是你的。');
    } else if (cat.hp <= 0) {
      over = true;
      ctx.fail(`對面還剩 ${dog.hp} 顆血，再丟準一點。`);
    } else if (turn === 'fly-me') {
      if (extra) { extra--; turn = 'me'; ctx.say('再丟一次。'); return; }
      turn = 'foe';
      wait = 1.1;
      ctx.say('換對面丟了。');
    } else {
      blow();
      turn = 'me';
      ctx.say(tip);
    }
  }
  function land(end) {
    const s = shot;
    shot = null;
    if (end === 'hit') {
      const head = s.y < s.to.y - 34;
      const pain = (head ? 2 : 1) * (s.size > 1 ? 2 : 1);
      s.to.hp = Math.max(0, s.to.hp - pain);
      s.to.hurt = 1.1;
      ctx.audio.boom();
      ctx.audio.hurt();
      ctx.fx.spray(s.x, s.y, 22, { color: ['#FFCF33', '#fff', '#E8533F'], speed: 340, r: 7 });
      ctx.fx.add({ x: s.x, y: s.y, r: 60, life: 0.4, kind: 'ring', color: '#fff' });
      floats.add(head ? `正中頭！-${pain}` : `-${pain}`, s.to.x, s.to.y - 130, '#E8533F', 44);
      if (s.to === dog) ctx.setProgress(1 - dog.hp / dog.max);
      if (s.dir < 0) miss *= 1.15;
    } else {
      ctx.audio.thud();
      ctx.fx.spray(s.x, s.y, 10, { color: end === 'wall' ? ['#E8B77D', '#C98B4E'] : ['#6CBF4B', '#1F7A55'], speed: 180, kind: 'chip', r: 7 });
      if (s.dir < 0) miss *= 0.86; // 對面沒丟中會修正
    }
    wait = 0.9;
  }

  const spot = (i) => [24 + i * 126, 650, 116, 50];
  function start() { if (turn === 'me' && !over) { charging = 0.0001; power = 0; } }
  function release() {
    if (!charging) return;
    charging = 0;
    mark = power;
    turn = 'fly-me';
    throwIt(cat, 1, speedOf(power), big ? 1.8 : 1);
    big = false;
  }

  return {
    get state() { return { turn, power, charging, over, best: () => solve(cat, 1, big ? 1.8 : 1) }; },
    css: 'pointer',
    keys: ['Space'],
    key: start,
    keyUp: release,
    hint() { if (turn === 'me') { mark = solve(cat, 1, big ? 1.8 : 1); ctx.say('力道放到白線附近試試看。'); } },
    down(p) {
      if (turn !== 'me' || over) return;
      const i = BTN.findIndex((_, k) => { const [x, y, w, h] = spot(k); return p.x > x && p.x < x + w && p.y > y && p.y < y + h; });
      if (i < 0) { start(); return; }
      const { id } = BTN[i];
      if (!left[id]) return;
      left[id] = 0;
      ctx.audio.coin();
      if (id === 'big') { big = true; ctx.say('下一顆是大罐頭，打中扣兩倍。'); }
      if (id === 'twice') { extra = 1; ctx.say('這一輪可以丟兩次。'); }
      if (id === 'heal') { cat.hp = Math.min(cat.max, cat.hp + 2); floats.add('+2', cat.x, cat.y - 130, '#6CBF4B', 44); }
    },
    up: release,
    update(dt) {
      clock += dt;
      floats.update(dt);
      for (const c of [cat, dog]) { c.hurt = Math.max(0, c.hurt - dt); c.swing = Math.max(0, c.swing - dt * 3); }
      if (over) return;
      if (charging) {
        const before = charging;
        charging += dt / 1.5;
        const t = charging % 2;
        power = t < 1 ? t : 2 - t;
        if (Math.floor(before * 10) !== Math.floor(charging * 10)) ctx.audio.tone({ f: 240 + power * 500, t: 0.04, gain: 0.12, type: 'triangle' });
      }
      if (shot) {
        for (let n = Math.round(dt / STEP); n > 0 && shot; n--) {
          const end = fly(shot);
          if (end) land(end);
        }
        if (shot) { shot.a += dt * 9; trail.push([shot.x, shot.y]); }
      } else if (wait > 0) {
        wait -= dt;
        if (wait > 0) return;
        if (turn === 'foe') {
          const k = solve(dog, -1);
          turn = 'fly-foe';
          throwIt(dog, -1, speedOf(clamp(k + (r() + r() - 1) * miss * 1.6)), 1);
        } else if (turn.startsWith('fly')) finishTurn();
      }
    },
    draw(g) {
      scene.draw(g);
      pet(g, cat, 'cat', charging ? -power * 0.25 : 0);
      pet(g, dog, 'dog', 0);
      g.fillStyle = 'rgba(255,255,255,.75)';
      trail.forEach(([x, y], i) => { if (i % 3 === 0) { g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fill(); } });
      if (shot) {
        const s = 48 * shot.size;
        g.save();
        g.translate(shot.x, shot.y);
        g.rotate(shot.a);
        g.drawImage(ctx.img(shot.dir > 0 ? 'yard/can.svg' : 'yard/bone.svg'), -s / 2, -s / 2, s, s);
        g.restore();
        if (shot.y < -10) text(g, '▲', clamp(shot.x, 20, 940), 100, { size: 30 });
      }
      bar(g, 24, 20, 300, 30, cat.hp / cat.max, '#E8533F');
      bar(g, 636, 20, 300, 30, dog.hp / dog.max, '#E8533F');
      text(g, `${cat.hp}`, 46, 36, { size: 24 });
      text(g, `${dog.hp}`, 658, 36, { size: 24 });
      // 風
      plate(g, 390, 14, 180, 46, wind ? `風 ${wind > 0 ? '→' : '←'} ${Math.abs(wind) / 20}` : '沒有風', { size: 24 });
      if (turn === 'me' && !over) {
        bar(g, 40, 350, 230, 28, power * (charging ? 1 : 0), power > 0.85 ? '#E8533F' : '#FFCF33');
        if (mark !== null) {
          g.fillStyle = '#fff';
          g.strokeStyle = '#12343B';
          g.lineWidth = 3;
          g.beginPath();
          g.roundRect(43 + mark * 224 - 4, 342, 8, 44, 3);
          g.fill();
          g.stroke();
        }
        BTN.forEach((b, i) => {
          const [x, y, w, h] = spot(i);
          g.save();
          g.globalAlpha = left[b.id] ? 1 : 0.35;
          plate(g, x, y, w, h, b.label, { size: 24, fill: '#FFF3D1' });
          g.restore();
        });
      }
      floats.draw(g);
    },
  };

  function pet(g, c, name, lean) {
    const img = ctx.img(`yard/${name}${c.hurt > 0 || c.hp <= 0 ? '-hurt' : ''}.svg`);
    const dir = name === 'cat' ? 1 : -1;
    g.save();
    g.translate(c.x + (c.hurt > 0.8 ? Math.sin(clock * 60) * 6 : 0), GROUND + 6);
    g.rotate((lean + Math.sin(c.swing * Math.PI) * 0.22) * dir);
    if (c.hp <= 0) g.rotate(-dir * 1.2);
    const breathe = 1 + Math.sin(clock * 3 + dir) * 0.012;
    g.scale(1, breathe);
    g.drawImage(img, -95, -190, 190, 190);
    g.restore();
  }

  function paint(g) {
    g.drawImage(ctx.img('yard/bg.svg'), 0, 0, W, H);
    const y = GROUND - wall;
    g.save();
    g.beginPath();
    g.rect(460, y, 40, wall + 8);
    g.clip();
    g.fillStyle = '#C0683F';
    g.fillRect(460, y, 40, wall + 8);
    g.strokeStyle = '#7E3D22';
    g.lineWidth = 3;
    for (let i = 0; i * 20 < wall + 20; i++) {
      g.strokeRect(460 - (i % 2) * 20, y + i * 20, 40, 20);
      g.strokeRect(500 - (i % 2) * 20, y + i * 20, 40, 20);
    }
    g.restore();
    g.strokeStyle = '#12343B';
    g.lineWidth = 5;
    g.strokeRect(460, y, 40, wall + 8);
    g.fillStyle = '#FFF3D1';
    g.beginPath();
    g.roundRect(450, y - 14, 60, 18, 6);
    g.fill();
    g.stroke();
  }
}
