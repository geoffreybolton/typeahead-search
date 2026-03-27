export function normalizeQuery(q: string): string {
    return q
        .trim()
        .toLowerCase()
        .normalize("NFD")
        // Removes diacritics so accented and unaccented forms normalize the same way
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ");
}

export function prefixesOf(s: string, maxLen = 7): string[] {
    // Prefixes used for prefix buckets, capped to keep work and Redis key space bounded
    const n = Math.min(maxLen, s.length);
    const res: string[] = [];
    for (let i = 1; i <= n; i++) res.push(s.slice(0, i));
    return res;
}
