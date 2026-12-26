# Add canonical Link header to Markdown twins

Slug: markdown-twin-canonical-link
Model: not applicable — the change computes one response header from a single request and its response
Acceptance:
- .kogen/intents/markdown-twin-canonical-link/acceptance.feature
- features/steps/markdown-twin-canonical-link__steps.js

Direct `GET` and `HEAD` requests to `.md` twin paths on `optimum.ba`, such as `/index.md`, `/blog.md` and `/blog/<slug>.md`, return `200 text/markdown; charset=utf-8` without a `Link: <...>; rel="canonical"` header. Commit `c75d2f0fa671322b6af829a6ee75cda98badac78` added `rel="canonical"` in `lib/agent-response.js` for `text/html` responses only, because `agentContent` returns `original` when `Content-Type` is not `text/html`.

When `functions/_middleware.js`, which re-exports `lib/agent-response.js`, handles a `200` `GET` or `HEAD` response for a `.md` twin path, `/*.md` with `Content-Type: text/markdown...`, it sends `Link: <${origin}${canonicalPath}>; rel="canonical"`. The existing `describedby` and `sitemap` links may accompany it; at minimum `rel="canonical"` is required. `/index.md` maps to `/` and `/<path>.md` maps to `/<path>/`, so the `Link` header for `https://optimum.ba/index.md` contains:

```
<https://optimum.ba/>; rel="canonical"
```

Status, body and the other headers of the twin stay as the static asset sent them.

The middleware change alone does not reach production: `scripts/build-agent-content.py` writes a `_routes.json` that excludes `/*.md` from Pages Functions, so that exclusion is removed. Nothing else is replaced or removed.

The request's acceptance commands each exit 0:

```sh
node --input-type=module -e 'import {onRequest} from "./functions/_middleware.js"; const res = await onRequest({ request: new Request("https://optimum.ba/index.md"), next: async () => new Response("# Home", { status: 200, headers: { "Content-Type": "text/markdown; charset=utf-8" } }), env: { ASSETS: { fetch: async () => new Response("", { status: 404 }) } } }); const link = res.headers.get("Link") || ""; console.log("Link:", link); if (!link.includes("<https://optimum.ba/>; rel=\"canonical\"")) process.exit(1);'
node --input-type=module -e 'import {onRequest} from "./functions/_middleware.js"; const res = await onRequest({ request: new Request("https://optimum.ba/blog/example.md", { method: "HEAD" }), next: async () => new Response(null, { status: 200, headers: { "Content-Type": "text/markdown; charset=utf-8" } }), env: { ASSETS: { fetch: async () => new Response("", { status: 404 }) } } }); const link = res.headers.get("Link") || ""; console.log("Link:", link); if (!link.includes("rel=\"canonical\"") || !link.includes("https://optimum.ba/blog/example")) process.exit(1);'
node --test tests/agent-response.test.mjs
```

## Decisions
- A 200 GET or HEAD response for a `.md` path with `Content-Type: text/markdown` carries `Link` with at minimum `rel="canonical"`, built from the requested origin without a query string; the existing `describedby` and `sitemap` links may accompany it. (decision: D8, round 1) (evidence: lib/agent-response.js) (revises: D1 because the request requires only the canonical link and leaves the other links open) (source: request)
- `/index.md` maps to `/` and `/<path>.md` maps to `/<path>/`, so `/blog.md` names `/blog/` and `/blog/example.md` names `/blog/example/`, the trailing-slash form of the canonical page URL. (decision: D2, round 1) (evidence: astro.config.mjs; scripts/build-agent-content.py) (source: request)
- Non-200 `.md` responses must not get a `Link` header. (decision: D3, round 1) (evidence: lib/agent-response.js) (source: request)
- Existing `text/html` and `Accept: text/markdown` negotiated responses must remain unchanged. (decision: D4, round 1) (evidence: tests/agent-response.test.mjs; lib/agent-response.js) (source: request)
- `scripts/build-agent-content.py` drops `/*.md` from the `_routes.json` exclude list and keeps every other exclusion, so direct twin requests reach the middleware. (decision: D5, round 1) (constraint: the twin Link is set by the middleware, not by a `_headers` rule) (evidence: scripts/build-agent-content.py; spec/steps.mjs) (assumption: direct twin requests now count as Pages Functions invocations, and the deployed headers can only be confirmed after deployment) (source: request)
- `/agent-content/*` stays excluded from Pages Functions, so the files under it get no new `Link` header. (decision: D6, round 1) (evidence: scripts/build-agent-content.py; lib/agent-response.js) (assumption: confirm that the twin paths meant are the ones beside the pages and not the copies under agent-content) (source: request)
- The living spec changes with the behaviour: DISC-3 prose and its step no longer list `/*.md` as excluded and require that it is not excluded, and AGNT-3 prose and steps cover the direct twin `Link`. (decision: D7, round 1) (evidence: spec/prose/02-discovery-and-headers.md; spec/prose/03-agent-markdown.md; spec/steps.mjs) (source: request)

## Source comparison
- Addressed: the missing canonical link on direct `GET` and `HEAD` requests for `/index.md`, `/blog.md` and `/blog/<slug>.md`; D8, D2, D5 and the first scenario.
- Addressed: no `Link` on non-200 twin responses; D3 and the second scenario.
- Addressed: the three acceptance commands of the request; the third scenario runs the same scripts and test file.
- Left open by the request: whether `describedby` and `sitemap` accompany the canonical link; D8 permits them and the acceptance requires only the canonical link.
- Superseded: the alternative canonical form `/<path>` without trailing slash; D2 takes `/<path>/`, the canonical page URL.
- Added: the `_routes.json` exclusion of `/*.md`, not named in the request, without which the deployed site keeps the reported behaviour; D5.

## Tests
- A 200 GET or HEAD twin response carries the canonical link, with `/index.md` naming `/` and `/<path>.md` naming `/<path>/`: add cases to `tests/agent-response.test.mjs` that fail without the fix (regression)
- A non-200 twin response has no `Link` header: add a case to `tests/agent-response.test.mjs` (unit)
- Direct twin requests are routed to the middleware: update the `_routes.json` step in `spec/steps.mjs`, run by `sh spec/check.sh` (integration)
- Page and negotiated responses are unchanged: the current cases of `tests/agent-response.test.mjs` (existing)

## Feasibility
- none
