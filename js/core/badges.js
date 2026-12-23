import { BADGES } from '../../games/badges.js';
import { store } from './store.js';

export const earned = () => store.badges;

// 重新檢查所有條件，新拿到的記下來並排隊等著顯示
export function review() {
  const state = store.state;
  const fresh = BADGES.filter((b) => {
    if (state.badges.includes(b.id)) return false;
    const [have, need] = b.progress(state);
    return have >= need;
  }).map((b) => b.id);
  if (fresh.length) store.award(fresh);
  announce();
}

export function event(name) {
  if (store.state.events.includes(name)) return;
  store.happen(name);
  review();
}

export function badgeIcon(badge) {
  const span = document.createElement('span');
  span.className = `medal${badge.photo ? ' photo' : ''}`;
  const img = new Image();
  img.src = `assets/${badge.icon}`;
  img.alt = '';
  span.append(img);
  return span;
}

let busy = false;
// 一次顯示一枚，不擋操作
async function announce() {
  if (busy) return;
  busy = true;
  for (let id = store.nextNews(); id; id = store.nextNews()) {
    const badge = BADGES.find((b) => b.id === id);
    if (!badge) continue;
    let box = document.getElementById('toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toast';
      box.setAttribute('role', 'status');
      document.body.append(box);
    }
    const text = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = `拿到成就：${badge.name}`;
    const how = document.createElement('span');
    how.textContent = badge.how;
    text.append(name, how);
    box.replaceChildren(badgeIcon(badge), text);
    box.classList.add('show');
    await new Promise((r) => setTimeout(r, 3200));
    box.classList.remove('show');
    await new Promise((r) => setTimeout(r, 350));
  }
  busy = false;
}
