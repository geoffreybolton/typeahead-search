import { NGramIndex } from "./ngram";
import base from "../data/base_terms.json";
import { normalizeQuery } from "./text";

// Cache the in-flight load so the index is built once per process
let idxPromise: Promise<NGramIndex> | null = null;

/**
 * Return the shared n-gram index built from `base_terms.json`.
 */
export async function getNGramIndex(): Promise<NGramIndex> {
    if (idxPromise) return idxPromise;
    idxPromise = (async () => {
        const idx = new NGramIndex(3);
        const terms: string[] = (base.terms as {
            term: string
        }[]).map(({ term }) => normalizeQuery(term));
        idx.addTerms(terms);
        return idx;
    })();
    return idxPromise;
}
