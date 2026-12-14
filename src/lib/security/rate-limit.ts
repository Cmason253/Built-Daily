/**
 * Fixed-window rate limiter. In-memory, so it is per server instance — adequate for
 * local/demo and a first line of defence. Production: back with a shared store
 * (e.g. Upstash Redis / Vercel KV) — see SECURITY.md. Supabase Auth applies its own
 * server-side limits to sign-in and password reset as well.
 */
const g = globalThis as unknown as { __bdRateLimit?: Map<string, { count: number; resetAt: number }> };
const buckets = (g.__bdRateLimit ??= new Map());

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1 };
  }
  b.count++;
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  return { ok: b.count <= limit, remaining: Math.max(0, limit - b.count) };
}
