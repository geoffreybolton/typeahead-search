import { NGramIndex } from "../lib/ngram";

describe("lib/ngram", () => {
    test("suggestSimilar returns the closest candidate first", () => {
        const idx = new NGramIndex(3);
        idx.addTerms(["amazon", "apple", "laptop"]);

        const res = idx.suggestSimilar("amzon", 3, 0.0);
        expect(res[0].term).toBe("amazon");
    });

    test("empty or whitespace input returns empty results", () => {
        const idx = new NGramIndex(3);
        idx.addTerms(["amazon"]);

        expect(idx.suggestSimilar("   ", 5)).toEqual([]);
    });
});
