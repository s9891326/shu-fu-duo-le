import { thumbOf } from '../../games/registry.js';

export function gameTile(game) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'game';
  a.dataset.cat = game.cat;
  a.href = `play.html?g=${game.id}`;
  const img = new Image(400, 300);
  img.src = `assets/${thumbOf(game)}`;
  img.alt = '';
  img.loading = 'lazy';
  const name = document.createElement('strong');
  name.textContent = game.name;
  const desc = document.createElement('span');
  desc.textContent = game.desc;
  a.append(img, name, desc);
  if (game.free) {
    const mark = document.createElement('i');
    mark.textContent = '無限模式';
    a.append(mark);
  }
  li.append(a);
  return li;
}
