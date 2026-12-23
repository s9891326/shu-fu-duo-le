export function gameTile(game) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'game';
  a.dataset.cat = game.cat;
  a.href = `play.html?g=${game.id}`;
  const img = new Image(400, 300);
  img.src = `assets/thumbs/${game.id}.svg`;
  img.alt = '';
  img.loading = 'lazy';
  const name = document.createElement('strong');
  name.textContent = game.name;
  const desc = document.createElement('span');
  desc.textContent = game.desc;
  a.append(img, name, desc);
  li.append(a);
  return li;
}
