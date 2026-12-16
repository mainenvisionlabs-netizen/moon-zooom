const FRESH_SECONDS = 3600;
const STALE_SECONDS = 86400;
const memory = new Map();
const refreshing = new Set();

function remember(key, value, now) {
  memory.set(key, {
    value,
    freshUntil: now + FRESH_SECONDS * 1000,
    staleUntil: now + (FRESH_SECONDS + STALE_SECONDS) * 1000,
  });
  return value;
}

function revalidate(key, loader) {
  if (refreshing.has(key)) return;
  refreshing.add(key);
  Promise.resolve()
    .then(() => loader())
    .then((value) => remember(key, value, Date.now()))
    .catch(() => {})
    .finally(() => refreshing.delete(key));
}

export async function cached(key, loader, { refresh = false, now = Date.now() } = {}) {
  if (!refresh) {
    const hit = memory.get(key);
    if (hit?.freshUntil > now) return hit.value;
    if (hit?.staleUntil > now) {
      revalidate(key, loader);
      return hit.value;
    }
  }
  return remember(key, await loader(), now);
}

export function clearCache() {
  memory.clear();
  refreshing.clear();
}

export const CACHE_WINDOW_SECONDS = FRESH_SECONDS;
