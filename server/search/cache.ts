import { isPartial, type PlaceSearchProvider } from './types.ts';

/**
 * Wraps a provider with a small in-memory cache, so repeated searches (and
 * typing back over the same text) don't spend free-tier credits. Empty or
 * partial answers are not kept.
 */
export function withCache(
  provider: PlaceSearchProvider,
  opts: { maxEntries?: number; ttlMs?: number } = {},
): PlaceSearchProvider {
  const maxEntries = opts.maxEntries ?? 500;
  const ttlMs = opts.ttlMs ?? 24 * 60 * 60 * 1000;
  const cache = new Map<string, { at: number; value: Awaited<ReturnType<PlaceSearchProvider['search']>> }>();

  return {
    ...provider,
    async search(q, signal) {
      const key = JSON.stringify([q.text.trim().toLowerCase(), q.near, q.radiusMeters, q.limit]);
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < ttlMs) {
        cache.delete(key); // refresh LRU position
        cache.set(key, hit);
        return hit.value;
      }
      const value = await provider.search(q, signal);
      // Don't remember "nothing found" or a search that was cut short: a retry may do better.
      if (value.length === 0 || isPartial(value)) return value;
      cache.set(key, { at: Date.now(), value });
      if (cache.size > maxEntries) cache.delete(cache.keys().next().value!);
      return value;
    },
  };
}
