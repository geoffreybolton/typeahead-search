import { Trie, BaseTerm } from "./trie";
import { normalizeQuery } from "./text";
// Bundled at build time. Swap this JSON out for your real corpus
import base from "../data/base_terms.json";

let triePromise: Promise<Trie> | null = null;

/**
 * Get the shared trie instance for base suggestions.
 *
 * Built once on first use and cached as a promise so concurrent callers share the same work.
 */
export async function getTrie(): Promise<Trie> {
    if (triePromise) return triePromise;
    triePromise = (async () => {
        const t = new Trie(20);

        // Normalize upfront so lookups and inserts use the same term form
        const terms: BaseTerm[] = (base.terms as { term: string; score: number }[])
            .map(({ term, score }) => ({ term: normalizeQuery(term), baseScore: score }));

        t.load(terms);
        return t;
    })();
    return triePromise;
}
