# Agent Markdown and Content Negotiation Specification

## AGNT-1: Generated Markdown twins, parity, clean stripping, and `llms.txt`

Every public HTML page in `dist/` (all `*.html` except `404.html`) has byte-identical Markdown twins at `dist/<route>.md` and `dist/agent-content/<route>.md` ending with `Canonical page: https://optimum.ba/<route>` (retaining trailing slashes). Generated Markdown keeps every visible text run of the page `<main>` in order (homepage, information pages, blog index and every article), lists post titles on the homepage and blog index, and drops the markup and text of `script`, `style`, `nav`, `footer`, `button`, `svg`, `hidden`, and `aria-hidden="true"` elements. `dist/llms.txt` includes `## When to use` from `agent-site.json` and `## Public site resources` linking Homepage Markdown, `/about/`, `/contact/`, `/privacy/`, and `/sitemap.xml`.

## AGNT-2: Accept header negotiation

`wantsMarkdown` in `lib/agent-response.js` parses `Accept` media types case-insensitively with `q=` weights, rejects `q=0`, and selects `text/markdown` whenever its weight is positive and greater than or equal to `text/html`, `text/*`, and `*/*`.

## AGNT-3: Middleware 200 HTML and Markdown responses, canonical `Link` header, and `HEAD` parity

`functions/_middleware.js` preserves existing `Vary` tokens while adding `Accept`, sets `Cache-Control: private, no-cache`, and emits `Link` on `200` HTML and Markdown responses containing `<origin+pathname>; rel="canonical"` (without query string), `rel="alternate"; type="text/markdown"`, `rel="describedby"; type="text/plain"`, and `rel="sitemap"; type="application/xml"`. When Markdown is preferred, it strips conditional/range request headers downstream, fetches `/agent-content/<route>.md` from `ASSETS`, strips stale entity validators (`ETag`, `Last-Modified`, `Content-Length`, `Content-Encoding`), serves `200` `text/markdown; charset=utf-8` with empty `HEAD` bodies, and passes non-`GET`/`HEAD` and other non-HTML responses through unmodified. A direct `200` `GET` or `HEAD` `text/markdown` response for a `.md` twin path gains only `Link: <origin+page path>; rel="canonical"` (`/index.md` names `/`, `/<path>.md` names `/<path>/`, without query string); its status, body and other headers stay as the asset sent them, conditional and range request headers reach the asset, and non-`200` twin responses get no `Link`.

## AGNT-4: Middleware 404 and 503 Markdown failure responses

When `Accept` prefers `text/markdown`, a `404` HTML response becomes a `404` `text/markdown; charset=utf-8` response with no `Link` header, stripped entity validators, and an empty body on `HEAD`. When a `200` HTML page's backing `/agent-content/<route>.md` asset is missing or non-Markdown, the middleware returns `503` `text/markdown; charset=utf-8` with stripped entity validators and an unavailable notice (empty on `HEAD`) instead of a false `200`.
