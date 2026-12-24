// 骰子：畫骰子、滾動動畫。十八啦和快艇骰子共用。
import { INK } from './kit.js';
import { TAU } from './util.js';

const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
// t 是滾動剩下的時間（0 停住）
export function die(g, v, x, y, s, { t = 0, on = false, tip = false, a = 0 } = {}) {
  const face = t > 0 ? 1 + (Math.floor(t * 17 + x) % 6) : v;
  g.save();
  g.translate(x, y - Math.abs(Math.sin(t * 9)) * t * s * 1.1);
  g.rotate(a + t * 7);
  g.fillStyle = 'rgba(18,52,59,.2)'; g.beginPath(); g.roundRect(-s / 2 + 3, -s / 2 + 7, s, s, s * 0.2); g.fill();
  g.fillStyle = on ? '#FFE27A' : '#fff'; g.strokeStyle = tip ? '#E8533F' : INK; g.lineWidth = tip ? 8 : 5;
  g.beginPath(); g.roundRect(-s / 2, -s / 2, s, s, s * 0.2); g.fill(); g.stroke();
  // 台灣的骰子，一點和四點是紅的
  g.fillStyle = face === 1 || face === 4 ? '#D8402C' : INK;
  for (const [px, py] of PIPS[face]) { g.beginPath(); g.arc(px * s * 0.26, py * s * 0.26, s * (face === 1 ? 0.15 : 0.095), 0, TAU); g.fill(); }
  g.restore();
}
// 所有「留哪幾顆」的選法，算重擲之後的平均好處，回傳最好的 keep 陣列
export function bestKeep(dice, value) {
  let best = [-Infinity, null];
  const memo = new Map();
  for (let m = 0; m < 1 << dice.length; m++) {
    const kept = dice.filter((_, i) => m & (1 << i));
    const key = [...kept].sort().join();
    if (!memo.has(key)) {
      const k = dice.length - kept.length;
      let sum = 0;
      const go = (list) => { if (list.length === dice.length) { sum += value(list); return; } for (let q = 1; q <= 6; q++) go([...list, q]); };
      go(kept);
      memo.set(key, sum / 6 ** k);
    }
    const v = memo.get(key) + kept.length * 1e-6;
    if (v > best[0]) best = [v, dice.map((_, i) => Boolean(m & (1 << i)))];
  }
  return best;
}
