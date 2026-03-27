# typeahead-search

Next.js (App Router) demo of a typeahead search input with a suggestion API.

![Typeahead demo](./typeahead-search.gif)

## What's included

- **Demo page** (`app/page.tsx`) input + dropdown suggestions (keyboard and mouse)
- **Suggest API** (`app/api/suggest/route.ts`) `GET /api/suggest` blends static trie prefix matches, optional Redis buckets, and a fuzzy fallback
- **Observe API** (`app/api/observe/route.ts`) `POST /api/observe` records picks (in-memory rate limiting and optional Redis writes)
- **Core logic** (`lib/`) normalization, trie, n-gram index, ranking, Redis helpers, rate limiting
- **Embeddable widget** (`widget/index.tsx`) UMD build of the same typeahead UI
- **Widget bundle output** (`public/assets/js/typeahead-widget.js`) built artifact served by Next.js
- **Tests** (`__tests__/`, `e2e/`) Jest unit tests and Playwright e2e tests

## Run

Prereqs: Node.js + npm. Redis is optional.

```bash
npm install
npm run dev
# open http://localhost:3000
```

## Environment (optional)

You can set these in your shell or in a `.env.local` file:

- `REDIS_URL` enables Redis reads/writes for popularity buckets
- `ALLOWED_ORIGINS` comma-separated CORS allowlist for `/api/suggest` and `/api/observe`
- `TRUST_PROXY` set to `1` to derive client IP from `X-Real-IP` or `X-Forwarded-For` (used by the observe rate limiter)

## How the demo behaves

- The client reads or generates a stable `uid` in `localStorage` (`ac_uid`) and sends it as `x-uid`.
- It sends `x-locale` from `navigator.language`.
- Typing calls `GET /api/suggest?q=...&limit=8` (debounced; aborts in-flight requests).
- Picking a suggestion calls `POST /api/observe` with `{ "query": "..." }`.

## API

### `GET /api/suggest`

Query params:

- `q` (string)
- `limit` (number, clamped to 1-20)

Headers used:

- `x-uid`
- `x-locale`

Response:

```json
{
  "suggestions": [
    { "term": "...", "score": 0.123, "source": "static|trending|personal|fuzzy|mixed" }
  ]
}
```

### `POST /api/observe`

Body:

```json
{ "query": "..." }
```

Response:

- `204` (for recorded, ignored, and malformed requests)

## Widget

- Source: `widget/index.tsx`
- Output bundle (UMD): `public/assets/js/typeahead-widget.js`
- Global API: `TypeaheadSearch.mount(options)`, `TypeaheadSearch.unmount(element)`

Build the widget bundle:

```bash
npm run widget:build
```

Widget dev server:

```bash
npm run widget:dev
```

There's also a cross-origin embed page at `embed-test/index.html`.

## Project layout

```text
typeahead-search/
  app/  Next.js UI and API routes
  lib/  normalization, trie, n-gram index, ranking, Redis helpers, rate limiting
  data/  base term list used to build indexes
  widget/  embeddable widget source
  public/assets/js/  widget bundle output
  __tests__/  Jest tests
  e2e/  Playwright tests
```

## Scripts

```bash
npm run build
npm run start
npm run lint
npm test
npm run e2e
```

See `package.json` for the full list, including the `*:prod` variants.

## License

MIT. See `LICENSE`.
