// 檢查清單、檔案、素材有沒有對上。執行：npm test
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { CATEGORIES, GAMES, searchGames } from '../games/registry.js';

const root = new URL('../', import.meta.url);
const has = (p) => existsSync(new URL(p, root));

assert.equal(new Set(GAMES.map((g) => g.id)).size, GAMES.length, 'id 不可重複');
for (const c of CATEGORIES) assert.ok(has(c.icon), `缺少分類圖示 ${c.icon}`);
for (const g of GAMES) {
  assert.ok(CATEGORIES.some((c) => c.id === g.cat), `${g.id} 的分類不存在`);
  assert.ok(g.levels.length >= 3, `${g.id} 至少要 3 關`);
  assert.ok(has(`assets/thumbs/${g.id}.svg`), `${g.id} 缺少縮圖`);
  const { needs, default: create } = await import(`../games/${g.id}.js`);
  assert.equal(typeof create, 'function');
  g.levels.forEach((_, lv) => {
    const { assets = [], tools = [] } = needs(lv);
    for (const f of [...assets, ...tools.map((t) => `tools/${t}.svg`)]) {
      assert.ok(has(`assets/${f}`), `${g.id} 第 ${lv + 1} 關缺少 ${f}`);
    }
  });
}
for (const f of readdirSync(new URL('games', root))) {
  if (f !== 'registry.js') assert.ok(GAMES.some((g) => `${g.id}.js` === f), `${f} 沒有登記在 registry.js`);
}
for (const f of readdirSync(new URL('assets', root), { recursive: true })) {
  if (!String(f).endsWith('.svg')) continue;
  const head = readFileSync(new URL(`assets/${String(f).replaceAll('\\', '/')}`, root), 'utf8');
  assert.match(head, /<svg[^>]*\swidth="/, `${f} 缺少 width，canvas 會畫不出來`);
}
assert.deepEqual(searchGames('牙結石').map((g) => g.id), ['teeth']);
assert.equal(searchGames('不存在的東西').length, 0);
assert.equal(searchGames('  ').length, GAMES.length);
console.log(`通過：${GAMES.length} 款遊戲、${CATEGORIES.length} 個分類`);
