Feature: Canonical Link header on Markdown twin paths

  This feature covers direct requests for the generated Markdown twins, served the way
  Cloudflare Pages serves them with the routes the site build writes.

  Scenario Outline: A direct twin request names its page as canonical
    Given markdown-twin-canonical-link: the Pages routes are written by the site build script
    When markdown-twin-canonical-link: Pages serves a "<method>" request for "<url>" from a static asset with status 200
    Then markdown-twin-canonical-link: the Link header names "<canonical>" as the only canonical link
    And markdown-twin-canonical-link: the static asset status, headers and body reach the client

    Examples:
      | method | url                                 | canonical                        |
      | GET    | https://optimum.ba/index.md         | https://optimum.ba/              |
      | HEAD   | https://optimum.ba/index.md         | https://optimum.ba/              |
      | GET    | https://optimum.ba/blog.md?ref=feed | https://optimum.ba/blog/         |
      | GET    | https://optimum.ba/blog/example.md  | https://optimum.ba/blog/example/ |
      | HEAD   | https://optimum.ba/blog/example.md  | https://optimum.ba/blog/example/ |

  Scenario: Only a 200 GET or HEAD twin response gets a Link header
    Given markdown-twin-canonical-link: the Pages routes are written by the site build script
    When markdown-twin-canonical-link: Pages serves these requests from static assets
      | method | url                                | status |
      | GET    | https://optimum.ba/blog.md         | 200    |
      | GET    | https://optimum.ba/blog/example.md | 404    |
      | HEAD   | https://optimum.ba/blog/example.md | 404    |
      | GET    | https://optimum.ba/blog.md         | 304    |
      | POST   | https://optimum.ba/blog.md         | 200    |
    Then markdown-twin-canonical-link: only these responses carry a Link header
      | method | url                        | status |
      | GET    | https://optimum.ba/blog.md | 200    |

  Scenario: The request's acceptance commands exit 0
    When markdown-twin-canonical-link: node runs this module script from the repository root
      """
      import {onRequest} from "./functions/_middleware.js"; const res = await onRequest({ request: new Request("https://optimum.ba/index.md"), next: async () => new Response("# Home", { status: 200, headers: { "Content-Type": "text/markdown; charset=utf-8" } }), env: { ASSETS: { fetch: async () => new Response("", { status: 404 }) } } }); const link = res.headers.get("Link") || ""; console.log("Link:", link); if (!link.includes("<https://optimum.ba/>; rel=\"canonical\"")) process.exit(1);
      """
    Then markdown-twin-canonical-link: the script exits with code 0
    When markdown-twin-canonical-link: node runs this module script from the repository root
      """
      import {onRequest} from "./functions/_middleware.js"; const res = await onRequest({ request: new Request("https://optimum.ba/blog/example.md", { method: "HEAD" }), next: async () => new Response(null, { status: 200, headers: { "Content-Type": "text/markdown; charset=utf-8" } }), env: { ASSETS: { fetch: async () => new Response("", { status: 404 }) } } }); const link = res.headers.get("Link") || ""; console.log("Link:", link); if (!link.includes("rel=\"canonical\"") || !link.includes("https://optimum.ba/blog/example")) process.exit(1);
      """
    Then markdown-twin-canonical-link: the script exits with code 0
    When markdown-twin-canonical-link: node runs the tests in "tests/agent-response.test.mjs"
    Then markdown-twin-canonical-link: the test run passes with at least one test
