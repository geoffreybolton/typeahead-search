import { mergeRankPlus } from "../lib/ranker";

describe("lib/ranker", () => {
    test("exact prefix gets a boost and can win ties", () => {
        const staticList = [
            { term: "ab", baseScore: 1 },
            { term: "abc", baseScore: 1 }
        ];

        const out = mergeRankPlus(staticList, [], [], [], "ab", 2, {
            static: 1,
            global: 0,
            personal: 0,
            fuzzy: 0
        });

        expect(out.map(s => s.term)).toEqual(["ab", "abc"]);
    });

    test("labels 'mixed' when multiple sources contribute to the same term", () => {
        const staticList = [{ term: "laptop", baseScore: 10 }];
        const globalList = [{ term: "laptop", score: 100 }];

        const out = mergeRankPlus(staticList, globalList, [], [], "la", 1, {
            static: 0.5,
            global: 0.5,
            personal: 0,
            fuzzy: 0
        });

        expect(out[0].term).toBe("laptop");
        expect(out[0].source).toBe("mixed");
    });
});
