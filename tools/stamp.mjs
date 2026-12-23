// 幫每個 JS、CSS 網址加上內容雜湊（?v=xxxxxxxx），寫進三個 HTML。
// GitHub Pages 會讓瀏覽器把每個檔案各自快取 10 分鐘；不加的話，剛更新時會拿到
// 「新的關卡清單＋舊的遊戲程式」，新關卡就打不開。模組之間的 import 由 import map 對應。
//   node tools/stamp.mjs          更新（改過 js、css、games 之後、推上去之前執行）
//   node tools/stamp.mjs --check  只檢查，npm test 會用到
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8').replaceAll('\r\n', '\n');
const hash = (f) => createHash('sha256').update(read(f)).digest('hex').slice(0, 8);
const files = (dir, ext) => readdirSync(new URL(dir, root), { recursive: true })
  .map((f) => `${dir}/${String(f).replaceAll('\\', '/')}`).filter((f) => f.endsWith(ext)).sort();

const modules = [...files('games', '.js'), ...files('js', '.js')];
const map = JSON.stringify({ imports: Object.fromEntries(modules.map((f) => [`./${f}`, `./${f}?v=${hash(f)}`])) }, null, 1);
const stale = [];
for (const page of ['index.html', 'play.html', 'badges.html']) {
  const old = read(page);
  const html = old
    .replace(/\n<script type="importmap">[\s\S]*?<\/script>/, '')
    .replace(/((?:href|src)=")((?:css|js)\/[\w./-]+)(?:\?v=\w+)?"/g, (_, a, f) => `${a}${f}?v=${hash(f)}"`)
    .replace('</head>', () => `<script type="importmap">${map}</script>\n</head>`);
  if (html === old) continue;
  stale.push(page);
  if (!process.argv.includes('--check')) writeFileSync(new URL(page, root), html);
}
if (process.argv.includes('--check') && stale.length) {
  console.error(`${stale.join('、')} 的版本號過期了，請執行 npm run stamp`);
  process.exit(1);
}
console.log(stale.length ? `已更新 ${stale.join('、')}` : '版本號都是最新的');
