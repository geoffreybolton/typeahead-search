import React, { useEffect, useId, useRef, useState } from "react";
import { createRoot, Root } from "react-dom/client";

type Suggestion = {
    term: string;
    score: number;
    source: "static" | "trending" | "personal" | "fuzzy" | "mixed"
};

type MountOptions = {
    element: HTMLElement;
    // Example: "https://your-api-host.com". Optional when same origin
    apiBaseUrl?: string;
    uid?: string;
    locale?: string;
    limit?: number;
};

function getOrCreateUid(storageKey = "ac_uid"): string {
    try {
        let v = localStorage.getItem(storageKey);
        if (!v) {
            v = crypto.randomUUID();
            localStorage.setItem(storageKey, v);
        }
        return v;
    } catch {
        return "anon";
    }
}

function joinBase(base: string | undefined): string {
    return (base || "").replace(/\/$/, "");
}

function TypeaheadWidget(props: MountOptions) {
    const { apiBaseUrl, limit = 8 } = props;

    const [q, setQ] = useState("");
    const [sugs, setSugs] = useState<Suggestion[]>([]);
    const [highlight, setHighlight] = useState(0);
    const abortRef = useRef<AbortController | null>(null);

    const [uid, setUid] = useState<string>(props.uid ?? "anon");
    const [locale, setLocale] = useState<string>(props.locale ?? "en");

    const rid = useId();
    const inputId = `q-${rid}`;
    const listId = `sug-list-${rid}`;
    const activeId = sugs[highlight] ? `${listId}-opt-${highlight}` : "";

    useEffect(() => {
        if (!props.uid) setUid(getOrCreateUid());
        if (!props.locale) {
            setLocale(typeof navigator !== "undefined" ? (navigator.language || "en") : "en");
        }
    }, [props.uid, props.locale]);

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
                const base = joinBase(apiBaseUrl);
                const url = `${base}/api/suggest?q=${encodeURIComponent(q)}&limit=${limit}`;
                const res = await fetch(url, {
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
    }, [q, uid, locale, apiBaseUrl, limit]);

    function select(term: string) {
        setQ(term);
        const base = joinBase(apiBaseUrl);
        fetch(`${base}/api/observe`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-uid": uid, "x-locale": locale },
            body: JSON.stringify({ query: term })
        }).catch(() => {
        });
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
        <div style={{ fontFamily: "system-ui, sans-serif" }}>
            <label htmlFor={inputId}
                   style={{ display: "block", marginBottom: 8, fontWeight: 600 }}>Search</label>
            <input
                id={inputId}
                value={q}
                onChange={e => setQ(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Type to search..."
                aria-autocomplete="list"
                aria-controls={listId}
                aria-activedescendant={activeId}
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
                <ul
                    id={listId}
                    role="listbox"
                    style={{
                        width: "100%",
                        boxSizing: "border-box",
                        listStyle: "none",
                        padding: 0,
                        marginTop: 8,
                        border: "1px solid #e5e5e5",
                        borderRadius: 8
                    }}
                >
                    {sugs.map((s, i) => (
                        <li
                            key={s.term}
                            id={`${listId}-opt-${i}`}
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
                                display: "flex",
                                justifyContent: "space-between",
                                cursor: "pointer",
                                borderTop: i === 0 ? "none" : "1px solid #f1f5f9"
                            }}
                        >
                            <span>{s.term}</span>
                            <small style={{ opacity: 0.55 }}>{s.source}</small>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

const roots = new WeakMap<HTMLElement, Root>();

export function mount(options: MountOptions) {
    const root = createRoot(options.element);
    roots.set(options.element, root);
    root.render(<TypeaheadWidget {...options} />);
}

export function unmount(element: HTMLElement) {
    const root = roots.get(element);
    root?.unmount();
    roots.delete(element);
}

export default { mount, unmount };
