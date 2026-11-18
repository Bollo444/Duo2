import { Request, Response, NextFunction } from 'express';

interface RateLimitOptions {
  windowMs: number;
  max: number;
  message?: string;
  /** Namespace so different endpoints never share a bucket. */
  name?: string;
  /** Bucket key. Defaults to the authenticated user, then client IP. */
  key?: (req: Request) => string;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 50_000;

/**
 * In-memory fixed-window rate limiter.
 *
 * Buckets are keyed per namespace + authenticated user when available so one
 * caller cannot exhaust the quota for everyone behind a shared reverse-proxy
 * address, and heavy use of one endpoint cannot starve another (the limiter
 * map used to be global, which let db reads consume the /api/ai budget).
 */
export function rateLimit(options: RateLimitOptions) {
  const { windowMs, max, message = 'Too many requests, please try again later.', key, name = 'api' } = options;

  return (req: Request, res: Response, next: NextFunction) => {
    if (buckets.size > MAX_BUCKETS) {
      const now = Date.now();
      for (const [bucketKey, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(bucketKey);
      }
    }

    const bucketKey = `${name}:${key ? key(req) : req.auth ? `user:${req.auth.user.id}` : `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`}`;
    const now = Date.now();

    const bucket = buckets.get(bucketKey);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    bucket.count += 1;
    if (bucket.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      res.status(429).json({ error: message });
      return;
    }

    next();
  };
}

// Periodically prune expired buckets to keep memory bounded
const PRUNE_INTERVAL_MS = 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, PRUNE_INTERVAL_MS).unref();
