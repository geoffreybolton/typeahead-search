import type { BaseTerm } from "./trie";

type ScoredTerm = { term: string; score: number };

export type FinalSuggestion = {
    term: string;
    score: number;
    source: "static" | "trending" | "personal" | "fuzzy" | "mixed";
};

/**
 * Normalize a slice by its max score so different sources can be blended safely.
 */
function normalizeSlice(items: ScoredTerm[]): Map<string, number> {
    if (!items.length) return new Map();
    const max = Math.max(...items.map(i => i.score));
    const m = new Map<string, number>();
    for (const i of items) m.set(i.term, max > 0 ? i.score / max : 0);
    return m;
}

/**
 * Backward-compatible wrapper around mergeRankPlus for static and trending sources.
 */
export function mergeRank(
    staticList: BaseTerm[],
    trendingList: ScoredTerm[],
    prefix: string,
    limit: number,
    alpha = 0.6,
    beta = 0.4
): FinalSuggestion[] {
    return mergeRankPlus(staticList, trendingList, [], [], prefix, limit, {
        static: alpha,
        global: beta,
        personal: 0,
        fuzzy: 0
    });
}

/**
 * Blend multiple suggestion sources into a single ranked list.
 *
 * Each source is normalized independently, then combined using the provided weights. The returned
 * `source` label reflects which bucket contributed to the term, or "mixed" when multiple buckets
 * do.
 */
export function mergeRankPlus(
    staticList: BaseTerm[],
    globalList: ScoredTerm[],
    personalList: ScoredTerm[],
    fuzzyList: ScoredTerm[],
    prefix: string,
    limit: number,
    weights: { static: number; global: number; personal: number; fuzzy: number } = {
        static: 0.55, global: 0.25, personal: 0.15, fuzzy: 0.05
    }
): FinalSuggestion[] {
    const staticNorm = normalizeSlice(staticList.map(s => ({ term: s.term, score: s.baseScore })));
    const globalNorm = normalizeSlice(globalList);
    const personalNorm = normalizeSlice(personalList);
    const fuzzyNorm = normalizeSlice(fuzzyList);

    const combined = new Map<string, { st: number; gl: number; pe: number; fu: number }>();

    for (const [term, v] of staticNorm) combined.set(term, { st: v, gl: 0, pe: 0, fu: 0 });
    for (const [term, v] of globalNorm) combined.set(term, {
        ...(combined.get(term) ?? {
            st: 0,
            gl: 0,
            pe: 0,
            fu: 0
        }), gl: v
    });
    for (const [term, v] of personalNorm) combined.set(term, {
        ...(combined.get(term) ?? {
            st: 0,
            gl: 0,
            pe: 0,
            fu: 0
        }), pe: v
    });
    for (const [term, v] of fuzzyNorm) combined.set(term, {
        ...(combined.get(term) ?? {
            st: 0,
            gl: 0,
            pe: 0,
            fu: 0
        }), fu: v
    });

    const rows: FinalSuggestion[] = [];
    for (const [term, c] of combined) {
        let score =
            weights.static * c.st +
            weights.global * c.gl +
            weights.personal * c.pe +
            weights.fuzzy * c.fu;
        if (term === prefix) score += 0.15;
        const srcCount =
            (c.st > 0 ? 1 : 0) + (c.gl > 0 ? 1 : 0) + (c.pe > 0 ? 1 : 0) + (c.fu > 0 ? 1 : 0);
        const source: FinalSuggestion["source"] =
            srcCount > 1
                ? "mixed"
                : c.st > 0
                    ? "static"
                    : c.gl > 0
                        ? "trending"
                        : c.pe > 0
                            ? "personal"
                            : "fuzzy";
        rows.push({ term, score, source });
    }

    rows.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (a.term.length !== b.term.length) return a.term.length - b.term.length;
        return a.term.localeCompare(b.term);
    });

    return rows.slice(0, limit);
}
