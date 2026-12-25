# Add a living spec checked by every Build

Slug: living-spec-checked-by-every-build
Model: not applicable — static company website and blog archive with stateless content negotiation and no server-side state machine or multi-step protocol
Acceptance:
- .kogen/intents/living-spec-checked-by-every-build/acceptance.feature
- features/steps/living-spec-checked-by-every-build__steps.js

The repository gets a living behavioral specification under `spec/`, run on every Build by a configured check named `spec`. Today `spec/` does not exist and `.kogen/project.yaml` has no such check.

The change is one commit on branch `lab/living-spec` of this repository: fetch that branch and apply its single commit to the working tree uncommitted. `.kogen/project.yaml` is wired through `.kogen/intents/living-spec-checked-by-every-build/protected-changes.json` (a JSON array of `path`, `before`, `after` as padded base64 of the full bytes), which keeps the file byte for byte and inserts only, after the build check:

```yaml
    - name: spec
      run: 'sh spec/check.sh'
```

## Required outcome

- `spec/README.md` maps the layout and states why there is no Quint model; it contains the words `no Quint model`.
- Prose under `spec/prose/` (`01-site-and-blog.md`, `02-discovery-and-headers.md`, `03-agent-markdown.md`) defines `SITE-1`..`SITE-4`, `DISC-1`..`DISC-4` and `AGNT-1`..`AGNT-4`.
- Features under `spec/features/` (`01-site-and-blog.feature`, `02-discovery-and-headers.feature`, `03-agent-markdown.feature`) cover every ID with lasting, falsifiable promises (no pinned post counts, commit hashes, or hashed asset names):
  - `SITE-1`..`SITE-4`: homepage nav, a consulting section with text, products, tools, `#archive` repo links, contact, footer, and the 3 newest non-draft posts; `/about/`, `/contact/`, `/privacy/` metadata, active footer state, verified contact, no analytics, plus a non-empty noindex `dist/404.html` without analytics or Markdown twins; blog archive order and per-article heading hierarchy, frontmatter descriptions or verified article-prose fallback excerpts, TOC anchors covering every body `h2`/`h3` ID, syntax highlighting on every non-`heex` labelled fence, processed non-upscaled hero and article images, and `BlogPosting` JSON-LD emitting `image` iff frontmatter sets one; valid RSS 2.0 feeds (`dist/index.xml`, `dist/blog/index.xml`, empty `dist/portfolio/index.xml`) and `301` portfolio redirects in `dist/_redirects`.
  - `DISC-1`..`DISC-4`: canonical, social (`og:image`/`twitter:image` matching frontmatter `image` or the `/brand/optimum-social-preview.png` default) and agent metadata on every public HTML page, local CSS and WOFF2 fonts without external font links, homepage `WebSite`/`WebPage`/`Organization` JSON-LD matching `agent-site.json`; `dist/sitemap.xml` listing every public HTML route once without `404.html`, feeds or `lastmod`, `dist/robots.txt` allowing `*` and `OAI-SearchBot` with the sitemap; `dist/_headers` within 100 rules (security, CSP, MIME types, preview/404 noindex, immutable caching) and `dist/_routes.json` exclusions; analytics on the homepage, blog index and every blog post, omitted on info pages, gated once in `static/js/analytics.js` to canonical HTTPS `optimum.ba` with query stripping via `transformRequest`.
  - `AGNT-1`..`AGNT-4`: matching root and `agent-content/` Markdown twins with trailing-slash canonical footers that keep visible page text in order and drop script, style, nav, footer, button, svg, hidden and aria-hidden content (synthetic fixture via `scripts/build-agent-content.py`), and `dist/llms.txt`; `wantsMarkdown` parsing; `functions/_middleware.js` `200` HTML/Markdown `Vary`, `Cache-Control`, canonical plus discovery `Link`, downstream conditional stripping, stripped validators and empty `HEAD` (GET and HEAD), passthrough, and `404`/`503` Markdown responses with stripped validators and empty `HEAD`.
- Runners: `spec/check.sh` (mode 0755), `spec/ensure-build.mjs`, `spec/lib/gherkin.mjs`, `spec/steps.mjs`, `spec/spec.test.mjs`.
- `spec/ensure-build.mjs` clears `dist/` and rebuilds with telemetry off when `dist/index.html` or `dist/_routes.json` is missing or any build input (including package.json and dir mtimes outside `scripts/` and `static/`, excluding the generated `static/css/app.css`) is newer than `dist/_routes.json`, failing if either is missing afterward.
- `spec/spec.test.mjs` checks unique prose IDs, scenario and requirement tag coverage, unique step matches, zero unused steps, and all 12 scenarios offline.

Acceptance commands:

- `test -x spec/check.sh && sh spec/check.sh`
- `grep -q 'no Quint model' spec/README.md`
- `grep -A1 'name: spec' .kogen/project.yaml | grep -q 'sh spec/check.sh'`

Unchanged: public pages, blog articles, RSS feeds, generated Markdown, headers, redirects, analytics gating and middleware responses. Earlier Intents are history and the build check stays green.

