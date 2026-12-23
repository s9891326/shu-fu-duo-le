import { CATEGORIES, GAMES, gameById, searchGames } from '../games/registry.js';
import { BADGES } from '../games/badges.js';
import { event, review } from './core/badges.js';
import { Layer } from './core/layer.js';
import { store } from './core/store.js';
import { mud } from './core/textures.js';
import { gameTile } from './core/tile.js';
import { rng, W, H } from './core/util.js';

const $ = (id) => document.getElementById(id);
const filled = CATEGORIES.filter((c) => GAMES.some((g) => g.cat === c.id));

function group(title, blurb, games, cls = '') {
  const s = document.createElement('section');
  s.className = `group ${cls}`;
  const head = document.createElement('header');
  const h = document.createElement('h2');
  h.textContent = title;
  head.append(h);
  if (blurb) {
    const p = document.createElement('p');
    p.textContent = blurb;
    head.append(p);
  }
  const ul = document.createElement('ul');
  ul.className = 'shelf';
  ul.append(...games.map(gameTile));
  s.append(head, ul);
  return s;
}

function render() {
  const query = $('q').value;
  const hash = location.hash.slice(1);
  const cat = filled.some((c) => c.id === hash) ? hash : '';
  const found = searchGames(query).filter((g) => !cat || g.cat === cat);
  const out = [];
  const recent = store.recent.map(gameById).filter(Boolean);
  if (!cat && !query.trim() && recent.length) out.push(group('最近玩過', '', recent, 'recent'));
  for (const c of filled) {
    const games = found.filter((g) => g.cat === c.id);
    if (games.length) out.push(group(c.name, c.blurb, games));
  }
  $('sections').replaceChildren(...out);
  $('empty').hidden = found.length > 0;
  for (const a of $('cats').querySelectorAll('a')) {
    if (a.dataset.cat === cat) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  }
}

function renderCats() {
  const all = [{ id: '', name: '全部', icon: 'assets/ui/favicon.svg' }, ...filled];
  $('cats').replaceChildren(...all.map((c) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = `#${c.id}`;
    a.dataset.cat = c.id;
    const img = new Image(36, 36);
    img.src = c.icon;
    img.alt = '';
    const n = document.createElement('span');
    n.textContent = c.id ? GAMES.filter((g) => g.cat === c.id).length : GAMES.length;
    a.append(img, c.name, n);
    a.addEventListener('click', (e) => {
      e.preventDefault();
      history.replaceState(null, '', c.id ? `#${c.id}` : location.pathname);
      render();
    });
    li.append(a);
    return li;
  }));
}

renderCats();
render();
review();
showCount();
function showCount() { $('badge-count').textContent = `${store.badges.length} / ${BADGES.length}`; }
window.addEventListener('hashchange', render);
window.addEventListener('pageshow', (e) => { if (e.persisted) { render(); review(); showCount(); } });
$('q').addEventListener('input', render);
$('search').addEventListener('submit', (e) => e.preventDefault());
$('lucky').addEventListener('click', (e) => {
  const pool = GAMES.filter((g) => g.id !== store.recent[0]);
  e.currentTarget.href = `play.html?g=${pool[Math.floor(Math.random() * pool.length)].id}`;
});

// ---------- 髒招牌 ----------
const sign = $('sign');
const canvas = $('grime');
const g = canvas.getContext('2d');
let grime;
let last = null;
let fading = 0;

function dirty() {
  const w = Math.round(sign.clientWidth);
  const h = Math.round(sign.clientHeight);
  canvas.width = w;
  canvas.height = h;
  grime = new Layer({
    w, h, cell: 14,
    paint(tg) {
      const k = Math.max(w / W, h / H, 0.6);
      tg.save();
      tg.scale(k, k);
      mud(tg, rng(7), { film: 0.55, blobs: 34, colors: ['#6B5A3C', '#54452C', '#857250'] });
      tg.restore();
    },
  });
  draw();
}
function draw() {
  g.clearRect(0, 0, canvas.width, canvas.height);
  grime.draw(g);
}
function wipe(e) {
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  if (last && !fading) {
    grime.stroke(last[0], last[1], x, y, Math.max(34, r.height * 0.2), 0.5);
    draw();
    if (grime.progress() > 0.82) {
      fading = 1;
      requestAnimationFrame(fade);
    }
  }
  last = [x, y];
}
function fade() {
  grime.settle(0.12, 'erase');
  draw();
  fading++;
  if (fading < 45) { requestAnimationFrame(fade); return; }
  g.clearRect(0, 0, canvas.width, canvas.height);
  sign.classList.add('clean');
  $('sign-text').textContent = '乾淨了，舒服多了。挑一款來玩吧。';
  $('mascot').src = 'assets/ui/mascot-happy.svg';
  event('sign');
  showCount();
}
canvas.addEventListener('pointermove', wipe);
canvas.addEventListener('pointerdown', (e) => { last = null; wipe(e); });
canvas.addEventListener('pointerleave', () => { last = null; });
let width = sign.clientWidth;
window.addEventListener('resize', () => {
  if (sign.clientWidth === width || sign.classList.contains('clean') || fading) return;
  width = sign.clientWidth;
  dirty();
});
dirty();
