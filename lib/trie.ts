export type BaseTerm = { term: string; baseScore: number };

class TrieNode {
    children: Map<string, TrieNode> = new Map();
    end = false;
    // Top suggestions for this prefix, sorted by baseScore descending
    top: BaseTerm[] = [];
}

export class Trie {
    private root = new TrieNode();
    private TOP_K: number;

    constructor(topK = 20) {
        this.TOP_K = topK;
    }

    load(terms: BaseTerm[]) {
        for (const t of terms) this.insert(t.term, t.baseScore);
    }

    insert(term: string, baseScore = 1) {
        let node = this.root;
        for (const ch of term) {
            let next = node.children.get(ch);
            if (!next) {
                next = new TrieNode();
                node.children.set(ch, next);
            }
            node = next;

            // Maintain top K suggestions at each prefix node as we insert
            this._pushTop(node, { term, baseScore });
        }
        node.end = true;
    }

    suggest(prefix: string, limit = 10): BaseTerm[] {
        let node: TrieNode | undefined = this.root;
        for (const ch of prefix) {
            node = node?.children.get(ch);
            if (!node) return [];
        }
        // node.top is already sorted by baseScore desc
        return node.top.slice(0, limit);
    }

    private _pushTop(node: TrieNode, cand: BaseTerm) {
        const arr = node.top;
        // Keep node.top deduped, sorted, and capped to TOP_K
        let inserted = false;
        for (let i = 0; i < arr.length; i++) {
            if (arr[i].term === cand.term) {
                // If the term is already present, keep the better score
                if (cand.baseScore > arr[i].baseScore) arr[i] = cand;
                inserted = true;
                break;
            }
        }
        if (!inserted) {
            arr.push(cand);
        }
        arr.sort((a, b) => b.baseScore - a.baseScore);
        if (arr.length > this.TOP_K) arr.length = this.TOP_K;
    }
}
