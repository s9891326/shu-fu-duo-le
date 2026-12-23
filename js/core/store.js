const KEY = 'shu-fu-duo-le.v1';
const blank = { recent: [], mute: false, passed: {}, events: [], badges: [], news: [] };

function read() {
  try {
    return { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...blank };
  }
}

function write(patch) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
  } catch { /* 無痕模式可能不給存，沒關係 */ }
}

export const store = {
  get recent() { return read().recent; },
  visit(id) { write({ recent: [id, ...read().recent.filter((x) => x !== id)].slice(0, 6) }); },
  passed(id) { return read().passed[id] || []; },
  pass(id, level) {
    const { passed } = read();
    write({ passed: { ...passed, [id]: [...new Set([...(passed[id] || []), level])] } });
  },
  get state() { return read(); },
  get badges() { return read().badges; },
  happen(name) { write({ events: [...new Set([...read().events, name])] }); },
  award(ids) {
    const { badges, news } = read();
    write({ badges: [...badges, ...ids], news: [...news, ...ids] });
  },
  nextNews() {
    const { news } = read();
    if (news.length) write({ news: news.slice(1) });
    return news[0];
  },
  get mute() { return read().mute; },
  set mute(v) { write({ mute: v }); },
};
