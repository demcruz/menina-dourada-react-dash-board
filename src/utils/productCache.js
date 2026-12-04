const CACHE_KEY = 'md_products_cache';
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Returns cached products for a given page/size combo, or null if expired/missing.
 */
export function getCachedProducts(page, size) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    const now = Date.now();

    if (now > parsed.expiration) {
      localStorage.removeItem(CACHE_KEY);
      return null;
    }

    // Cache is keyed by "page:size"
    const key = `${page}:${size}`;
    return parsed.entries?.[key] ?? null;
  } catch {
    localStorage.removeItem(CACHE_KEY);
    return null;
  }
}

/**
 * Stores product response data in cache for a given page/size combo.
 */
export function setCachedProducts(page, size, data) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    let parsed = null;

    if (raw) {
      parsed = JSON.parse(raw);
      // If the existing cache is expired, start fresh
      if (Date.now() > parsed.expiration) {
        parsed = null;
      }
    }

    const expiration = Date.now() + CACHE_TTL;
    const entries = parsed?.entries ?? {};
    const key = `${page}:${size}`;
    entries[key] = data;

    localStorage.setItem(CACHE_KEY, JSON.stringify({ expiration, entries }));
  } catch {
    // If storage is full or fails, silently continue without caching
  }
}

/**
 * Invalidates the entire product cache.
 * Call after create, update, or delete operations.
 */
export function invalidateProductCache() {
  localStorage.removeItem(CACHE_KEY);
}
