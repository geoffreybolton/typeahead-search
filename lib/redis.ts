import Redis from "ioredis";
import { createHash } from "node:crypto";
import { normalizeQuery, prefixesOf } from "./text";

// Lazily initialized singleton Redis client. When REDIS_URL is unset, calls become no-ops
let redis: Redis | null = null;

/**
 * Get the shared Redis client when REDIS_URL is configured.
 *
 * Uses lazyConnect so importing this module does not open a socket.
 */
export function getRedis(): Redis | null {
    if (!redis && process.env.REDIS_URL) {
        redis = new Redis(process.env.REDIS_URL, {
            lazyConnect: true,
            maxRetriesPerRequest: 2,
            enableReadyCheck: true,
        });
        redis.on("error", (e) => console.error("[redis] error", e));
    }
    return redis;
}

function hashKeyPart(raw: string): string {
    // Normalize, cap, then hash so Redis key segments are fixed length and safe
    const s = raw.trim().toLowerCase();
    const capped = s.length > 256 ? s.slice(0, 256) : s;
    return createHash("sha256").update(capped).digest("hex").slice(0, 32); // 128-bit prefix
}

function keyPop(p: string) {
    return `ac:pop:${p}`;
}

function keyToday(p: string, day: string) {
    return `ac:today:${p}:${day}`;
}

function keyUserPop(uidHash: string, p: string) {
    return `ac:u:${uidHash}:pop:${p}`;
}

function keyLocPop(locHash: string, p: string) {
    return `ac:loc:${locHash}:pop:${p}`;
}

function keyLocToday(locHash: string, p: string, day: string) {
    return `ac:loc:${locHash}:today:${p}:${day}`;
}

// Day key in UTC, used for daily sorted sets
function todayKey(): string {
    return new Date().toISOString().slice(0, 10).replace(/-/g, ""); // YYYYMMDD
}

/**
 * Record a query into Redis buckets used for trending suggestions.
 *
 * Stores counts per prefix. Daily buckets expire after about a week to keep storage bounded.
 */
export async function recordQuery(
    rawQuery: string,
    ctx?: { uid?: string; locale?: string },
    maxPrefixLen = 7
) {
    const r = getRedis();
    // Allow running without Redis
    if (!r) return;

    const q = normalizeQuery(rawQuery);
    if (!q) return;

    const day = todayKey();
    const pfx = prefixesOf(q, maxPrefixLen);

    // Hash user ID and locale before using them in Redis key names
    const uidHash = ctx?.uid ? hashKeyPart(ctx.uid) : undefined;
    const locHash = ctx?.locale ? hashKeyPart(ctx.locale) : undefined;

    const pipe = r.pipeline();
    for (const p of pfx) {
        // Global counts
        pipe.zincrby(keyPop(p), 1, q);
        pipe.zincrby(keyToday(p, day), 1, q);
        pipe.expire(keyToday(p, day), 60 * 60 * 24 * 8);

        // User-specific counts
        if (uidHash) {
            pipe.zincrby(keyUserPop(uidHash, p), 1, q);
        }

        // Locale-specific counts (such as "en-US" or "en")
        if (locHash) {
            pipe.zincrby(keyLocPop(locHash, p), 1, q);
            pipe.zincrby(keyLocToday(locHash, p, day), 1, q);
            pipe.expire(keyLocToday(locHash, p, day), 60 * 60 * 24 * 8);
        }
    }

    await pipe.exec();
}

/*
 * Trending terms split into buckets so callers can blend or pick a policy.
 *
 * Each slice is a list of terms with their Redis sorted set score.
 */
export type TrendSlices = {
    globalPop: { term: string; score: number }[];
    today: { term: string; score: number }[];
    userPop: { term: string; score: number }[];
    locPop: { term: string; score: number }[];
};

/**
 * Fetch trending terms for a prefix from the same buckets written by recordQuery().
 *
 * Missing context yields empty slices rather than shifting results between fields.
 */
export async function topTrending(
    prefix: string,
    limit: number,
    ctx?: { uid?: string; locale?: string }
): Promise<TrendSlices> {
    const r = getRedis();
    if (!r) return { globalPop: [], today: [], userPop: [], locPop: [] };

    const day = todayKey();
    const take = Math.max(2 * limit, 10);

    // Hash user ID and locale before using them in Redis key names
    const uidHash = ctx?.uid ? hashKeyPart(ctx.uid) : undefined;
    const locHash = ctx?.locale ? hashKeyPart(ctx.locale) : undefined;

    // Keep Promise.all result ordering stable even when some slices are empty
    const empty: Promise<string[]> = Promise.resolve([]);

    const [gRaw, tRaw, uRaw, lRaw] = await Promise.all([
        r.zrevrange(keyPop(prefix), 0, take - 1, "WITHSCORES"),
        r.zrevrange(keyToday(prefix, day), 0, take - 1, "WITHSCORES"),
        uidHash ? r.zrevrange(keyUserPop(uidHash, prefix), 0, take - 1, "WITHSCORES") : empty,
        locHash ? r.zrevrange(keyLocPop(locHash, prefix), 0, take - 1, "WITHSCORES") : empty,
    ]);

    return {
        globalPop: parseZ(gRaw ?? []),
        today: parseZ(tRaw ?? []),
        userPop: parseZ(uRaw ?? []),
        locPop: parseZ(lRaw ?? []),
    };
}

// Parse Redis WITHSCORES output (term, score pairs) into typed results
function parseZ(items: string[]): { term: string; score: number }[] {
    const out: { term: string; score: number }[] = [];
    for (let i = 0; i < items.length; i += 2) {
        out.push({ term: items[i], score: Number(items[i + 1]) });
    }
    return out;
}
