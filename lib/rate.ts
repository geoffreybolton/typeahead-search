// Dedupe window and cap for the map that tracks last seen time per IP and query
const SHORT_TTL_MS = 2000; // 2s window
const MAX_KEYS = 10000;

// Last record time for each IP address and normalized query pair
const lastSeen = new Map<string, number>();

/*
 * Token bucket state for one IP address.
 *
 * `last` is the last refill time in seconds since epoch.
 */
type Bucket = { tokens: number; last: number };

// Token bucket limits for each IP address
const RATE_CAPACITY = 20;
const RATE_REFILL_PER_SEC = 10;

const ipBuckets = new Map<string, Bucket>();

function evictIfNeeded() {
    if (lastSeen.size <= MAX_KEYS) return;
    const now = Date.now();
    const arr = [...lastSeen.entries()];
    arr.sort((a, b) => a[1] - b[1]);

    // Drop the oldest slice when we overflow, then prune entries that have been idle
    const remove = Math.max(1, Math.floor(arr.length * 0.1));
    for (let i = 0; i < remove; i++) lastSeen.delete(arr[i][0]);

    for (const [k, t] of lastSeen) if (now - t > SHORT_TTL_MS * 10) lastSeen.delete(k);
}

function tokenCheck(ip: string): boolean {
    // Refill based on elapsed time. If there's at least one token, spend one and allow
    const now = Date.now() / 1000;
    const b = ipBuckets.get(ip) ?? { tokens: RATE_CAPACITY, last: now };

    const elapsed = Math.max(0, now - b.last);
    b.tokens = Math.min(RATE_CAPACITY, b.tokens + elapsed * RATE_REFILL_PER_SEC);
    b.last = now;
    if (b.tokens >= 1) {
        b.tokens -= 1;
        ipBuckets.set(ip, b);
        return true;
    }
    ipBuckets.set(ip, b);
    return false;
}

/**
 * Decide whether to record an event for this IP address and normalized query.
 *
 * Applies a per-IP rate limit, then suppresses rapid repeats of the same query.
 * Best effort only. A process restart clears state.
 */
export function shouldRecord(ip: string, normalizedQuery: string): boolean {
    const bucketIp = ip || "unknown";
    if (!tokenCheck(bucketIp)) return false;
    const key = `${bucketIp}|${normalizedQuery}`;
    const now = Date.now();
    const prev = lastSeen.get(key);
    if (prev && now - prev < SHORT_TTL_MS) return false;
    lastSeen.set(key, now);
    evictIfNeeded();
    return true;
}
