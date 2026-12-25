Feature: Canonical Link header on page responses

  This feature adds the canonical link to the Link header of 200 page responses.

  Scenario: The reported command passes and prints every link
    When markdown-canonical-link-header: I run this Node script from the repository root
      """
      import("./functions/_middleware.js").then(async ({onRequest}) => { const res = await onRequest({ request: new Request("https://optimum.ba/services/", { headers: { Accept: "text/markdown" } }), next: async () => new Response("<html></html>", { status: 200, headers: { "Content-Type": "text/html" } }), env: { ASSETS: { fetch: async () => new Response("# Services", { status: 200, headers: { "Content-Type": "text/markdown; charset=utf-8" } }) } } }); const link = res.headers.get("Link") || ""; console.log("Link:", link); if (!link.includes("rel=\"canonical\"")) process.exit(1); })
      """
    Then markdown-canonical-link-header: the script exits with code 0
    And markdown-canonical-link-header: the printed Link header holds exactly these links in any order
      | <https://optimum.ba/services/>; rel="canonical"                         |
      | <https://optimum.ba/services.md>; rel="alternate"; type="text/markdown" |
      | <https://optimum.ba/llms.txt>; rel="describedby"; type="text/plain"     |
      | <https://optimum.ba/sitemap.xml>; rel="sitemap"; type="application/xml" |

  Scenario: A Markdown response names the requested origin and path as canonical and keeps its headers
    When markdown-canonical-link-header: a "HEAD" request for "https://preview.optimum-ba.pages.dev/about/?ref=feed" accepting "text/markdown" gets an HTML page with status 200 that varies on "Accept-Encoding"
    Then markdown-canonical-link-header: the response status is 200
    And markdown-canonical-link-header: the response has these headers
      | Content-Type  | text/markdown; charset=utf-8 |
      | Cache-Control | private, no-cache            |
      | Vary          | Accept-Encoding, Accept      |
    And markdown-canonical-link-header: the Link header holds exactly these links in any order
      | <https://preview.optimum-ba.pages.dev/about/>; rel="canonical"                         |
      | <https://preview.optimum-ba.pages.dev/about.md>; rel="alternate"; type="text/markdown" |
      | <https://preview.optimum-ba.pages.dev/llms.txt>; rel="describedby"; type="text/plain"  |
      | <https://preview.optimum-ba.pages.dev/sitemap.xml>; rel="sitemap"; type="application/xml" |

  Scenario: An HTML response carries the canonical link and a missing page carries none
    When markdown-canonical-link-header: a "GET" request for "https://optimum.ba/" accepting "text/html" gets an HTML page with status 200 that varies on "Accept-Encoding"
    Then markdown-canonical-link-header: the response status is 200
    And markdown-canonical-link-header: the response has these headers
      | Content-Type  | text/html; charset=utf-8 |
      | Cache-Control | private, no-cache        |
      | Vary          | Accept-Encoding, Accept  |
    And markdown-canonical-link-header: the Link header holds exactly these links in any order
      | <https://optimum.ba/>; rel="canonical"                                  |
      | <https://optimum.ba/index.md>; rel="alternate"; type="text/markdown"    |
      | <https://optimum.ba/llms.txt>; rel="describedby"; type="text/plain"     |
      | <https://optimum.ba/sitemap.xml>; rel="sitemap"; type="application/xml" |
    When markdown-canonical-link-header: a "GET" request for "https://optimum.ba/missing/" accepting "text/markdown" gets an HTML page with status 404 that varies on "Accept-Encoding"
    Then markdown-canonical-link-header: the response status is 404
    And markdown-canonical-link-header: the response has no Link header
