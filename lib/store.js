const STALE_MS = 3 * 3600e3;

export function createStore(now = Date.now) {
  const entries = new Map();
  const get = (key) => entries.get(key) ?? { data: null, error: null };
  return {
    get,
    set: (key, data) => entries.set(key, { data, error: null }),
    fail: (key, error) => entries.set(key, { data: get(key).data, error }),
    // For electricity entries only.
    status(key) {
      const { data, error } = get(key);
      if (!data) return error ? 'unavailable' : 'waiting';
      if (!data.asOf) return 'unavailable';
      return now() - Date.parse(data.asOf) > STALE_MS ? 'stale' : 'live';
    },
  };
}

export function createQueue(items) {
  const list = [...items];
  return {
    next() { const x = list.shift(); list.push(x); return x; },
    bump(x) { const i = list.indexOf(x); if (i > 0) list.unshift(...list.splice(i, 1)); },
  };
}
