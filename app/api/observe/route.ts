import { NextRequest } from "next/server";
import { isIP } from "node:net";
import { recordQuery } from "../../../lib/redis";
import { normalizeQuery } from "../../../lib/text";
import { shouldRecord } from "../../../lib/rate";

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

function corsHeaders(origin: string) {
    return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, x-uid, x-locale",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin",
    };
}

export async function OPTIONS(req: NextRequest) {
    const origin = pickCorsOrigin(req);
    return new Response(null, {
        status: 204,
        headers: origin ? corsHeaders(origin) : {}
    });
}

function normalizeIp(val: string | null): string | null {
    if (!val) return null;
    const ip = val.trim();
    return isIP(ip) ? ip : null;
}

/**
 * Extract a client IP from proxy headers when TRUST_PROXY=1.
 *
 * Prefers X-Real-IP. For X-Forwarded-For, scans from the right-most entry to pick the hop closest
 * to the app. Returns "" when proxy headers are not trusted or no valid IP is present.
 */
function getClientIP(req: NextRequest): string {
    const trustProxy = process.env.TRUST_PROXY === "1";
    if (!trustProxy) return "";

    const real = normalizeIp(req.headers.get("x-real-ip"));
    if (real) return real;

    const fwd = req.headers.get("x-forwarded-for");
    if (fwd) {
        const parts = fwd.split(",").map(s => s.trim()).filter(Boolean);
        for (let i = parts.length - 1; i >= 0; i--) {
            const ip = normalizeIp(parts[i]);
            if (ip) return ip;
        }
    }

    return "";
}

/**
 * Record an observed query for personalization and analytics.
 *
 * Applies CORS for allowed cross-origin requests, normalizes and rate-limits input, and writes to
 * Redis asynchronously. Returns 204 for valid, ignored, and malformed requests.
 */
export async function POST(req: NextRequest) {
    const corsOrigin = pickCorsOrigin(req);
    const cors = corsOrigin ? corsHeaders(corsOrigin) : {};

    // Apply the allowlist only to cross-origin requests
    const reqOrigin = req.headers.get("origin");
    if (
        reqOrigin &&
        reqOrigin !== req.nextUrl.origin &&
        ALLOWED_ORIGINS.length &&
        !ALLOWED_ORIGINS.includes(reqOrigin)
    ) {
        return new Response(null, { status: 403 });
    }

    try {
        const ct = (req.headers.get("content-type") ?? "").toLowerCase();
        if (!ct.includes("application/json")) {
            return new Response(null, { status: 204, headers: cors });
        }
        const { query } = await req.json();
        if (typeof query === "string" && query.length) {
            const ip = getClientIP(req);
            const normalized = normalizeQuery(query);
            if (!normalized) return new Response(null, { status: 204, headers: cors });

            // Cap normalized query length to avoid huge Redis members and keys
            if (normalized.length > 128) return new Response(null, { status: 204, headers: cors });

            if (!shouldRecord(ip, normalized)) {
                return new Response(null, { status: 204, headers: cors });
            }

            // Trim uid and locale before passing into Redis keying
            const rawUid = req.headers.get("x-uid") || "";
            const rawLocale = (
                req.headers.get("x-locale") ||
                (req.headers.get("accept-language")?.split(",")[0] ?? "") ||
                ""
            ).trim();

            const uid = rawUid.trim().slice(0, 64) || undefined;
            const locale = rawLocale.slice(0, 32) || undefined;

            // Fire-and-forget. Do not block the response
            recordQuery(query, { uid, locale }).catch(() => {
            });
        }
    } catch {
        // Ignore malformed payloads
    }
    return new Response(null, { status: 204, headers: cors });
}
