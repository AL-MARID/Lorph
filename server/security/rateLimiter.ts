import type { Request, Response, NextFunction } from 'express';

interface BucketRecord {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, BucketRecord>();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.cleanupInterval = setInterval(() => this.prune(), 60_000);
    if (typeof this.cleanupInterval.unref === 'function') {
      this.cleanupInterval.unref();
    }
  }

  public check(key: string, maxRequests: number, windowMs: number): {
    allowed: boolean;
    remaining: number;
    retryAfterMs: number;
  } {
    const now = Date.now();
    const cutoff = now - windowMs;
    const record = this.buckets.get(key) || { timestamps: [] };
    record.timestamps = record.timestamps.filter((t) => t > cutoff);

    if (record.timestamps.length >= maxRequests) {
      const oldest = record.timestamps[0] || now;
      const retryAfterMs = Math.max(100, oldest + windowMs - now);
      this.buckets.set(key, record);
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    record.timestamps.push(now);
    this.buckets.set(key, record);
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - record.timestamps.length),
      retryAfterMs: 0,
    };
  }

  public middleware(bucketName: string, maxRequests: number, windowMs: number) {
    return (req: Request, res: Response, next: NextFunction) => {
      const ip = String(req.ip || req.socket.remoteAddress || 'local');
      const result = this.check(`${bucketName}:${ip}`, maxRequests, windowMs);
      if (!result.allowed) {
        const retrySec = Math.ceil(result.retryAfterMs / 1000);
        res.setHeader('Retry-After', String(retrySec));
        return res.status(429).json({
          error: `Rate limit exceeded for ${bucketName}. Retry in ${retrySec}s.`,
          code: 'RATE_LIMITED',
          retryAfterMs: result.retryAfterMs,
        });
      }
      next();
    };
  }

  private prune() {
    const cutoff = Date.now() - 10 * 60_000;
    for (const [k, rec] of this.buckets.entries()) {
      rec.timestamps = rec.timestamps.filter((t) => t > cutoff);
      if (rec.timestamps.length === 0) {
        this.buckets.delete(k);
      }
    }
  }

  public reset() {
    this.buckets.clear();
  }
}

export const rateLimiter = new SlidingWindowRateLimiter();
