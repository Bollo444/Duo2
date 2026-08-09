import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TtlCache, GifCache } from './gifCache';

describe('TtlCache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stores and retrieves values before expiry', () => {
    const cache = new TtlCache<number>(10_000);
    cache.set('a', 1);
    expect(cache.get('a')).toBe(1);
    expect(cache.has('a')).toBe(true);
  });

  it('expires entries after the TTL', () => {
    const cache = new TtlCache<number>(10_000);
    cache.set('a', 1);
    vi.advanceTimersByTime(10_001);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.has('a')).toBe(false);
  });

  it('evicts the oldest entry when over capacity', () => {
    const cache = new TtlCache<number>(60_000, 2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3); // evicts 'a'
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe(2);
    expect(cache.get('c')).toBe(3);
    expect(cache.size).toBe(2);
  });

  it('re-set refreshes an entry position and value', () => {
    const cache = new TtlCache<number>(60_000, 2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('a', 10); // refresh 'a' -> evicts 'b' next
    cache.set('c', 3);
    expect(cache.get('a')).toBe(10);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBe(3);
  });
});

describe('GifCache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tracks verified URLs', () => {
    const cache = new GifCache();
    expect(cache.isVerified('https://cdn/x.gif')).toBe(false);
    cache.markVerified('https://cdn/x.gif');
    expect(cache.isVerified('https://cdn/x.gif')).toBe(true);
    expect(cache.isFailed('https://cdn/x.gif')).toBe(false);
  });

  it('tracks failed URLs with a short cooldown', () => {
    const cache = new GifCache();
    cache.markFailed('https://cdn/dead.gif');
    expect(cache.isFailed('https://cdn/dead.gif')).toBe(true);
    // 3 min cooldown expires
    vi.advanceTimersByTime(3 * 60 * 1000 + 1);
    expect(cache.isFailed('https://cdn/dead.gif')).toBe(false);
  });

  it('caches and returns search payloads', () => {
    const cache = new GifCache();
    const payload = { results: [{ id: 'x' }], source: 'live_gif_server', query: 'kiss' };
    expect(cache.getSearch('kiss|12')).toBeUndefined();
    cache.setSearch('kiss|12', payload);
    expect(cache.getSearch('kiss|12')).toEqual(payload);
  });

  it('expires search payloads after 60s', () => {
    const cache = new GifCache();
    cache.setSearch('kiss|12', { results: [], source: 'live_gif_server', query: 'kiss' });
    vi.advanceTimersByTime(60_001);
    expect(cache.getSearch('kiss|12')).toBeUndefined();
  });

  it('reports stats across all three layers', () => {
    const cache = new GifCache();
    cache.markVerified('https://cdn/good.gif');
    cache.markFailed('https://cdn/bad.gif');
    cache.setSearch('love|12', { results: [], source: 'live_gif_server', query: 'love' });
    expect(cache.stats).toEqual({
      verifiedUrls: 1,
      failedUrls: 1,
      searches: 1,
    });
  });
});
