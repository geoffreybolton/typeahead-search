import { normalizeQuery } from "./text";

export type NGramCandidate = { term: string; score: number };

/**
 * Small n-gram inverted index for fuzzy suggestions.
 *
 * Terms are normalized on insert. Candidates are scored by Jaccard overlap of n-grams.
 */
export class NGramIndex {
    private n: number;

    // n-gram to set of term indices
    private inv: Map<string, Set<number>> = new Map();

    private terms: string[] = [];

    // Precomputed n-gram counts per term for fast Jaccard scoring
    private termGramSizes: Uint16Array | null = null;

    constructor(n = 3) {
        this.n = n;
    }

    /**
     * Build character n-grams for a normalized term.
     *
     * Adds boundary markers so prefixes and suffixes contribute to the overlap.
     */
    private gramsOf(s: string): string[] {
        // Boundary markers let prefix and suffix n-grams influence the overlap score
        const pad = `^${s}$`;
        const grams: string[] = [];
        for (let i = 0; i <= pad.length - this.n; i++) {
            grams.push(pad.slice(i, i + this.n));
        }
        return grams;
    }

    /**
     * Add terms to the index.
     *
     * Terms are normalized before indexing.
     */
    addTerms(raw: string[]) {
        const startIdx = this.terms.length;
        const normalized = raw.map(normalizeQuery);
        this.terms.push(...normalized);
        const arr = new Uint16Array(this.terms.length);
        for (let idx = startIdx; idx < this.terms.length; idx++) {
            const grams = this.gramsOf(this.terms[idx]);
            arr[idx] = grams.length;
            for (const g of grams) {
                let set = this.inv.get(g);
                if (!set) {
                    set = new Set();
                    this.inv.set(g, set);
                }
                set.add(idx);
            }
        }
        this.termGramSizes = arr;
    }

    /**
     * Return fuzzy candidates for an input string using n-gram overlap.
     *
     * `minScore` is a Jaccard threshold in [0, 1]. Results are sorted by score, then shorter terms,
     * then lexicographically.
     */
    suggestSimilar(rawInput: string, limit = 10, minScore = 0.18): NGramCandidate[] {
        const q = normalizeQuery(rawInput);
        if (!q) return [];
        const gramsQ = this.gramsOf(q);
        const candCounts = new Map<number, number>();

        for (const g of gramsQ) {
            const set = this.inv.get(g);
            if (!set) continue;
            for (const idx of set) candCounts.set(idx, (candCounts.get(idx) ?? 0) + 1);
        }

        const results: NGramCandidate[] = [];
        const sizeQ = gramsQ.length;
        const gramsSizes = this.termGramSizes!;
        for (const [idx, inter] of candCounts) {
            const sizeT = gramsSizes[idx];
            const union = sizeQ + sizeT - inter;
            const jaccard = union > 0 ? inter / union : 0;
            if (jaccard >= minScore) {
                results.push({ term: this.terms[idx], score: jaccard });
            }
        }
        results.sort((a, b) =>
            b.score - a.score ||
            a.term.length - b.term.length ||
            a.term.localeCompare(b.term)
        );
        return results.slice(0, limit);
    }
}
