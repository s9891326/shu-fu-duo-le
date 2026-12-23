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
  teeth: [130, 180, 830, 550, 22, 40], car: [80, 200, 880, 610, 40, 40], patio: [80, 60, 880, 660, 46, 40],
  rug: [130, 90, 830, 630, 44, 40], lawn: [5, 10, 955, 715, 60, 40, 10], bubble: [40, 40, 920, 690, 30, 40],
  soap: [190, 170, 770, 600, 44, 34],
};

export async function play({ until = 101, step = 99 } = {}) {
  const id = new URLSearchParams(location.search).get('g');
  const t0 = performance.now();
  const over = () => !document.getElementById('finish').hidden;
  const halfway = () => pct() >= until && (stepIndex() >= step || step === 99);
  const stop = () => over() || halfway();
  const g = window.__game;
  if (AREAS[id]) {
    for (let i = 0; i < 40 && !stop(); i++) await drag(snake(...AREAS[id]), stop);
  } else if (id === 'tiles') {
    for (const t of g.state) {
      while (t.turn % 4 && !stop()) {
        await drag([[112 + (t.x + 0.5) * 184, 84 + (t.y + 0.5) * 184], [112 + (t.x + 0.5) * 184, 84 + (t.y + 0.5) * 184]]);
      }
    }
  } else if (id === 'frames') {
    for (const f of g.state) {
      if (stop()) break;
      const pts = [];
      const arm = Math.min(f.w, f.h) * 0.45; // 要抓在畫框裡面；靠近中心時轉得比較慢，所以多轉一些
      for (let i = 0; i <= 80; i++) {
        const a = -Math.sign(f.a) * i * 0.03;
        pts.push([f.x + Math.cos(a) * arm, f.y + Math.sin(a) * arm]);
      }
      await drag(pts, stop);
      send('pointerup', 0, 0);
    }
  } else if (id === 'books') {
    for (const row of g.state) {
      for (let k = 0; k < row.items.length && !stop(); k++) {
        const b = row.items.find((q) => q.key === k);
        const x = b.tx + b.px / 2;
        await drag(line([x, row.y - 40], [row.items[k].tx + 2, row.y - 40], 12), stop);
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  } else if (id === 'pores') {
    for (const q of g.state) {
      if (stop()) break;
      await drag(line([q.x, q.y], [q.x + 40, q.y - 190], 16), stop);
    }
  } else if (id === 'peel') {
    for (const f of [...g.state].reverse()) {
      if (stop()) break;
      await drag(line([f.x + f.w - 6, f.y + 6], [f.x, f.y + f.h], 50), stop);
    }
  }
  for (let i = 0; i < 40 && !stop(); i++) await new Promise((r) => setTimeout(r, 100));
  return { id, passed: over(), progress: pct(), step: stepIndex(), seconds: +((performance.now() - t0) / 1000).toFixed(1) };
}
