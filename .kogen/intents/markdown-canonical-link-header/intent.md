# Add canonical Link header to page responses

Slug: markdown-canonical-link-header
Model: not applicable — the change adds one value to a response header computed from a single request
Acceptance:
- .kogen/intents/markdown-canonical-link-header/acceptance.feature
- features/steps/markdown-canonical-link-header__steps.js

In `optimumBA/optimum.ba`, `surface.mjs check optimum.ba` found that Markdown-negotiated responses (`Accept: text/markdown`) lack the `Link: <https://optimum.ba/...>; rel="canonical"` HTTP response header. In `lib/agent-response.js`, re-exported as `onRequest` by `functions/_middleware.js`, the `links` value holds `rel="alternate"`, `rel="describedby"` and `rel="sitemap"` but no `rel="canonical"`.

Add `<${requestedUrl.origin}${requestedUrl.pathname}>; rel="canonical"` to the `Link` header on 200 responses. Keep the existing `alternate`, `describedby` and `sitemap` links and the existing `Vary`, `Cache-Control` and `Content-Type` behavior. Nothing is removed or replaced.

The request's acceptance command must exit 0:

```sh
node -e 'import("./functions/_middleware.js").then(async ({onRequest}) => { const res = await onRequest({ request: new Request("https://optimum.ba/services/", { headers: { Accept: "text/markdown" } }), next: async () => new Response("<html></html>", { status: 200, headers: { "Content-Type": "text/html" } }), env: { ASSETS: { fetch: async () => new Response("# Services", { status: 200, headers: { "Content-Type": "text/markdown; charset=utf-8" } }) } } }); const link = res.headers.get("Link") || ""; console.log("Link:", link); if (!link.includes("rel=\"canonical\"")) process.exit(1); })'
```

## Decisions
- The canonical link is `<${requestedUrl.origin}${requestedUrl.pathname}>; rel="canonical"`, so it names the requested origin and path as received and carries no query string. (decision: D1, round 1) (evidence: lib/agent-response.js) (source: request)
- The canonical link joins the existing `links` value, so it is sent exactly where the Link header is sent today, on HTML and Markdown replies to GET and HEAD when the page status is 200; other page statuses get no Link header. (decision: D2, round 1) (evidence: lib/agent-response.js) (source: request)

## Source comparison
- Addressed: the missing canonical link on Markdown-negotiated responses; see D1, D2 and all three scenarios.
- Addressed: the existing `alternate`, `describedby` and `sitemap` links and the `Vary`, `Cache-Control` and `Content-Type` behavior are preserved; see the exact link lists and header tables in the scenarios.
- Addressed: the request's acceptance command and its `<https://optimum.ba/services/>; rel="canonical"` output; see the first scenario, which runs the same script with Node.
- Omitted from acceptance: `surface.mjs check optimum.ba` checks the deployed site, so it can only confirm the result after deployment.

## Tests
- A 200 page response, HTML or Markdown, carries the canonical link built from the requested origin and path without the query string, next to the unchanged `alternate`, `describedby` and `sitemap` links: add `tests/agent-response.test.mjs`, calling `onRequest` with stubbed `next` and `ASSETS`, run with `node --test tests/agent-response.test.mjs` (regression)
- A page response with a status other than 200 has no Link header: a 404 case in `tests/agent-response.test.mjs` (unit)
- `Vary`, `Cache-Control` and `Content-Type` stay as they are: header assertions in `tests/agent-response.test.mjs` (unit)

## Feasibility
- none
