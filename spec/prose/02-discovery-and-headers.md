# Discovery, Headers, and Analytics Privacy Specification

## DISC-1: Canonical, social, agent metadata, self-hosted assets, and homepage JSON-LD

Every public built HTML page (all `*.html` except `404.html`) emits exactly one `<link rel="canonical">` matching `https://optimum.ba/<route>`, matching `og:url`, matching `og:image` and `twitter:image` pointing to an existing built asset under `dist/` (defaulting to `/brand/optimum-social-preview.png` when no article image is set), `twitter:card="summary_large_image"`, `meta[name="is-agentic-site-type"]` matching `agent-site.json`, `<link rel="alternate" type="text/markdown">`, and `<link rel="help" href="https://optimum.ba/llms.txt">`. Pages load built `/_astro/*.css` without Google Fonts links, and bundled WOFF2 fonts under `dist/fonts/` are valid WOFF2 binaries. `dist/index.html` embeds JSON-LD `@graph` containing `WebSite`, `WebPage`, and `Organization` matching `agent-site.json`.

## DISC-2: Sitemap and robots.txt

`dist/sitemap.xml` lists every canonical public HTML route exactly once, excludes `404.html` and RSS feeds, and omits `<lastmod>`. `dist/robots.txt` allows `*` and `OAI-SearchBot` on `/` and advertises `Sitemap: https://optimum.ba/sitemap.xml`.

## DISC-3: Security headers, MIME types, preview noindex, caching, and `_routes.json`

`dist/_headers` stays within Cloudflare Pages' 100-rule limit and defines `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security`, `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `form-action 'self'`, `default-src 'self'`, and no `*` or `'unsafe-inline'` in `script-src`), RSS and sitemap XML `Content-Type`s, `text/markdown; charset=utf-8` for `/*.md`, `text/plain; charset=utf-8` for `/llms.txt`, `X-Robots-Tag: noindex` for `pages.dev` preview hosts and `/404.html`, and immutable caching for `/_astro/*` and `/fonts/*.woff2`. `dist/_routes.json` includes `/*` while excluding static asset patterns; it does not exclude `/*.md`, so direct Markdown twin requests reach the middleware.

## DISC-4: Analytics host gating and query stripping

Production builds include `/js/analytics.js` on the homepage and blog pages while excluding it from `/about/`, `/contact/`, and `/privacy/`. `static/js/analytics.js` injects the Plausible script at most once, only on `https://optimum.ba` (never `http:`, `localhost`, `www.optimum.ba`, or `*.pages.dev`), and configures `transformRequest` to strip query strings and fragments so only `origin + pathname` is sent.
