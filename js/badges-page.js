import { BADGES } from '../games/badges.js';
import { badgeIcon, review } from './core/badges.js';
import { store } from './core/store.js';

review();
const state = store.state;
const has = (b) => state.badges.includes(b.id);
document.getElementById('count').textContent = `收集到 ${BADGES.filter(has).length} 枚，一共 ${BADGES.length} 枚。`;

for (const title of [...new Set(BADGES.map((b) => b.group))]) {
  const section = document.createElement('section');
  section.className = 'group';
  const h = document.createElement('h2');
  h.textContent = title;
  const ul = document.createElement('ul');
  ul.className = 'medals';
  for (const b of BADGES.filter((x) => x.group === title)) {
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
