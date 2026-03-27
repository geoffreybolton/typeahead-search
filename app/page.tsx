"use client";
import { useEffect, useRef, useState } from "react";

type Suggestion = {
    term: string;
    score: number;
    source: "static" | "trending" | "personal" | "fuzzy" | "mixed"
};

/**
 * Stable client uid used for personalization headers.
 *
 * Returns "anon" when storage is unavailable.
 */
function getOrCreateUid(): string {
    try {
        const k = "ac_uid";
        let v = localStorage.getItem(k);
        if (!v) {
            v = crypto.randomUUID();
            localStorage.setItem(k, v);
        }
        return v;
    } catch {
        return "anon";
    }
}

export default function Home() {
    const [q, setQ] = useState("");
    const [sugs, setSugs] = useState<Suggestion[]>([]);
    const [highlight, setHighlight] = useState(0);
    const abortRef = useRef<AbortController | null>(null);

    const [uid, setUid] = useState<string>("anon");
    const [locale, setLocale] = useState<string>("en");

    useEffect(() => {
        setUid(getOrCreateUid());
        setLocale(typeof navigator !== "undefined" ? (navigator.language || "en") : "en");
    }, []);

    useEffect(() => {
        if (!q.trim()) {
            setSugs([]);
            return;
        }
        const handle = setTimeout(async () => {
            abortRef.current?.abort();
            const ac = new AbortController();
            abortRef.current = ac;
            try {
                const res = await fetch(`/api/suggest?q=${encodeURIComponent(q)}&limit=8`, {
                    signal: ac.signal,
                    headers: { "x-uid": uid, "x-locale": locale }
                });
                if (!res.ok) return;
                const data = await res.json();
                setSugs(data.suggestions || []);
                setHighlight(0);
            } catch (err: any) {
                if (err?.name === "AbortError") return;
                throw err;
            }
        }, 100);
        return () => clearTimeout(handle);
    }, [q, uid, locale]);

    function select(term: string) {
        setQ(term);

        // Record the selection without blocking UI
        fetch("/api/observe", {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-uid": uid, "x-locale": locale },
            body: JSON.stringify({ query: term })
        }).catch(() => {});
    }

    function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (!sugs.length) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlight(h => Math.min(h + 1, sugs.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlight(h => Math.max(h - 1, 0));
        } else if (e.key === "Enter") {
            e.preventDefault();
            select(sugs[highlight].term);
        }
    }

    return (
        <main style={{ maxWidth: 560, margin: "5rem auto", fontFamily: "system-ui, sans-serif" }}>
            <label htmlFor="q"
                   style={{ display: "block", marginBottom: 8, fontWeight: 600 }}>Search</label>
            <input
                id="q"
                value={q}
                onChange={e => setQ(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Type to search..."
                aria-autocomplete="list"
                aria-controls="sug-list"
                aria-activedescendant={sugs[highlight]?.term ?? ""}
                style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "12px 14px",
                    fontSize: 16,
                    border: "1px solid #ccc",
                    borderRadius: 8,
                    outline: "none"
                }}
            />
            {sugs.length > 0 && (
                <ul id="sug-list" role="listbox" style={{
                    width: "100%",
                    boxSizing: "border-box",
                    listStyle: "none",
                    padding: 0,
                    marginTop: 8,
                    border: "1px solid #e5e5e5",
                    borderRadius: 8
                }}>
                    {sugs.map((s, i) => (
                        <li
                            key={s.term}
                            id={s.term}
                            role="option"
                            aria-selected={i === highlight}
                            onMouseEnter={() => setHighlight(i)}
                            onMouseDown={e => {
                                e.preventDefault();
                                select(s.term);
                            }}
                            style={{
                                padding: "10px 12px",
                                background: i === highlight ? "#f3f4f6" : "white",
                                display: "flex", justifyContent: "space-between", cursor: "pointer",
                                borderTop: i === 0 ? "none" : "1px solid #f1f5f9",
                            }}
                        >
                            <span>{s.term}</span>
                            <small style={{ opacity: 0.55 }}>{s.source}</small>
                        </li>
                    ))}
                </ul>
            )}
        </main>
    );
}
