// 自動試玩：用 play.html?g=<id>&debug 開啟，在主控台執行
//   (await import('/tests/autoplay.js')).play()
// 送出真的 Pointer 事件把一關玩完，回傳是否過關與花費秒數。until 可以停在一半方便截圖。
const canvas = document.getElementById('canvas');
canvas.setPointerCapture = () => {}; // 合成事件沒有真的指標可以捕捉
const tick = () => new Promise((r) => requestAnimationFrame(r));
const pct = () => Number(document.getElementById('progress').getAttribute('aria-valuenow'));
const stepIndex = () => [...document.querySelectorAll('#steps li')].findIndex((li) => li.hasAttribute('aria-current'));

function send(type, x, y) {
  const r = canvas.getBoundingClientRect();
  canvas.dispatchEvent(new PointerEvent(type, {
    pointerId: 1, pointerType: 'mouse', bubbles: true, cancelable: true,
    clientX: r.left + (x / 960) * r.width, clientY: r.top + (y / 720) * r.height,
  }));
}
async function drag(points, stop) {
  send('pointerdown', ...points[0]);
  for (const p of points.slice(1)) {
    send('pointermove', ...p);
    await tick();
    if (stop?.()) return;
  }
  send('pointerup', ...points.at(-1));
}
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
function snake(x0, y0, x1, y1, gap, speed, hold = 0) {
  const out = [];
  for (let y = y0, k = 0; y <= y1; y += gap, k++) {
    const row = line([x0, y], [x1, y], Math.ceil((x1 - x0) / speed));
    if (k % 2) row.reverse();
    // 有些工具會慢慢跟上手，行尾停一下
    out.push(...row, ...Array(hold).fill(row.at(-1)));
  }
  return out;
}
const AREAS = {
  teeth: [130, 180, 830, 550, 24, 40], car: [80, 195, 880, 610, 40, 40], patio: [80, 60, 880, 660, 46, 40],
  rug: [130, 90, 830, 630, 44, 40], lawn: [5, 10, 955, 715, 60, 40, 10], bubble: [30, 25, 930, 700, 30, 40],
  scratch: [80, 60, 880, 670, 30, 36], window: [50, 40, 910, 670, 44, 40],
  attic: [20, 20, 940, 700, 44, 40], soap: [190, 150, 770, 600, 44, 34], glue: [150, 60, 810, 680, 40, 36],
};
const tap = async (x, y) => { send('pointerdown', x, y); await tick(); send('pointerup', x, y); await tick(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function play({ until = 101, step = 99, limit = 900 } = {}) {
  const query = new URLSearchParams(location.search);
  const id = query.get('g');
  const free = query.get('lv') === 'free'; // 無限模式：玩到輸或時間到為止，有拿到成績就算過
  const level = free ? 4 : Number(query.get('lv')) - 1;
  const t0 = performance.now();
  const seconds = () => (performance.now() - t0) / 1000;
  const over = () => !document.getElementById('finish').hidden;
  const lost = () => document.getElementById('finish-title').textContent !== '舒服多了';
  const halfway = () => pct() >= until && (stepIndex() >= step || step === 99);
  const stop = () => over() || halfway() || seconds() > limit;
  const state = () => window.__game.state;
  // 後面的關卡工具比較小，走得密一點
  const sweep = async (area) => {
    const [x0, y0, x1, y1, gap, speed, hold] = AREAS[area];
    while (!stop()) await drag(snake(x0, y0, x1, y1, gap * (1 - level * 0.045), speed, hold), stop);
  };
  if (window.__game.timed) await tap(480, 300); // 按一下才開始
  if (window.__game.bot) {
    // 遊戲自己會玩：bot() 回傳下一個動作
    let held = [];
    const press = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    while (!stop()) {
      const a = window.__game.bot();
      if (a?.hold) {
        for (const c of held) if (!a.hold.includes(c)) press('keyup', c);
        for (const c of a.hold) if (!held.includes(c)) press('keydown', c);
        held = a.hold;
      }
      if (a?.key) { press('keydown', a.key); press('keyup', a.key); }
      if (a?.move) send('pointermove', ...a.move);
      if (a?.press) send('pointerdown', ...a.press);
      if (a?.release) { send('pointermove', ...a.release); send('pointerup', ...a.release); }
      if (a?.tap) await tap(...a.tap);
      if (a?.drag) await drag(a.drag.flatMap((q, i) => (i ? line(a.drag[i - 1], q, a.n || 3).slice(1) : [q])));
      await tick();
    }
  } else if (AREAS[id]) {
    await sweep(id);
  } else if (id === 'tiles') {
    const { list, ox, oy, size, fits } = state();
    const mid = (x, y) => [ox + (x + 0.5) * size, oy + (y + 0.5) * size];
    for (const t of list) {
      if (stop()) break;
      if (t.x !== t.hx || t.y !== t.hy) {
        await drag(line(mid(t.x, t.y), mid(t.hx, t.hy), 12), stop);
        await sleep(300);
      }
      while (!fits(t) && !stop()) {
        await drag([mid(t.x, t.y), mid(t.x, t.y)]);
        await sleep(200);
      }
    }
  } else if (id === 'frames') {
    for (const f of state()) {
      // 像人一樣看著角度轉，接近水平就停住等它卡進去
      const arm = Math.min(f.w, f.h) * 0.45;
      while (!f.ok && !stop()) {
        let a = 0;
        send('pointerdown', f.x + arm, f.y);
        for (let i = 0; i < 400 && !f.ok && Math.abs(f.a) > 0.006; i++) {
          a -= Math.sign(f.a) * (Math.abs(f.a) > 0.14 ? 0.05 : 0.02);
          send('pointermove', f.x + Math.cos(a) * arm, f.y + Math.sin(a) * arm);
          await tick();
        }
        await sleep(400);
        send('pointerup', f.x, f.y);
      }
    }
  } else if (id === 'books') {
    const rows = state();
    const slot = rows[0].items[0].px;
    const put = async (b, from, to, k) => {
      await drag(line([b.tx + slot / 2, from.y - 40], [110 + (k + 0.5) * slot, to.y - 40], 14), stop);
      await sleep(260);
    };
    const n = rows[0].items.length;
    for (let r = 0; r < rows.length; r++) {
      for (let k = 0; k < n && !stop(); k++) {
        const from = rows.find((row) => row.items.some((b) => b.group === r && b.key === k));
        const b = from.items.find((q) => q.group === r && q.key === k);
        // 目標層滿了就先把一本不屬於這裡的搬走
        if (from !== rows[r] && rows[r].items.length >= n + 2) {
          const spare = rows[r].items.findLast((q) => q.group !== r);
          const room = rows.find((row) => row !== rows[r] && row.items.length < n + 2);
          await put(spare, rows[r], room, room.items.length);
        }
        await put(b, from, rows[r], k);
      }
    }
  } else if (id === 'pores') {
    for (const q of state()) {
      if (stop()) break;
      while (q.state === 'in' && !stop()) {
        await drag(line([q.x, q.y], [q.x + 50, q.y - q.len - 40], 34), stop);
        await sleep(120);
      }
    }
  } else if (id === 'peel') {
    for (const f of [...state().list].reverse()) {
      while (!f.gone && !stop()) await drag(line([f.x + f.w - 5, f.y + 5], [f.x, f.y + f.h], 40), stop);
    }
    if (state().wiping) await sweep('glue');
  } else if (id === 'water') {
    for (let pair = state().next(); pair && !stop(); pair = state().next()) {
      for (const i of pair) {
        const { spots, TH } = state();
        await tap(spots[i].x, spots[i].y - TH / 2);
      }
      while (state().busy && !stop()) await tick();
    }
  } else if (id === 'parking') {
    for (let k = 0; k < 60 && !stop(); k++) {
      const { cars, map, X0, Y0, C } = state();
      const now = cars.map((c) => c.pos);
      if (!map.dist(now)) break;
      const { i, to } = map.best(now);
      const c = cars[i];
      const at = (pos) => {
        const along = pos + c.len / 2;
        return c.v ? [X0 + (c.line + 0.5) * C, Y0 + along * C] : [X0 + along * C, Y0 + (c.line + 0.5) * C];
      };
      await drag(line(at(c.pos), at(to), 12));
      await sleep(250);
    }
  } else if (id === 'pipes') {
    const { cells, X0, Y0, C } = state();
    for (const c of cells) {
      while (c.mask !== c.goal && !stop()) { await tap(X0 + (c.x + 0.5) * C, Y0 + (c.y + 0.5) * C); await sleep(120); }
    }
  } else if (id === 'onestroke') {
    const { answer, mid } = state();
    await drag(answer.flatMap((k, i) => (i ? line(mid(answer[i - 1]), mid(k), 8) : [mid(k)])), stop);
  } else if (id === 'pachinko') {
    for (let k = 0; !stop(); k++) {
      while (!state().waiting() && !stop()) await tick();
      await drag(line([480, 400], [480, 430 + ((k * 37) % 140)], 12));
      await sleep(700);
    }
  } else if (id === 'claw') {
    while (!stop()) {
      const { dolls, wish, arm, busy } = state();
      if (busy) { await tick(); continue; }
      // 想要的又在最上面的那隻；被壓住就先把上面的搬走
      const top = (d) => !dolls.some((q) => q !== d && q.y < d.y && Math.abs(q.x - d.x) < q.r * 0.95);
      const goal = dolls.filter((d) => !d.away && wish.wants(d.kind)).sort((a, b) => top(b) - top(a) || a.y - b.y)[0];
      if (!goal) { await tick(); continue; }
      send('pointerdown', arm.x, 300);
      for (let k = 0; k < 90 && Math.abs(arm.x - goal.x) > 0.8; k++) { send('pointermove', goal.x, 300); await tick(); }
      send('pointerup', goal.x, 300);
      await tick();
    }
  } else if (id === 'goldfish') {
    while (!stop()) {
      const { fish, wish, net, NET } = state();
      const left = fish.filter((f) => !f.out && wish.wants(f.kind));
      if (!left.length || net.torn) { await tick(); continue; }
      const f = left.sort((a, b) => Math.hypot(a.x - net.x, a.y - net.y) - Math.hypot(b.x - net.x, b.y - net.y))[0];
      send('pointerdown', f.x, f.y);
      for (let k = 0; k < 60 && !(net.deep > 0.9 && Math.hypot(f.x - net.x, f.y - net.y) < NET * 0.6) && !net.torn; k++) {
        send('pointermove', net.x + (f.x - net.x) * 0.3, net.y + (f.y - net.y) * 0.3);
        await tick();
      }
      send('pointerup', net.x, net.y);
      await sleep(300);
    }
  } else if (id === 'drink') {
    while (!stop()) {
      const { phase, spots, order, CUP, cup } = state();
      if (phase === 'fill') {
        const it = order.items.find((q) => q.got < q.need);
        if (!it) { await tick(); continue; }
        const s = spots.find((q) => q.id === it.id);
        send('pointerdown', s.x, s.y);
        const before = it.got;
        while (it.got < it.need && it.need === 1 && before === 0 && !stop()) await tick();
        send('pointerup', s.x, s.y);
        await sleep(130);
      } else if (phase === 'shake') {
        await drag(Array.from({ length: 40 }, (_, k) => [CUP.x + Math.sin(k * 0.9) * 110, 330 + Math.cos(k * 0.7) * 50]), () => state().phase !== 'shake' || stop());
        send('pointerup', CUP.x, 330);
      } else if (phase === 'seal') {
        if (Math.abs(cup.x - CUP.x) < 5) await drag(line([CUP.x, 120], [CUP.x, 340], 20), () => stop());
        await tick();
        send('pointerup', CUP.x, 340);
      } else {
        if (phase === 'straw') await tap(CUP.x, 200);
        await sleep(200);
      }
    }
  } else if (id === 'pancake') {
    while (!stop()) {
      const { phase, pansNow, choices, topR, topY, PLATE } = state();
      if (phase === 'cook') {
        const empty = pansNow.find((s) => s.cake?.state === 'empty');
        const ready = pansNow.find((s) => s.cake && s.cake.t >= 1 && s.cake.state !== 'flip');
        if (ready) await tap(ready.x, ready.y);
        else if (empty) {
          send('pointerdown', empty.x, empty.y);
          while (empty.cake?.state === 'empty' && !stop()) await tick();
          send('pointerup', empty.x, empty.y);
        }
        await sleep(100);
      } else if (phase === 'syrup') {
        const [y, r] = [topY() - 60, topR()];
        await drag([...line([PLATE.x - r, y], [PLATE.x + r, y], 50), ...line([PLATE.x + r, y], [PLATE.x - r, y], 50)], () => state().phase !== 'syrup' || stop());
        send('pointerup', PLATE.x, y);
      } else {
        const c = choices.find((q) => !q.used);
        if (c) await tap(c.x, c.y);
        await sleep(300);
      }
    }
  } else if (id === 'slime') {
    for (let k = 0; !stop(); k++) {
      const { jars, center: [x, y] } = state();
      if (k % 4 === 1) { const j = jars[(k >> 2) % jars.length]; await tap(j.x, j.y); }
      const a = k * 2.1;
      await drag([...line([x, y], [x + Math.cos(a) * 300, y + Math.sin(a) * 190], 30), ...line([x + Math.cos(a) * 300, y + Math.sin(a) * 190], [x - 60, y], 30)], stop);
      send('pointerup', x, y);
      await sleep(300);
    }
  } else if (id === 'stairs') {
    let goal = null;
    let from = null;
    while (!stop() && !state().over) {
      const { chick, plats, cam, deep, L, R } = state();
      const fit = (q) => !q.gone && q.kind !== 'spike';
      if (chick.on) {
        // 站著：等下面那層進到畫面裡，再從近的那一邊走下去
        const on = chick.on;
        from = on;
        const below = plats.filter((q) => q.i > on.i && q.i <= on.i + 2 && fit(q));
        goal = below[0];
        const mid = goal ? goal.x + goal.w / 2 : 480;
        let side = mid > on.x + on.w / 2 ? 1 : -1;
        if (side > 0 && on.x + on.w > R - 50) side = -1;
        if (side < 0 && on.x < L + 50) side = 1;
        const hurry = chick.y - cam < 330 || on.kind === 'crumble';
        const seen = goal && goal.y - cam < 640;
        const edge = side > 0 ? on.x + on.w + 60 : on.x - 60;
        send('pointermove', seen || hurry ? edge : on.x + on.w / 2, 400);
      } else {
        const next = plats.find((q) => q !== from && q.i > deep && fit(q) && q.y > chick.y - 4 && Math.abs(q.x + q.w / 2 - chick.x) < q.w / 2 + 60 + (q.y - chick.y) * 0.9);
        const g = next || goal;
        if (g) send('pointermove', Math.min(g.x + g.w - 20, Math.max(g.x + 20, chick.x)), 400);
      }
      await tick();
    }
  } else if (id === 'yard') {
    while (!stop() && !state().over) {
      if (state().turn !== 'me') { await tick(); continue; }
      const want = state().best();
      send('pointerdown', 480, 400);
      while (state().power < want - 0.005 && state().charging < 1 && !stop()) await tick();
      send('pointerup', 480, 400);
      await tick();
    }
  } else if (id === 'miner') {
    let boomed = null;
    while (!stop() && !state().over) {
      const { claw, items, first, blast } = state();
      if (claw.mode === 'back' && claw.got && claw.got.pull < 130 && claw.got.worth < 100 && claw.got !== boomed) { boomed = claw.got; blast(); }
      if (claw.mode !== 'swing') { await tick(); continue; }
      const rate = (hit) => { const q = hit.item; return (q.worth || 180) / (hit.len / 560 + hit.len / q.pull + 0.4); };
      let best = 0;
      for (let a = -1.2; a <= 1.2; a += 0.02) { const h = first(a); if (h) best = Math.max(best, rate(h)); }
      const here = first(claw.a);
      if (here && rate(here) > best * 0.9) await tap(300, 400);
      if (!items.length) await sleep(200);
      await tick();
    }
  } else if (id === 'shooter') {
    while (!stop() && !state().over) {
      if (state().busy) { await tick(); continue; }
      const { GUN, NEXT, now, next, value } = state();
      const scan = (k) => {
        let top = [-999, 0];
        for (let a = -Math.PI + 0.16; a < -0.16; a += 0.012) { const v = value(a, k); if (v > top[0]) top = [v, a]; }
        return top;
      };
      let [v, a] = scan(now);
      if (v < 10 && next !== now) {
        const alt = scan(next);
        if (alt[0] > v) { await tap(NEXT.x, NEXT.y); [v, a] = alt; }
      }
      await tap(GUN.x + Math.cos(a) * 300, GUN.y + Math.sin(a) * 300);
    }
  } else if (id === 'tower') {
    while (!stop() && !state().over) {
      const { floors, drop, craneX } = state();
      const top = floors.at(-1);
      if (!drop && (!top || Math.abs(craneX() - (top.x + top.w / 2)) < 7)) await tap(480, 400);
      await tick();
    }
  } else if (id === 'fruit') {
    while (!stop() && !state().over) {
      const { fly, R } = state();
      const f = fly.filter((q) => !q.bomb && !(q.delay > 0) && q.y < 650).sort((a, b) => b.y - a.y).find((q) => !fly.some((b) => b.bomb && Math.hypot(b.x - q.x, b.y - q.y) < R * 1.3));
      if (f) {
        // 有炸彈在旁邊就換個方向切
        const b = fly.filter((q) => q.bomb).sort((p, q) => Math.hypot(p.x - f.x, p.y - f.y) - Math.hypot(q.x - f.x, q.y - f.y))[0];
        const a = b ? Math.atan2(b.y - f.y, b.x - f.x) + Math.PI / 2 : 0.2;
        const [dx, dy] = [Math.cos(a) * R, Math.sin(a) * R];
        await drag(line([f.x - dx, f.y - dy], [f.x + dx, f.y + dy], 4));
      }
      await tick();
    }
  } else if (id === 'takoyaki') {
    while (!stop() && !state().over) {
      const { balls, ready, open } = state();
      const need = open().reduce((s, q) => s + q.need - q.got - q.coming, 0);
      const cooking = balls.filter((b) => b.state !== 'empty').length;
      const b = balls.find((q) => q.state === 'one' && ready(q)) || (need && balls.find((q) => q.state === 'two' && ready(q)))
        || balls.find((q) => q.state === 'burnt' || q.state === 'batter') || (cooking < Math.min(12, need + 2) && balls.find((q) => q.state === 'empty'));
      if (b) await tap(b.x, b.y);
      await sleep(260);
    }
  } else if (id === 'whack') {
    while (!stop() && !state().over) {
      const { holes, up } = state();
      const h = holes.find((q) => q.who && !q.who.hit && q.who.kind !== 'bunny' && up(q.who) > 0.8);
      if (h) { await tap(h.x, h.y - 60); await sleep(330); }
      await tick();
    }
  } else if (id === 'mahjong') {
    for (let pair = state().next(); pair && !stop(); pair = state().next()) {
      await sleep(500);
      for (const t of pair) { await tap(t.x, t.y); await sleep(120); }
    }
  } else if (id === 'spot') {
    while (!stop() && !state().over) {
      const { diffs, look, LEFT, TOP, VW, VH, Z } = state();
      const d = diffs.find((q) => !q.found);
      if (!d) { await tick(); continue; }
      look(d.x - VW / 2, d.y - VH / 2);
      const { cam } = state();
      await tap(LEFT[1] + (d.x - cam.x) * Z, TOP + (d.y - cam.y) * Z);
      await sleep(1500);
    }
  } else if (id === 'eggs') {
    const { cells } = state();
    await tap(cells[cells.length >> 1].x, cells[cells.length >> 1].y);
    while (!stop() && !state().over) {
      // 先用推理的，推不出來才偷看
      const safe = [...state().solve().safe];
      const list = safe.length ? safe : [cells.findIndex((c) => !c.open && !state().board.egg[c.i])];
      for (const i of list) if (!cells[i].open && !stop()) await tap(cells[i].x, cells[i].y);
    }
  } else if (id === 'merge') {
    while (!stop() && !state().over) {
      const { balls, now, cool, L, R, RAD, FLOOR } = state();
      if (cool > 0 || balls.some((b) => b.age < 0.55)) { await tick(); continue; }
      const s = RAD[now];
      let top = [-1e9, 480];
      for (let x = L + s + 2; x <= R - s - 2; x += 4) {
        let y = FLOOR - s;
        let on = null;
        for (const b of balls) {
          const need = s + RAD[b.k];
          const dx = Math.abs(b.x - x);
          if (dx >= need) continue;
          const hit = b.y - Math.sqrt(need * need - dx * dx);
          if (hit < y) { y = hit; on = b; }
        }
        // 能合就合，不然放低一點、靠近差一級的；大的往左邊堆
        let v = y * 0.6 - (on ? Math.abs(on.k - now) * 14 + (on.k < now ? 60 : 0) : 20) - Math.abs(x - (R - ((R - L) * now) / 6)) * 0.12;
        if (on?.k === now) v += 400;
        if (v > top[0]) top = [v, x];
      }
      await tap(top[1], 300);
    }
  } else if (id === 'frog') {
    const DT = 0.05;
    while (!stop() && !state().over) {
      const { me, lanes, homes, C, HOP } = state();
      if (me.dead || me.t < 1) { await tick(); continue; }
      const spot = (q, lane, t) => { const { at } = state(); return at({ x: q.x + t * lane.v * lane.dir }, lane); };
      const ok = (row, x, t) => {
        if (x < 24 || x > 936) return false;
        const lane = lanes[row];
        if (lane.kind === 'R') return !lane.list.some((q) => Math.abs(spot(q, lane, t) - x) < q.len / 2 + 24);
        if (lane.kind === 'W') return lane.list.some((q) => Math.abs(spot(q, lane, t) - x) < q.len / 2 - 8);
        if (lane.kind === 'H') return homes.some((h) => !h.got && Math.abs(h.x - x) < 40);
        return true;
      };
      const free = homes.filter((h) => !h.got);
      // 往後想兩秒多，挑走得最遠的路
      const far = (n) => -n.row * 100 - Math.min(...free.map((h) => Math.abs(h.x - n.x))) * (n.row < 6 ? 0.25 : 0.02) - n.t * 6;
      const seen = new Set();
      let best = null;
      const todo = [{ row: me.row, x: me.x, t: 0, first: null }];
      for (let k = 0; k < todo.length && k < 6000; k++) {
        const n = todo[k];
        if (n.first && (!best || far(n) > far(best))) best = n;
        if (n.row === 0 || n.t > 2.6) continue;
        for (const [dx, dy] of [[0, -1], [0, 0], [-1, 0], [1, 0], [0, 1]]) {
          const row = n.row + dy;
          if (row > 11) continue;
          const hop = dx || dy;
          const wait = hop ? HOP + 0.04 : DT;
          const t = n.t + wait;
          let x = n.x + dx * C;
          if (!hop && lanes[row].kind === 'W') x += lanes[row].v * lanes[row].dir * wait;
          const id2 = `${row},${Math.round(x / 12)},${Math.round(t / DT)}`;
          if (seen.has(id2) || !ok(row, x, t) || !ok(row, x, t + 0.03)) continue;
          if (hop && ((lanes[row].kind === 'R' && !ok(row, x, n.t + wait / 2)) || (lanes[n.row].kind === 'R' && !ok(n.row, n.x, n.t + wait / 2)))) continue;
          seen.add(id2);
          todo.push({ row, x, t, first: n.first || [dx, dy] });
        }
      }
      const [dx, dy] = best?.first || [0, 0];
      const y = 48 + (me.row + 0.5) * C;
      if (dx || dy) await tap(me.x + dx * 100, y + dy * 100);
      else await tick();
    }
  } else if (id === 'bricks') {
    while (!stop() && !state().over) {
      const { balls, pad, gifts, list, PY, L, R, TOP, BALL } = state();
      if (balls.some((b) => b.stuck)) { await tap(pad.x, 400); continue; }
      const eta = (b) => (b.vy > 0 ? (PY - b.y) / b.vy : (b.y - TOP + PY - TOP) / -b.vy);
      const b = [...balls].sort((p, q) => eta(p) - eta(q))[0];
      if (b) {
        // 算出球會落在哪，再用板子的邊把球打向還剩的磚塊
        const [lo, wide] = [L + BALL, R - L - 2 * BALL];
        const raw = (((b.x + b.vx * eta(b) - lo) % (2 * wide)) + 2 * wide) % (2 * wide);
        const x = lo + (raw > wide ? 2 * wide - raw : raw);
        const goal = list.filter((q) => q.max < 99).sort((p, q) => q.y - p.y)[0];
        const k = goal ? Math.max(-0.8, Math.min(0.8, Math.atan2(goal.x + 30 - x, PY - goal.y) / 1.05)) : 0;
        const gift = eta(b) > 380 && gifts.find((q) => q.y > 400);
        send('pointermove', gift ? gift.x : x - (k * pad.w) / 2, 500);
      }
      await tick();
    }
  } else if (id === 'snake') {
    let head = null;
    while (!stop() && !state().over) {
      const { body, food, rocks, COLS, ROWS, wall, key, dir } = state();
      if (body[0] === head) { await tick(); continue; }
      head = body[0];
      const used = new Set([...rocks, ...body.slice(0, -1).map((q) => key(...q))]);
      const go = ([x, y], [a, b]) => {
        let [u, v] = [x + a, y + b];
        if (!wall) { u = (u + COLS) % COLS; v = (v + ROWS) % ROWS; }
        return u < 0 || v < 0 || u >= COLS || v >= ROWS || used.has(key(u, v)) ? null : [u, v];
      };
      const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const spread = (from) => {
        const dist = new Map([[key(...from), 0]]);
        const todo = [from];
        for (const q of todo) for (const w of ways) { const n = go(q, w); if (n && !dist.has(key(...n))) { dist.set(key(...n), dist.get(key(...q)) + 1); todo.push(n); } }
        return dist;
      };
      const best = ways.filter((w) => !(w[0] === -dir[0] && w[1] === -dir[1])).map((w) => ({ w, n: go(head, w) })).filter((q) => q.n)
        .map((q) => { const d = spread(q.n); return { ...q, v: (d.size > body.length + 6 ? 1000 : d.size) - (d.get(key(food.x, food.y)) ?? 400) }; }).sort((p, q) => q.v - p.v)[0];
      if (best) {
        const code = { '1,0': 'ArrowRight', '-1,0': 'ArrowLeft', '0,1': 'ArrowDown', '0,-1': 'ArrowUp' }[best.w.join()];
        window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
      }
      await tick();
    }
  } else if (id === 'ring') {
    while (!stop() && !state().over) {
      const { things, HAND, aim, busy, clock, sway } = state();
      if (busy) { await tick(); continue; }
      const t = things.find((q) => !q.got);
      if (!t) break;
      // 獎品會動，瞄準圈圈落地那一刻的位置
      const x = t.x + Math.sin((clock + 0.72) * (0.8 + t.row * 0.18)) * sway * t.dir;
      await drag(line([HAND.x, HAND.y - 60], aim(x, t.y), 8));
      await tick();
    }
  }
  for (let i = 0; i < 40 && !stop(); i++) await sleep(100);
  const best = free ? document.getElementById('free').lastElementChild.textContent : '';
  return { id, level: free ? 'free' : level + 1, passed: free ? best.startsWith('最高') : over() && !lost(), best, say: document.getElementById('say').textContent, progress: pct(), step: stepIndex(), seconds: Math.round(seconds()) };
}
