import { NextRequest } from "next/server";
import { getTrie } from "../../../lib/trieSingleton";
import { getNGramIndex } from "../../../lib/ngramSingleton";
import { mergeRankPlus } from "../../../lib/ranker";
import { normalizeQuery } from "../../../lib/text";
import { topTrending } from "../../../lib/redis";

export const runtime = "nodejs";

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);

function pickCorsOrigin(req: NextRequest): string | null {
    const origin = req.headers.get("origin");
    if (!origin) return null;

    // Same-origin requests do not need CORS headers
    if (origin === req.nextUrl.origin) return null;

    // Cross-origin is allowed only when explicitly configured
    if (!ALLOWED_ORIGINS.length) return null;

    return ALLOWED_ORIGINS.includes(origin) ? origin : null;
}

function corsHeaders(origin: string): Record<string, string> {
    return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, x-uid, x-locale",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin",
    };
}

function mergeVary(a: string, b: string): string {
    const set = new Set<string>();
    for (const part of a.split(",")) {
        const p = part.trim();
        if (p) set.add(p);
    }
    for (const part of b.split(",")) {
        const p = part.trim();
        if (p) set.add(p);
    }
    return Array.from(set).join(", ");
}

function mergeHeaders(a: Record<string, string>, b?: Record<string, string>) {
    if (!b) return a;
    const out: Record<string, string> = { ...a, ...b };
    if (a["Vary"] && b["Vary"]) out["Vary"] = mergeVary(a["Vary"], b["Vary"]);
    return out;
}

export async function OPTIONS(req: NextRequest) {
    const origin = pickCorsOrigin(req);
    return new Response(null, {
        status: 204,
        headers: origin ? corsHeaders(origin) : undefined
    });
}

/**
 * Return prefix suggestions blended from static terms, popularity, and optional fuzzy matches.
 *
 * Responses are cached privately and vary by Accept-Language, x-uid, x-locale, and Origin.
 * Cross-origin requests are allowed only when ALLOWED_ORIGINS includes the request Origin.
 */
export async function GET(req: NextRequest) {
    const corsOrigin = pickCorsOrigin(req);
    const cors = corsOrigin ? corsHeaders(corsOrigin) : undefined;
    const url = new URL(req.url);
    const q = url.searchParams.get("q") ?? "";
    const limit = Math.min(20, Math.max(1, Number(url.searchParams.get("limit") ?? 8)));

    const prefix = normalizeQuery(q);
    if (!prefix) {
        return Response.json(
            { suggestions: [] },
            { headers: mergeHeaders(cacheHeaders(15), cors) }
        );
    }

    // Static suggestions from the trie
    const trie = await getTrie();
    const staticList = trie.suggest(prefix, limit * 2);

    // Request context for personalization
    const rawUid = req.headers.get("x-uid") || "";
    const rawLocale = (
        req.headers.get("x-locale") ||
        (req.headers.get("accept-language")?.split(",")[0] ?? "") ||
        ""
    ).trim();

    const uid = rawUid.trim().slice(0, 64) || undefined;
    const locale = rawLocale.slice(0, 32) || undefined;

    // Popularity from Redis (global, user, and locale)
    let globalList: { term: string; score: number }[] = [],
        personalList: { term: string; score: number }[] = [];
    try {
        const t = await topTrending(prefix, limit * 2, { uid, locale });
        globalList = [...t.globalPop, ...t.today];
        personalList = [...(t.userPop ?? []), ...(t.locPop ?? [])];
    } catch {
        // Proceed without Redis signals
    }

    // Fuzzy fallback (3-gram) when there are too few strong hits
    let fuzzyList: { term: string; score: number }[] = [];
    const minStrong = 3;
    const currentCount = Math.max(staticList.length, globalList.length, personalList.length);
    if (currentCount < minStrong) {
        try {
            const idx = await getNGramIndex();
            fuzzyList = idx.suggestSimilar(prefix, limit * 2, 0.18).map(f => ({
                term: f.term,
                score: f.score
            }));
        } catch {
            // Proceed without fuzzy suggestions
        }
    }

    const suggestions = mergeRankPlus(
        staticList,
        globalList,
        personalList,
        fuzzyList,
        prefix,
        limit,
        // Source weights used by mergeRankPlus
        { static: 0.55, global: 0.25, personal: 0.15, fuzzy: 0.05 }
    );

    return Response.json({ suggestions }, { headers: mergeHeaders(cacheHeaders(3), cors) });
}

function cacheHeaders(ttlSeconds: number) {
    return {
        // Private is fine for browser caching, not for shared caches and CDNs
        "Cache-Control": [
            "private",
            `max-age=${ttlSeconds}`,
            `stale-while-revalidate=${ttlSeconds * 10}`,
        ].join(", "),
        // Results vary by these request headers
        "Vary": "Accept-Language, x-uid, x-locale, Origin",
    };
}
