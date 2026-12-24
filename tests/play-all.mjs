// 用無頭 Chrome 把關卡真的玩過一遍。
//   node tests/play-all.mjs                 全部
//   node tests/play-all.mjs teeth car:3     指定遊戲或關卡（car:3:50 停在一半，方便截圖）
//   node tests/play-all.mjs free merge:free 全部無限模式、指定一款的無限模式
// 時鐘是模擬的 60fps，會用最快速度跑；印出的秒數是「遊戲時間」，可以用來比較難度。
// 環境變數：CHROME（執行檔位置）、JOBS（同時幾個，預設 4）、SHOTS（截圖資料夾）、LIMIT（一關最多玩幾秒，預設 900）、PHONE=1（用 375×667 的手機畫面）
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES } from '../games/registry.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.includes('..')) throw new Error('bad path');
    const body = await readFile(join(ROOT, path));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

// 在頁面載入前換掉時鐘
const CLOCK = `(() => {
  let now = 0, id = 0, n = 0;
  const frames = new Map(), timers = new Map();
  const realFrame = window.requestAnimationFrame.bind(window);
  performance.now = () => now;
  window.requestAnimationFrame = (f) => { frames.set(++id, f); return id; };
  window.setTimeout = (f, ms = 0, ...a) => { timers.set(++id, { at: now + ms, f, a }); return id; };
  window.clearTimeout = (k) => timers.delete(k);
  const ch = new MessageChannel();
  const next = () => ch.port2.postMessage(0);
  ch.port1.onmessage = () => {
    now += 1000 / 60;
    for (const [k, t] of [...timers]) if (t.at <= now) { timers.delete(k); t.f(...t.a); }
    const due = [...frames.values()];
    frames.clear();
    for (const f of due) f(now);
    if (++n % 20) next(); else realFrame(next);
  };
  next();
})()`;

async function browser() {
  const dir = mkdtempSync(join(tmpdir(), 'sfdl-'));
  const child = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const port = await new Promise((resolve) => {
    let text = '';
    child.stderr.on('data', (d) => { text += d; const m = text.match(/127\.0\.0\.1:(\d+)/); if (m) resolve(m[1]); });
  });
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let n = 0;
  const waiting = new Map();
  const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { waiting.get(m.id)(m.result); waiting.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.description || a.value).join(' '));
  };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return r.result?.value ?? r.exceptionDetails?.exception?.description;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', process.env.PHONE ? { width: 375, height: 667, deviceScaleFactor: 2, mobile: true } : { width: 1100, height: 1060, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
  return { send, run, errors, close() { ws.close(); child.kill(); } };
}

const args = process.argv.slice(2);
const jobs = (args.length ? args : GAMES.map((g) => g.id)).flatMap((a) => {
  const [id, lv, until, step] = a.split(':');
  if (id === 'free') return GAMES.filter((g) => g.free).map((g) => ({ id: g.id, lv: 'free' }));
  return lv ? [{ id, lv, until, step }] : GAMES.find((g) => g.id === id).levels.map((_, i) => ({ id, lv: i + 1 }));
});
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const times = {};
let bad = 0;

async function worker() {
  const b = await browser();
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    job.tries = (job.tries || 0) + 1;
    b.errors.length = 0;
    await b.send('Page.navigate', { url: `${base}/play.html?g=${job.id}&lv=${job.lv}&debug` });
    let ready = false;
    for (let i = 0; i < 80 && !ready; i++) { await sleep(100); ready = await b.run('!!window.__game'); }
    const opt = `{ limit: ${Number(process.env.LIMIT) || 900}${job.until ? `, until: ${job.until}, step: ${job.step || 99}` : ''} }`;
    const out = ready ? await b.run(`import('/tests/autoplay.js').then((m) => m.play(${opt}))`) : 'NOT READY';
    if (shots) {
      const { data } = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
      writeFileSync(join(shots, `${job.id}-${job.lv}${job.until ? '-mid' : ''}.jpg`), Buffer.from(data, 'base64'));
    }
    if (job.until) { if (b.errors.length) { bad++; console.log('出錯', job.id, job.lv, ...b.errors); } continue; }
    // 會輸的遊戲有運氣成分，輸了可以再試兩次；程式出錯就不行
    if (out?.passed === false && !b.errors.length && job.tries < 3) { jobs.push(job); continue; }
    if (job.lv === 'free') console.log(job.id.padEnd(9), '無限模式', `${out?.seconds} 秒`, out?.best, out?.say);
    else (times[job.id] ||= [])[job.lv - 1] = out?.seconds;
    if (!out?.passed || b.errors.length) {
      bad++;
      console.log('沒過', job.id, job.lv, JSON.stringify(out), ...b.errors);
    }
  }
  b.close();
}
await Promise.all(Array.from({ length: Math.min(Number(process.env.JOBS || 4), jobs.length) }, worker));
for (const [id, t] of Object.entries(times)) console.log(id.padEnd(7), t.map((s) => String(s ?? '-').padStart(4)).join(''));
console.log(bad ? `${bad} 關沒過` : '全部過關');
server.close();
process.exit(bad ? 1 : 0);
