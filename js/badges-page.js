import { BADGES } from '../games/badges.js';
import { badgeIcon, review } from './core/badges.js';
import { store } from './core/store.js';

review();
const state = store.state;
const has = (b) => state.badges.includes(b.id);
document.getElementById('count').textContent = `收集到 ${BADGES.filter(has).length} 枚，一共 ${BADGES.length} 枚。`;

// 還沒拿到、但進度最多的幾枚排在最前面
const share = (b) => { const [have, need] = b.progress(state); return need > 1 ? have / need : 0; };
const close = BADGES.filter((b) => !has(b) && share(b) >= 0.4).sort((a, b) => share(b) - share(a)).slice(0, 5);
const groups = [...new Set(BADGES.map((b) => b.group))].map((title) => [title, BADGES.filter((b) => b.group === title)]);
if (close.length) groups.unshift(['快拿到了', close]);

for (const [title, list] of groups) {
  const section = document.createElement('section');
  section.className = 'group';
  const h = document.createElement('h2');
  h.textContent = title;
  if (list !== close) {
    const small = document.createElement('small');
    small.textContent = `${list.filter(has).length} / ${list.length}`;
    h.append(' ', small);
  }
  const ul = document.createElement('ul');
  ul.className = 'medals';
  for (const b of list) {
    const li = document.createElement('li');
    li.classList.toggle('got', has(b));
    const name = document.createElement('strong');
    name.textContent = b.name;
    const how = document.createElement('span');
    how.textContent = b.how;
    li.append(badgeIcon(b), name, how);
    const [have, need] = b.progress(state);
    const note = document.createElement('em');
    note.textContent = has(b) ? '已收集' : need > 1 ? `${have} / ${need}` : '還沒拿到';
    li.append(note);
    ul.append(li);
  }
  section.append(h, ul);
  document.getElementById('list').append(section);
}
