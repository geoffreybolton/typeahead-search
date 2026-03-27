import type { NextRequest } from "next/server";

/*
 * NextRequest stub for route handler tests.
 *
 * Implements only the fields our handlers read (url, headers, nextUrl, and json()).
 */
function makeReq(url: string, headers: Record<string, string> = {}, jsonBody?: any): NextRequest {
    return {
        url,
        headers: new Headers(headers),
        nextUrl: new URL(url),
        json: async () => jsonBody,
    } as any;
}

describe("API routes: cache and CORS", () => {
    const BASE = "http://localhost:3000";

    const savedAllowed = process.env.ALLOWED_ORIGINS;

    afterEach(() => {
        // Restore env and clear module state so each test re-reads ALLOWED_ORIGINS
        if (savedAllowed === undefined) delete process.env.ALLOWED_ORIGINS;
        else process.env.ALLOWED_ORIGINS = savedAllowed;
        jest.resetModules();
    });

    test(
        "/api/suggest sets private Cache-Control and Vary for personalized responses",
        async () => {
            process.env.ALLOWED_ORIGINS = "";
            jest.resetModules();

            const { GET } = await import("../app/api/suggest/route");

            const res = await GET(makeReq(`${BASE}/api/suggest?q=a&limit=5`));
            expect(res.status).toBe(200);

            const cc = res.headers.get("cache-control") ?? "";
            expect(cc.toLowerCase()).toContain("private");
            expect(cc.toLowerCase()).toContain("max-age=");

            const vary = (res.headers.get("vary") ?? "").toLowerCase();
            expect(vary).toContain("accept-language");
            expect(vary).toContain("x-uid");
            expect(vary).toContain("x-locale");
            expect(vary).toContain("origin");
        }
    );

    test(
        "/api/suggest OPTIONS returns CORS headers for an allowed cross-origin Origin",
        async () => {
            process.env.ALLOWED_ORIGINS = "http://embed.example";
            jest.resetModules();

            const { OPTIONS } = await import("../app/api/suggest/route");

            const res =
                await OPTIONS(makeReq(`${BASE}/api/suggest`, { origin: "http://embed.example" }));
            expect(res.status).toBe(204);

            expect(res.headers.get("access-control-allow-origin")).toBe("http://embed.example");

            const allowHeaders =
                (res.headers.get("access-control-allow-headers") ?? "").toLowerCase();
            expect(allowHeaders).toContain("content-type");
            expect(allowHeaders).toContain("x-uid");
            expect(allowHeaders).toContain("x-locale");
        }
    );

    test(
        "/api/observe rejects disallowed cross-origin writes when ALLOWED_ORIGINS is set",
        async () => {
            process.env.ALLOWED_ORIGINS = "http://embed.example";
            jest.resetModules();

            const { POST } = await import("../app/api/observe/route");

            const res = await POST(
                makeReq(
                    `${BASE}/api/observe`,
                    {
                        origin: "http://evil.example",
                        "content-type": "application/json",
                    },
                    { query: "amazon" }
                )
            );

            expect(res.status).toBe(403);
        }
    );

    test("/api/observe includes CORS headers for an allowed Origin", async () => {
        process.env.ALLOWED_ORIGINS = "http://embed.example";
        jest.resetModules();

        const { POST } = await import("../app/api/observe/route");

        const res = await POST(
            makeReq(
                `${BASE}/api/observe`,
                {
                    origin: "http://embed.example",
                    "content-type": "application/json",
                    "x-uid": "some-user",
                    "x-locale": "en-US",
                },
                { query: "amazon" }
            )
        );

        expect(res.status).toBe(204);
        expect(res.headers.get("access-control-allow-origin")).toBe("http://embed.example");
    });
});
