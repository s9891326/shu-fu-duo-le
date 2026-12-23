const KEY = 'shu-fu-duo-le.v1';
const blank = { recent: [], mute: false };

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
  get mute() { return read().mute; },
  set mute(v) { write({ mute: v }); },
};
