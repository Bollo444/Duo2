/**
 * Server-side in-memory TTL caches for the live GIF search pipeline.
 *
 * otakugifs' CDN can pass a Range probe yet still fail in the browser, and
 * every repeat search used to re-fetch + re-probe every URL. This module
 * provides three bounded, expiring caches:
 *
 *  - verifiedUrls: URLs that passed a probe. Warm for 30 min — repeat
 *    searches skip re-probing them entirely.
 *  - failedUrls: URLs that failed/timed out. Kept for a short 3 min window
 *    so a flaky CDN gets a chance to recover before we probe them again.
 *  - searches: per-query results, warm for 60 s — an identical repeat query
 *    never touches otakugifs or the CDN at all.
 *
 * Everything is process-local (no persistence, no cross-instance sharing),
 * with a hard size cap per layer so it can't grow unbounded.
 */

export interface TtlCacheEntry<T> {
  value: T;
  expiresAt: number;
}

/** Minimal bounded TTL cache. Entries are lazy-expired on read; when the
 * cache exceeds `maxEntries`, the oldest entry is evicted. */
export class TtlCache<T = unknown> {
  private readonly entries = new Map<string, TtlCacheEntry<T>>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries: number = 500,
  ) {}

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      // Lazy expiry — drop stale entries as they're touched
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  /** True when the key is present and unexpired. */
  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  set(key: string, value: T): void {
    this.entries.delete(key); // refresh position for LRU-style eviction
    this.entries.set(key, { value, expiresAt: Date.now() + this.ttlMs });

    if (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
  }

  get size(): number {
    return this.entries.size;
  }
}

export interface GifSearchPayload {
  results: unknown[];
  source: string;
  query: string;
}

const VERIFIED_TTL_MS = 30 * 60 * 1000; // 30 min
const FAILED_TTL_MS = 3 * 60 * 1000; // 3 min cooldown before re-probing
const SEARCH_TTL_MS = 60 * 1000; // 60 s — enough for debounced typing bursts

export class GifCache {
  private readonly verifiedUrls = new TtlCache<boolean>(VERIFIED_TTL_MS);
  private readonly failedUrls = new TtlCache<boolean>(FAILED_TTL_MS);
  private readonly searches = new TtlCache<GifSearchPayload>(SEARCH_TTL_MS);

  /** True when this URL is known-good and warm — skip re-probing. */
  isVerified(url: string): boolean {
    return this.verifiedUrls.has(url);
  }

  markVerified(url: string): void {
    this.verifiedUrls.set(url, true);
  }

  /** True when this URL recently failed and should be skipped this round. */
  isFailed(url: string): boolean {
    return this.failedUrls.has(url);
  }

  markFailed(url: string): void {
    this.failedUrls.set(url, true);
  }

  /** Cached results for a query key, or undefined on miss/expiry. */
  getSearch(key: string): GifSearchPayload | undefined {
    return this.searches.get(key);
  }

  setSearch(key: string, payload: GifSearchPayload): void {
    this.searches.set(key, payload);
  }

  get stats() {
    return {
      verifiedUrls: this.verifiedUrls.size,
      failedUrls: this.failedUrls.size,
      searches: this.searches.size,
    };
  }
}

/** Process-wide singleton cache shared by all requests. */
export const gifCache = new GifCache();
