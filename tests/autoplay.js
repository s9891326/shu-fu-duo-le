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
  soap: [190, 150, 770, 600, 44, 34], glue: [150, 60, 810, 680, 40, 36],
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function play({ until = 101, step = 99, limit = 900 } = {}) {
  const query = new URLSearchParams(location.search);
  const id = query.get('g');
  const level = Number(query.get('lv')) - 1;
  const t0 = performance.now();
  const seconds = () => (performance.now() - t0) / 1000;
  const over = () => !document.getElementById('finish').hidden;
  const halfway = () => pct() >= until && (stepIndex() >= step || step === 99);
  const stop = () => over() || halfway() || seconds() > limit;
  const state = () => window.__game.state;
  // 後面的關卡工具比較小，走得密一點
  const sweep = async (area) => {
    const [x0, y0, x1, y1, gap, speed, hold] = AREAS[area];
    while (!stop()) await drag(snake(x0, y0, x1, y1, gap * (1 - level * 0.045), speed, hold), stop);
  };
  if (AREAS[id]) {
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
  }
  for (let i = 0; i < 40 && !stop(); i++) await sleep(100);
  return { id, level: level + 1, passed: over(), progress: pct(), step: stepIndex(), seconds: Math.round(seconds()) };
}
