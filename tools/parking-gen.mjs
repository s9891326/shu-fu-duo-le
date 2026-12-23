// 產生「挪車出庫」的題目：亂數擺車，用 explore() 找出離出口剛好 N 步的局面。
//   node tools/parking-gen.mjs [秒數] [種子]   結果貼到 games/parking.js 的 LEVELS
import { explore, parse } from '../games/parking.js';
import { rng } from '../js/core/util.js';

const TARGETS = [8, 10, 13, 16, 19, 22, 25, 29, 33, 38];
const seconds = Number(process.argv[2] || 40);
const r = rng(Number(process.argv[3] || 1));
const found = {};
const end = Date.now() + seconds * 1000;
while (Date.now() < end && Object.keys(found).length < TARGETS.length) {
  const grid = Array(36).fill('.');
  const put = (id, x, y, len, v) => {
    const at = Array.from({ length: len }, (_, k) => (v ? (y + k) * 6 + x : y * 6 + x + k));
    if (at.some((i) => grid[i] !== '.')) return false;
    for (const i of at) grid[i] = id;
    return true;
  };
  put('R', r.int(0, 1), 2, 2, false);
  const count = r.int(6, 12);
  let n = 0;
  for (let t = 0; t < 90 && n < count; t++) {
    const len = r() < 0.3 ? 3 : 2;
    const v = r() < 0.55;
    const x = r.int(0, v ? 5 : 6 - len);
    const y = r.int(0, v ? 6 - len : 5);
    if (!v && y === 2) continue; // 紅車那排不能有橫的，不然永遠出不去
    if (put('ABCDEFGHIJKLM'[n], x, y, len, v)) n++;
  }
  const board = grid.join('');
  const cars = parse(board);
  const map = explore(cars, 9000);
  if (!map) continue;
  // 難的優先；同一個盤面只出一題，免得兩關長得一樣
  const d = TARGETS.findLast((t) => !found[t] && map.at(t));
  if (!d) continue;
  const out = Array(36).fill('.');
  cars.forEach((c, i) => { for (let k = 0; k < c.len; k++) out[c.v ? (map.at(d)[i] + k) * 6 + c.line : c.line * 6 + map.at(d)[i] + k] = 'RABCDEFGHIJKLM'[i]; });
  found[d] = [out.join(''), d, map.size];
}
for (const t of TARGETS) console.log(found[t] ? `  ['${found[t][0]}', ${t}], // ${found[t][2]} 種局面` : `  // 沒找到 ${t}`);
