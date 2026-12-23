import { CATEGORIES, GAMES, gameById, gamesIn } from '../games/registry.js';
import { event, review } from './core/badges.js';
import { Audio } from './core/audio.js';
import { Fx } from './core/fx.js';
import { store } from './core/store.js';
import { shade, text } from './core/hud.js';
import { gameTile } from './core/tile.js';
import { W, H, clamp, loadImage, rasterize, rng } from './core/util.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const meta = gameById(params.get('g'));

if (!meta) {
  $('name').textContent = '找不到這款遊戲';
  $('loading').textContent = '網址裡的遊戲不存在，回遊戲區挑一款吧。';
  document.querySelector('.panel').hidden = true;
  document.querySelector('.bar-tools').hidden = true;
  document.querySelector('.more').hidden = true;
} else {
  start();
}

async function start() {
  document.title = `${meta.name}｜舒服多了`;
  $('name').textContent = meta.name;
  if (meta.hint) $('hint').textContent = meta.hint;
  store.visit(meta.id);
  // named：關卡就是難度，直接顯示名稱（簡單、中級、困難），不編號
  const title = (i) => (i === FREE ? '無限模式' : meta.named ? meta.levels[i] : `第 ${i + 1} 關　${meta.levels[i]}`);

  const canvas = $('canvas');
  const g = canvas.getContext('2d');
  const audio = new Audio(store.mute);
  const fx = new Fx();
  const images = new Map();
  let game = null;
  // 沒指定關卡就接著上次還沒過的那一關
  const firstOpen = meta.levels.findIndex((_, i) => !store.passed(meta.id).includes(i));
  const asked = parseInt(params.get('lv'), 10);
  const FREE = -1; // 無限模式
  let level = params.get('lv') === 'free' && meta.free ? FREE : Number.isNaN(asked) ? Math.max(0, firstOpen) : clamp(asked - 1, 0, meta.levels.length - 1);
  let run = 0;
  let finished = false;
  let lost = false;
  let idle = false; // 有時間壓力的遊戲，按一下才開始
  let scale = 1;
  let narrow = false;
  let lastSay = '';
  let lastPct = -1;
  let lastCursor = '';
  let broken = false;
  let score = 0; // 無限模式這一局的成績
  let before = 0; // 這一局開始前的最高紀錄

  const p = { x: W / 2, y: H / 2, down: false, inside: false, touch: false, speed: 0, segs: [], id: null };

  function fit() {
    narrow = canvas.clientWidth < 560;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const s = clamp((canvas.clientWidth * dpr) / W, 0.75, 2);
    if (Math.abs(s - scale) < 0.01 && canvas.width === Math.round(W * s)) return;
    scale = s;
    canvas.width = Math.round(W * s);
    canvas.height = Math.round(H * s);
  }

  async function sprite(path) {
    if (!images.has(path)) {
      images.set(path, loadImage(`assets/${path}`).then((img) => rasterize(img, Math.max(1, Math.min(2, scale)))));
    }
    return images.get(path);
  }

  const ctx = {
    W, H, audio, fx, keys: new Set(),
    get narrow() { return narrow; },
    best: (score) => store.best(meta.id, level, score),
    get level() { return level === FREE ? meta.free.from ?? 3 : level; },
    // 無限模式：沒有過關，玩到輸為止。score 回報成績，馬上記下來，中途離開也算
    get free() { return level === FREE; },
    score(n) {
      if (n <= score) return;
      if (before && score <= before && n > before) { audio.step(); fx.sparkle(W / 2, H / 3, 8, 200); ctx.say(`破紀錄了！原本是 ${amount(before)}。`); }
      score = n;
      store.record(meta.id, n);
      ctx.setProgress(before ? n / before : 0);
      markLevels();
    },
    get scale() { return scale; },
    img: null,
    event,
    brush: (r) => (narrow ? r * 1.35 : r),
    say(t) { if (t !== lastSay) { $('say').textContent = t; lastSay = t; } },
    setProgress(v) {
      const pct = Math.floor(clamp(v) * 100); // 沒做完就不能顯示 100
      if (pct === lastPct) return;
      lastPct = pct;
      $('progress').firstElementChild.style.transform = `scaleX(${pct / 100})`;
      $('progress').setAttribute('aria-valuenow', pct);
    },
    setSteps(steps) {
      $('steps').hidden = false;
      $('steps').replaceChildren(...steps.map((s) => {
        const li = document.createElement('li');
        const img = new Image(40, 40);
        img.src = `assets/${s.icon.includes('/') ? s.icon : `tools/${s.icon}`}.svg`;
        img.alt = '';
        li.append(img, s.label);
        return li;
      }));
    },
    setStep(i) {
      [...$('steps').children].forEach((li, k) => {
        li.classList.toggle('done', k < i);
        if (k === i) li.setAttribute('aria-current', 'step');
        else li.removeAttribute('aria-current');
      });
    },
    finish(words = '全部弄好了。') {
      if (level === FREE) { ctx.fail(words); return; }
      if (finished) return;
      finished = true;
      [...$('steps').children].forEach((li) => { li.classList.add('done'); li.removeAttribute('aria-current'); });
      ctx.setProgress(1);
      ctx.say(words);
      audio.done();
      store.pass(meta.id, level);
      markLevels();
      setTimeout(review, 1600);
      for (let i = 0; i < 14; i++) setTimeout(() => fx.sparkle(W / 2, H / 2, 3, 330), i * 90);
      const mine = run;
      setTimeout(() => {
        if (mine !== run) return;
        const last = level === meta.levels.length - 1;
        $('finish-next').textContent = last
          ? '最難的一關也過了，今天可以好好休息。'
          : `${meta.named ? '下一個難度是' : `第 ${level + 2} 關是`}「${meta.levels[level + 1]}」，要停在這裡也很好。`;
        $('finish-title').textContent = '舒服多了';
        $('finish-face').src = 'assets/ui/mascot-happy.svg';
        $('next').textContent = last ? (meta.named ? `回到${meta.levels[0]}` : '回第 1 關') : meta.named ? `挑戰${meta.levels[level + 1]}` : '下一關';
        $('again').hidden = false;
        $('finish').hidden = false;
        $('panel').classList.add('over');
      }, 1500);
    },
    // 會輸的遊戲用：words 說明怎麼輸的，按一下就能馬上再來
    fail(words) {
      if (finished) return;
      finished = true;
      lost = true;
      ctx.say(words);
      audio.fail();
      const mine = run;
      setTimeout(() => {
        if (mine !== run) return;
        const free = level === FREE;
        const top = free && score > before;
        $('finish-title').textContent = !free ? '差一點點' : top ? `新紀錄！${amount(score)}` : `這次 ${amount(score)}`;
        $('finish-next').textContent = !free ? words : `${words}${top ? (before ? `原本的紀錄是 ${amount(before)}。` : '') : `最高紀錄是 ${amount(before)}。`}`;
        $('finish-face').src = top ? 'assets/ui/mascot-happy.svg' : 'assets/ui/mascot.svg';
        $('next').textContent = free ? '再來一次' : '再試一次';
        if (free) setTimeout(review, 600);
        $('again').hidden = true;
        $('finish').hidden = false;
        $('panel').classList.add('over');
      }, 900);
    },
  };

  const amount = (n) => `${n.toLocaleString('en-US')} ${meta.free.unit}`;
  function markLevels() {
    if (meta.free) {
      const top = store.record(meta.id);
      $('free').setAttribute('aria-pressed', String(level === FREE));
      $('free').lastElementChild.textContent = top ? `最高 ${amount(top)}` : meta.free.tip;
    }
    const passed = store.passed(meta.id);
    $('level-name').textContent = level === FREE ? `無限模式　${meta.free.tip}` : meta.named ? '選難度' : title(level);
    [...$('levels').children].forEach((b, i) => {
      const done = passed.includes(i);
      b.setAttribute('aria-pressed', String(i === level));
      b.classList.toggle('done', done);
      b.setAttribute('aria-label', `${title(i)}${done ? '，已完成' : ''}`);
    });
  }

  const cursors = new Map();
  async function load(lv) {
    const mine = ++run;
    level = lv;
    finished = false;
    lost = false;
    score = 0;
    before = meta.free ? store.record(meta.id) : 0;
    game = null;
    ctx.keys.clear();
    audio.silence();
    fx.list = [];
    $('finish').hidden = true;
    $('panel').classList.remove('over');
    $('steps').hidden = true;
    $('steps').replaceChildren();
    $('undo').hidden = true;
    $('loading').hidden = false;
    $('loading').textContent = '準備中';
    ctx.setProgress(0);
    markLevels();
    history.replaceState(null, '', `?g=${meta.id}&lv=${lv === FREE ? 'free' : lv + 1}`);
    fit();
    try {
      const mod = await import(`../games/${meta.id}.js`);
      const { assets = [], tools = [] } = mod.needs(ctx.level, ctx.free);
      const pics = {};
      await Promise.all([
        ...assets.map(async (a) => { pics[a] = await sprite(a); }),
        ...tools.map(async (t) => { cursors.set(t, await sprite(`tools/${t}.svg`)); }),
      ]);
      if (mine !== run) return;
      ctx.img = (name) => pics[name];
      ctx.rand = rng((Date.now() ^ (lv * 7919)) >>> 0);
      // 上一局排好的收尾如果晚到，不能算到這一局頭上
      const own = Object.create(ctx);
      own.finish = (words) => { if (mine === run) ctx.finish(words); };
      if (ctx.free) own.setProgress = () => {}; // 無限模式的進度條由 score 控制
      own.fail = (words) => { if (mine === run) ctx.fail(words); };
      game = mod.default(own);
      idle = Boolean(game.timed);
      $('hint').hidden = !game.hint;
      $('undo').hidden = !game.undo;
      if (params.has('debug')) window.__game = game; // 給 tests/autoplay.js 用
      $('loading').hidden = true;
      broken = false;
      healed(true);
    } catch (err) {
      console.error(err);
      if (mine !== run) return;
      broken = true;
      // 最常見的原因是網站剛更新、手上還有舊檔，重新整理一次就會拿到同一版
      if (navigator.onLine && !healed()) {
        location.reload();
        return;
      }
      $('loading').textContent = navigator.onLine
        ? '這一關沒有載入成功，按「重來」再試一次。'
        : '現在沒有網路，連上之後按「重來」。';
    }
  }

  // 自動重新整理只做一次，免得一直轉圈。回傳是不是已經試過；ok 表示載入成功，可以重算
  function healed(ok = false) {
    try {
      const tried = sessionStorage.getItem('healed') === '1';
      if (ok) sessionStorage.removeItem('healed');
      else sessionStorage.setItem('healed', '1');
      return tried;
    } catch {
      return true;
    }
  }

  // 載入失敗的模組瀏覽器會記住，要重新整理才會真的再抓一次（關卡在網址裡，不會跑掉）
  const restart = () => (broken ? location.reload() : load(level));

  // endless：過關之後還想繼續玩的（像史萊姆）
  const playing = () => !finished || game?.endless;

  function locate(e) {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2 && !p.down && !idle && playing() && game?.alt) {
      e.preventDefault();
      audio.unlock();
      [p.x, p.y] = locate(e);
      game.alt(p); // 右鍵
      return;
    }
    if (p.down || e.button > 0) return;
    e.preventDefault();
    audio.unlock();
    canvas.setPointerCapture?.(e.pointerId);
    [p.x, p.y] = locate(e);
    Object.assign(p, { down: true, inside: true, id: e.pointerId, touch: e.pointerType === 'touch' });
    if (idle) { idle = false; audio.click(); return; }
    p.segs.push([p.x, p.y, p.x, p.y]);
    if (playing()) game?.down?.(p);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (p.down && e.pointerId !== p.id) return;
    const [x, y] = locate(e);
    p.inside = true;
    p.touch = e.pointerType === 'touch';
    if (p.down) p.segs.push([p.x, p.y, x, y]);
    p.dx = x - p.x;
    p.dy = y - p.y;
    p.x = x;
    p.y = y;
    if (playing()) game?.move?.(p);
  });
  const release = (e) => {
    if (!p.down || e.pointerId !== p.id) return;
    p.down = false;
    if (playing()) game?.up?.(p);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => { if (!p.down) p.inside = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // 鍵盤：遊戲用 keys 列出要用的鍵，key(code) 收到按下的瞬間，按住的在 ctx.keys
  window.addEventListener('keydown', (e) => {
    if (!game?.keys?.includes(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' && e.target.closest?.('button, a, input')) return;
    e.preventDefault();
    if (e.repeat || !playing()) return;
    audio.unlock();
    if (idle) { idle = false; return; }
    ctx.keys.add(e.code);
    game.key?.(e.code);
  });
  window.addEventListener('keyup', (e) => {
    if (ctx.keys.delete(e.code) && playing()) game?.keyUp?.(e.code);
  });
  window.addEventListener('blur', () => ctx.keys.clear());

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (game) {
      if (p.down && !p.segs.length) p.segs.push([p.x, p.y, p.x, p.y]);
      const travelled = p.segs.reduce((s, [a, b, c, d]) => s + Math.hypot(c - a, d - b), 0);
      p.speed += (travelled / dt - p.speed) * 0.3;
      if (!idle) game.update?.(dt, p);
      fx.update(dt);
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, W, H);
      game.draw(g);
      fx.draw(g);
      if (idle) {
        shade(g);
        text(g, p.touch ? '點一下開始' : '按一下開始', W / 2, H / 2, { size: 64 });
        text(g, title(level), W / 2, H / 2 + 62, { size: 30 });
      }
      const tool = playing() ? game.cursor : null;
      const showTool = tool && !idle && (p.touch ? p.down : p.inside);
      const cursor = !playing() ? 'default' : idle ? 'pointer' : tool ? 'none' : game.css || 'pointer';
      if (cursor !== lastCursor) canvas.style.cursor = lastCursor = cursor;
      if (showTool && cursors.has(tool)) {
        const wob = p.down ? Math.sin(now / 28) * 2.5 : 0;
        const k = 1.15;
        g.drawImage(cursors.get(tool), p.x - 16 * k + wob, p.y - 16 * k, 128 * k, 128 * k);
      }
    }
    p.segs = [];
    audio.frame();
    requestAnimationFrame(frame);
  }

  const setMuteLabel = () => {
    $('mute').textContent = audio.muted ? '聲音：關' : '聲音：開';
    $('mute').setAttribute('aria-pressed', String(audio.muted));
  };
  setMuteLabel();
  $('mute').addEventListener('click', () => {
    audio.setMute(!audio.muted);
    store.mute = audio.muted;
    setMuteLabel();
  });
  $('restart').addEventListener('click', restart);
  $('again').addEventListener('click', () => load(level));
  $('next').addEventListener('click', () => {
    if (lost) event('retry');
    load(lost ? level : (level + 1) % meta.levels.length);
  });
  $('hint').addEventListener('click', () => {
    if (!playing()) return;
    game?.hint?.();
    event('hint');
  });
  $('undo').addEventListener('click', () => { if (!finished) game?.undo?.(); });
  // 過關後選擇回大廳也值得一枚成就
  document.querySelector('.bar-home').addEventListener('click', () => { if (finished && !lost) store.happen('stop'); });
  review();
  $('free').hidden = !meta.free;
  $('free').addEventListener('click', () => load(FREE));
  $('levels').classList.toggle('named', Boolean(meta.named));
  $('levels').replaceChildren(...meta.levels.map((name, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = meta.named ? name : i + 1;
    b.title = name;
    b.addEventListener('click', () => load(i));
    return b;
  }));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    audio.silence();
    if (game?.timed && !finished) idle = true;
  });
  new ResizeObserver(fit).observe(canvas);

  const cat = CATEGORIES.find((c) => c.id === meta.cat);
  const same = gamesIn(meta.cat).filter((x) => x.id !== meta.id);
  const others = GAMES.filter((x) => x.cat !== meta.cat);
  const mix = [...same, ...rng(Date.now()).shuffle(others)].slice(0, 6);
  $('more-title').textContent = `更多${cat.name}和其他遊戲`;
  $('more').replaceChildren(...mix.map((x) => gameTile(x)));

  await load(level);
  requestAnimationFrame(frame);
}
