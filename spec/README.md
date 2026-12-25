# Living Specification

This directory holds the living behavioral specification for `optimum.ba`, executed on every Build by `sh spec/check.sh` via the built-in Node test runner, with no added dependencies.

## Layout

- `spec/prose/` — Behavioral requirements by domain:
  - `spec/prose/01-site-and-blog.md` (`SITE-1` through `SITE-4`)
  - `spec/prose/02-discovery-and-headers.md` (`DISC-1` through `DISC-4`)
  - `spec/prose/03-agent-markdown.md` (`AGNT-1` through `AGNT-4`)
- `spec/features/` — Executable Gherkin scenarios tagged with requirement IDs:
  - `spec/features/01-site-and-blog.feature`
  - `spec/features/02-discovery-and-headers.feature`
  - `spec/features/03-agent-markdown.feature`
- `spec/check.sh` — Entry point that ensures `dist/` is fresh and runs the specification suite.
- `spec/ensure-build.mjs` — Rebuilds `dist/` (clearing stale `dist/` outputs) when `dist/index.html` or `dist/_routes.json` is missing or when any build input is newer than `dist/_routes.json`.
- `spec/lib/gherkin.mjs` — Zero-dependency Gherkin and prose requirement ID parser.
- `spec/steps.mjs` — Offline step bindings exercising real built outputs, middleware handlers, and analytics gating.
- `spec/spec.test.mjs` — Traceability checks (unique prose IDs, complete tag coverage, unique step matches, zero unused steps) and all 12 Gherkin scenarios.

## Formal model

There is no Quint model for this repository: `optimum.ba` is a static company website and blog archive with stateless content negotiation and no server-side state machine or multi-step protocol.
