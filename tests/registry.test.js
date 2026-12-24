// 檢查清單、檔案、素材有沒有對上。執行：npm test
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { BADGES } from '../games/badges.js';
import { CATEGORIES, GAMES, searchGames, thumbOf } from '../games/registry.js';

const root = new URL('../', import.meta.url);
const has = (p) => existsSync(new URL(p, root));

assert.equal(new Set(GAMES.map((g) => g.id)).size, GAMES.length, 'id 不可重複');
for (const c of CATEGORIES) assert.ok(has(c.icon), `缺少分類圖示 ${c.icon}`);
for (const g of GAMES) {
  assert.ok(CATEGORIES.some((c) => c.id === g.cat), `${g.id} 的分類不存在`);
  if (!g.named) assert.equal(g.levels.length, 10, `${g.id} 要有 10 關`);
  assert.equal(new Set(g.levels).size, g.levels.length, `${g.id} 的關卡名稱重複`);
  assert.ok(has(`assets/${thumbOf(g)}`), `${g.id} 缺少縮圖`);
  const { needs, default: create } = await import(`../games/${g.id}.js`);
  assert.equal(typeof create, 'function');
  if (g.free) assert.ok(g.free.unit && g.free.tip, `${g.id} 的無限模式要有 unit 和 tip`);
  [...g.levels.keys(), ...(g.free ? ['free'] : [])].forEach((lv) => {
    const { assets = [], tools = [] } = lv === 'free' ? needs(g.free.from ?? 3, true) : needs(lv);
    for (const f of [...assets, ...tools.map((t) => `tools/${t}.svg`)]) {
      assert.ok(has(`assets/${f}`), `${g.id} 第 ${lv === 'free' ? '無限' : lv + 1} 關缺少 ${f}`);
    }
  });
}
for (const f of readdirSync(new URL('games', root))) {
  if (!['registry.js', 'badges.js'].includes(f)) assert.ok(GAMES.some((g) => `${g.id}.js` === f), `${f} 沒有登記在 registry.js`);
}
for (const f of readdirSync(new URL('assets', root), { recursive: true })) {
  if (!String(f).endsWith('.svg')) continue;
  const head = readFileSync(new URL(`assets/${String(f).replaceAll('\\', '/')}`, root), 'utf8');
  assert.match(head, /<svg[^>]*\swidth="/, `${f} 缺少 width，canvas 會畫不出來`);
}
assert.deepEqual(searchGames('牙結石').map((g) => g.id), ['teeth']);
assert.equal(searchGames('不存在的東西').length, 0);
assert.equal(searchGames('  ').length, GAMES.length);

// 成就：不重複、圖示存在、條件算得對
assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length, '成就 id 不可重複');
assert.equal(new Set(BADGES.map((b) => b.name)).size, BADGES.length, '成就名稱不可重複');
const won = (state) => BADGES.filter((b) => { const [have, need] = b.progress(state); return have >= need; }).map((b) => b.id);
for (const b of BADGES) assert.ok(b.name && b.how && has(`assets/${b.icon}`), `成就 ${b.id} 資料不完整`);
const record = Object.fromEntries(GAMES.map((g) => [g.id, 1]));
const none = { passed: {}, events: [] };
const ten = Array.from({ length: 10 }, (_, i) => i);
assert.deepEqual(won(none), []);
assert.deepEqual(won({ passed: { teeth: [0] }, events: [] }), ['first']);
assert.deepEqual(won({ passed: { soap: ten }, events: ['slip'] }), ['first', 'ten', 'expert', 'master-soap', 'slip']);
assert.equal(won({ passed: Object.fromEntries(GAMES.map((g) => [g.id, ten])), events: BADGES.map((b) => b.id), record }).length, BADGES.length, '全破之後要拿得到每一枚');
// 每個「特別時刻」都真的有程式會觸發
const code = [...readdirSync(new URL('games', root)).filter((f) => f !== 'badges.js').map((f) => `games/${f}`), 'js/play.js', 'js/lobby.js'].map((f) => readFileSync(new URL(f, root), 'utf8')).join('');
// 音效和粒子的名字打錯，遊戲會在玩到一半停住
const { Audio: Sound } = await import('../js/core/audio.js').then((m) => ({ Audio: Object.values(m).find((v) => typeof v === 'function') }));
const { Fx } = await import('../js/core/fx.js').then((m) => ({ Fx: Object.values(m).find((v) => typeof v === 'function') }));
for (const [, kind, name] of code.matchAll(/ctx\.(audio|fx)\.(\w+)/g)) assert.equal(typeof (kind === 'audio' ? Sound : Fx).prototype[name], 'function', `ctx.${kind}.${name} 不存在`);
for (const b of BADGES.filter((x) => x.group === '特別時刻')) assert.match(code, new RegExp(`(event|happen)\\('${b.id}'\\)`), `沒有地方觸發 ${b.id}`);
console.log(`通過：${GAMES.length} 款遊戲、${BADGES.length} 枚成就、${CATEGORIES.length} 個分類`);
