# Add blog descriptions, links and article image

Slug: blog-ctr-descriptions-schema-links
Model: not applicable — static post content and page metadata with no state transitions
Acceptance:
- .kogen/intents/blog-ctr-descriptions-schema-links/acceptance.feature
- features/steps/blog-ctr-descriptions-schema-links__steps.js

Six blog posts in `content/blog/` have search impressions but no clicks. Each gets the author-approved `description:` frontmatter, the five technical posts get related internal links at the bottom, and `src/pages/blog/[slug].astro` includes `image` in the `BlogPosting` JSON-LD. Nothing is removed or rewritten: existing post text and frontmatter stay as they are.

Add each line below to the frontmatter of its file, unchanged:

- `content/blog/usability-heuristics-for-ui-ux-design.md`
  `description: "Jakob Nielsen's usability heuristics explained with practical UI/UX examples for evaluating interfaces and preventing user errors."`
- `content/blog/zero-downtime-deployments-with-fly-io.md`
  `description: "How to eliminate deployment downtime on Fly.io by picking the right rollout strategy for Phoenix and web apps."`
  Links: `/blog/feature-preview-pr-review-apps-on-fly-io/` and `/blog/optimum-elixir-ci-with-github-actions/`
- `content/blog/getting-started-with-ash-framework-in-elixir.md`
  `description: "Introduction to Ash Framework for Elixir: core concepts, resource modeling, and how to get started in a Phoenix project."`
  Links: `/blog/optimum-elixir-ci-with-github-actions/`
- `content/blog/feature-preview-pr-review-apps-on-fly-io.md`
  `description: "How to spin up isolated pull-request preview apps on Fly.io so developers and non-technical teammates can test features before merge."`
  Links: `/blog/zero-downtime-deployments-with-fly-io/` and `/blog/maintaining-github-actions-workflows/`
- `content/blog/optimum-elixir-ci-with-github-actions.md`
  `description: "Practical Elixir and Phoenix CI setup on GitHub Actions: caching, formatting, static checks, test speed, and release verification."`
  Links: `/blog/maintaining-github-actions-workflows/` and `/blog/zero-downtime-deployments-with-fly-io/`
- `content/blog/maintaining-github-actions-workflows.md`
  `description: "How to keep GitHub Actions workflows maintainable across repositories without duplicating CI YAML across Elixir projects."`
  Links: `/blog/optimum-elixir-ci-with-github-actions/` and `/blog/feature-preview-pr-review-apps-on-fly-io/`

In `src/pages/blog/[slug].astro`, add `image` to the `BlogPosting` JSON-LD object, as the absolute URL `new URL(post.image, ...).href`, when `post.image` is present.

The request's verification command must pass. It fails on `09b107907b2f122f452185ed8c3bb3ffb53617fe`:

`for f in usability-heuristics-for-ui-ux-design.md zero-downtime-deployments-with-fly-io.md getting-started-with-ash-framework-in-elixir.md feature-preview-pr-review-apps-on-fly-io.md optimum-elixir-ci-with-github-actions.md maintaining-github-actions-workflows.md; do grep -q '^description:' "content/blog/$f" || { echo "MISSING description: $f"; exit 1; }; done && grep -q 'image:' src/pages/blog/[slug].astro`

## Decisions
- All 6 files listed above in `content/blog/` have `description:` frontmatter matching the exact author-approved copy. (source: request)
- `usability-heuristics-for-ui-ux-design.md` gets its description only; the related links go in the 5 technical posts. (source: request)
- The 5 technical posts contain the specified related internal links at the bottom. (source: request)
- A post without `post.image` gets no `image` property in its `BlogPosting` data. (source: request)
- Resolve the `BlogPosting` image from the original `post.image` path against the configured Astro site, as the sharing image already is. (decision: D1, round 1) (evidence: src/layouts/Base.astro; astro.config.mjs; src/pages/blog/[slug].astro) (source: request)
- Update the existing sharing-metadata test so a post with a `description` in frontmatter expects exactly that as its meta description, and every other post keeps the prose-prefix rule. (decision: D2, round 1) (evidence: tests/indexing.test.mjs; src/pages/blog/[slug].astro; src/lib/content.js) (source: request)
- Leave `tests/blog-preservation.test.mjs` unchanged: it pins blog sources to an old commit that the current posts already differ from. (decision: D3, round 1) (evidence: tests/blog-preservation.test.mjs; package.json; .kogen/project.yaml) (assumption: The shaper saw this test fail at HEAD only in a scratch copy of its own, not in a Kogen probe.) (source: request)

## Source comparison
- Six descriptions, links on five posts and the `BlogPosting` image: addressed as written, in the sections above and in `acceptance.feature`.
- The request says every post has `image` in frontmatter; `opening-up-our-code.md` and `sunsetting-phx-tools.md` have none. The request's "when `post.image` is present" decides those two. (evidence: content/blog/opening-up-our-code.md; content/blog/sunsetting-phx-tools.md)
- The verification command only checks that a description and `image:` exist; exact copy, links and built output are checked by the other scenarios.

## Tests
- A post with a frontmatter description uses it as its meta description, and other posts keep the derived one: update `sharing metadata and article descriptions describe canonical pages` in `tests/indexing.test.mjs` (integration)
- `BlogPosting` data has the absolute post image when the post has one and no `image` when it has none: add a test to `tests/indexing.test.mjs` (integration)
- The five technical posts link to their related posts at the bottom: `Technical posts link to related posts at the bottom` in `acceptance.feature` (scenario)

## Feasibility
- none