## Decisions
- The Build fetches branch `lab/living-spec` and applies its single commit to the working tree uncommitted, delivering its `spec/` files as written; it changes a file of that commit only where the file fails a requirement of this Intent (decision: D1, round 1) (assumption: confirm the commit's regex-based reading of built HTML and XML in spec/steps.mjs is accepted as written; the branch is not part of HEAD) (source: request)
- `.kogen/project.yaml` changes only through `protected-changes.json`: keep `.kogen/project.yaml` byte for byte and insert only after the build check the check `spec` running `sh spec/check.sh` (decision: D2, round 1) (constraint: The Build does not edit .kogen/project.yaml by hand) (evidence: .kogen/project.yaml) (source: request)
- The living spec uses the built-in Node test runner and packages already installed (no new dependencies; no comments, docstrings, or TODOs in code), with no Quint model because this is a static company website and blog archive with stateless content negotiation and no server-side state machine or multi-step protocol (decision: D3, round 1) (evidence: package.json; functions/_middleware.js; lib/agent-response.js) (source: request)
- Do not change package.json, package-lock.json, existing files under features/steps, or product source files; verify with git diff against base rather than typed hashes (decision: D4, round 1) (evidence: package.json; .kogen/project.yaml) (source: request)
- The living spec holds lasting, falsifiable promises (no pinned post counts, commit hashes, or hashed asset names) and `spec/spec.test.mjs` checks unique prose IDs, scenario and requirement tag coverage, unique step matches, zero unused steps, and all 12 scenarios offline (decision: D5, round 1) (evidence: scripts/setup-chroma.mjs) (assumption: offline relies on the configured setup having cached Chroma under node_modules; acceptance does not block the network) (source: request)
- Public pages, blog articles, RSS feeds, generated Markdown, headers, redirects, analytics gating, and middleware responses remain unchanged; earlier Intents are history and the build check stays green (decision: D6, round 1) (evidence: scripts/build-agent-content.py; lib/agent-response.js; assets/css/app.css) (source: request)

## Source comparison
- Missing `spec/` and missing `spec` check: addressed by Required outcome and the protected change; acceptance scenarios 1 and 3.
- Three acceptance commands: scenarios 1, 3 and 5; all three are also listed above.
- Lasting, falsifiable promises: scenario 2 breaks a promised redirect; scenario 3 changes the posts and a stylesheet and the check still passes.
- Self-checks of `spec/spec.test.mjs`: scenario 4 adds an uncovered requirement, repeats a requirement ID, leaves a step unused and defines a step twice, and the check fails each time.
- Detailed `SITE`, `DISC` and `AGNT` promises and the rebuild rule: stated under Required outcome; checked by the delivered spec and by Review.
- No new dependencies, no comments, untouched package files, existing step files and product sources: Decisions D3 and D4; Review compares against base, acceptance does not because it runs in a clean snapshot.
- Nothing is conflicting or superseded.

## Proof size
The new step file is needed because no existing step runs a configured check. `observer-control.mjs` is needed because the wrong-implementation runs are deferred (the commit exceeds the control limits), so it is the only proof that the steps reject a spec check that never notices a break. The scenarios share one copy of the checkout with three posts, so the whole acceptance run stays inside its time limit.

## Tests
- Every Build runs the `spec` check right after the build check: scenario "Every Build runs the spec check right after the build check" (scenario)
- A broken promise fails the check: scenario "The spec check fails on a broken promise" (scenario)
- The living spec passes offline, covers all 12 requirement IDs and lasts as the posts and stylesheet change (no pinned post counts, commit hashes, or hashed asset names), with `spec/ensure-build.mjs` rebuilding `dist/` after a build input changes: `spec/spec.test.mjs` through scenario "The spec check passes after the posts change and covers every requirement" (scenario)
- Requirement coverage, unique prose IDs, zero unused steps and unique step matches are enforced: scenario "The spec check rejects lost coverage or integrity" (scenario)
- `spec/README.md` states why there is no Quint model: scenario "The spec README explains why there is no Quint model" (scenario)
- Public site behaviour is unchanged: the configured `build` check (existing)

## Feasibility
- In a scratch copy of HEAD plus the commit's `spec/` files, `sh spec/check.sh` passed 16 of 16 tests and the built `dist/` was identical to HEAD's build. (shaping session)
- The acceptance steps failed 5 of 5 scenarios on the unchanged tree in about 4 s and passed 5 of 5 with the commit applied in about 26 s from an empty image cache. (shaping session)
- evidence: {"id":"spec-observer","kind":"observer","inputs":[".kogen/intents/living-spec-checked-by-every-build/observer-control.mjs",".kogen/intents/living-spec-checked-by-every-build/acceptance.feature"],"observers":["features/steps/living-spec-checked-by-every-build__steps.js"],"checks":[{"name":"good","command":"\"$KOGEN_NODE\" .kogen/intents/living-spec-checked-by-every-build/observer-control.mjs good","exit":0,"output":"good fixture: cucumber exit 0\n"},{"name":"bad","command":"\"$KOGEN_NODE\" .kogen/intents/living-spec-checked-by-every-build/observer-control.mjs bad","exit":1,"output":"bad fixture: cucumber exit 1\n"}]}
