// Mock Redis reads for trending buckets used by topTrending
jest.mock("ioredis", () => {
    return jest.fn().mockImplementation(() => {
        return {
            on: jest.fn(),
            zrevrange: jest.fn((key: string) => {
                if (key.startsWith("ac:pop:")) return Promise.resolve(["gterm", "10"]);
                if (key.startsWith("ac:today:")) return Promise.resolve(["tterm", "5"]);
                if (key.startsWith("ac:u:")) return Promise.resolve(["uterm", "7"]);
                if (key.startsWith("ac:loc:")) return Promise.resolve(["lterm", "3"]);
                return Promise.resolve([]);
            }),
        };
    });
});

describe("lib/redis topTrending mapping", () => {
    const savedRedisUrl = process.env.REDIS_URL;

    afterEach(() => {
        // Restore env and clear module state so each test re-reads REDIS_URL
        if (savedRedisUrl === undefined) delete process.env.REDIS_URL;
        else process.env.REDIS_URL = savedRedisUrl;
        jest.resetModules();
    });

    test("locale context alone does not get assigned to userPop", async () => {
        process.env.REDIS_URL = "redis://mock";
        jest.resetModules();

        const { topTrending } = await import("../lib/redis");

        const res = await topTrending("a", 5, { locale: "en-US" });

        expect(res.userPop).toEqual([]);
        expect(res.locPop.map(x => x.term)).toContain("lterm");
    });
});
