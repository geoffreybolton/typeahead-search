import { normalizeQuery, prefixesOf } from "../lib/text";

describe("lib/text", () => {
    test("normalizeQuery lowercases, trims, removes diacritics, and collapses whitespace", () => {
        expect(normalizeQuery("  HéLLo   Wörld  ")).toBe("hello world");
    });

    test("prefixesOf returns incremental prefixes up to maxLen", () => {
        expect(prefixesOf("hello", 3)).toEqual(["h", "he", "hel"]);
        expect(prefixesOf("hi", 7)).toEqual(["h", "hi"]);
    });
});
