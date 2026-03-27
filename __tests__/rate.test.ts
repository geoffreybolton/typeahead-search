import { shouldRecord } from "../lib/rate";

describe("lib/rate", () => {
    test("dedupes repeated (ip, query) within the short window", () => {
        const ip = "203.0.113.10";
        const q = "hello";

        expect(shouldRecord(ip, q)).toBe(true);
        expect(shouldRecord(ip, q)).toBe(false);
    });

    test("missing ip does not bypass limiter and is still deduped", () => {
        expect(shouldRecord("", "anything")).toBe(true);
        expect(shouldRecord("", "anything")).toBe(false);
    });
});
