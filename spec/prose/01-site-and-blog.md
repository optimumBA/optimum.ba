# Site Structure, Blog Archive, and Feeds Specification

## SITE-1: Homepage structure, consulting, portfolio sections, recent posts, and footer

`dist/index.html` publishes a non-empty `<h1>`, primary navigation (`/`, `/#work`, `/blog/`, and `mailto:` matching `agent-site.json`), a consulting section with text (`#consulting`), at least one product (`#work`), tool links (`#tools`), archived repository links under `https://github.com/optimumBA/` (`#archive`), the 3 newest non-draft blog posts in `#blog-section` ordered newest-first, and a `#contact` inquiry link. The shared footer links `/about/`, `/contact/`, `/privacy/`, social profiles, and `/blog/index.xml`.

## SITE-2: Information pages and noindex 404

Public information pages (`/about/`, `/contact/`, and `/privacy/`) publish a non-empty `<h1>`, `<title>`, `<meta name="description">`, canonical URL, verified `mailto:` contact link, and `aria-current="page"` on their own footer navigation link, and omit `/js/analytics.js`. `dist/404.html` is non-empty, carries `<meta name="robots" content="noindex">`, links back to `/`, `/blog/`, `/contact/`, and `/sitemap.xml`, loads no analytics script, and produces no `dist/404.md` or `dist/agent-content/404.md`.

## SITE-3: Blog archive, article metadata, TOC anchors, responsive images, and BlogPosting JSON-LD

Every non-draft Markdown file in `content/blog/` builds `dist/blog/<slug>/index.html` and appears in `dist/blog/index.html` ordered newest-first. Each built article page has a single `<h1>` matching its title, non-empty `.blog-post-body`, `og:type="article"`, `<meta name="description">` matching frontmatter `description` when authored or a non-empty excerpt of at most 160 characters otherwise, every `.toc-list` fragment link resolving to an `id` on the page, syntax-highlighted code blocks for every labelled non-`heex` fence, and `BlogPosting` JSON-LD whose `image` property is present with the absolute URL if and only if frontmatter sets `image`. A `png`, `jpg` or `gif` hero image and every such `/images/` article image is processed into `img[data-original-src]`, and each of those references an existing file in `static/` with positive dimensions and valid built `/_astro/*.webp` `srcset` entries (or original `.gif`) that never upscale.

## SITE-4: RSS feeds and legacy redirects

`dist/index.xml`, `dist/blog/index.xml`, and `dist/portfolio/index.xml` are valid RSS 2.0 feeds with matching channel `<link>` and `atom:link rel="self"`. `index.xml` and `blog/index.xml` list every non-draft post in newest-first order with title, link, guid, pubDate, and non-empty description; `portfolio/index.xml` has zero items. `dist/_redirects` redirects `/portfolio` and `/portfolio/` to `/#work` with HTTP `301`.
