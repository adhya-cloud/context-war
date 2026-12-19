/**
 * Small in-memory sliding-window limiter. On serverless hosts each instance keeps its own counters,
 * so this is a best-effort guard against accidental or casual abuse, not a hard quota.
 */
const buckets = new Map<string, number[]>();

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

export function checkRateLimit(request: Request, name: string, limit: number, windowMs = 60_000, now = Date.now()): { ok: boolean; retryAfterSec: number } {
  const key = name + ":" + clientKey(request);
  const recent = (buckets.get(key) ?? []).filter(t => now - t < windowMs);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) };
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) for (const [k, times] of buckets) if (!times.some(t => now - t < windowMs)) buckets.delete(k);
  return { ok: true, retryAfterSec: 0 };
}
export const resetRateLimits = () => buckets.clear();
