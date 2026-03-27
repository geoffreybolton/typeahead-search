import { Trie } from "../lib/trie";

describe("lib/trie", () => {
    test("suggest returns top baseScore terms for a prefix", () => {
        const t = new Trie(20);
        t.insert("app", 5);
        t.insert("apple", 10);
        t.insert("application", 7);

        expect(t.suggest("app", 3).map(x => x.term)).toEqual(["apple", "application", "app"]);
    });

    test("suggest returns empty array when prefix does not exist", () => {
        const t = new Trie(20);
        t.insert("amazon", 1);

        expect(t.suggest("zzz", 5)).toEqual([]);
    });
});
