Feature: Discovery metadata, sitemap, headers, routes, and analytics privacy

  @DISC-1
  Scenario: Public pages emit canonical, social, agent metadata, self-hosted styles and fonts, and homepage JSON-LD
    Given the site build outputs are present
    Then every public HTML page emits canonical, social, agent discovery metadata, and self-hosted styles and fonts
    And dist/index.html embeds WebSite, WebPage, and Organization JSON-LD matching agent-site.json

  @DISC-2
  Scenario: Sitemap lists canonical routes once without lastmod and robots.txt advertises sitemap and OAI-SearchBot
    Given the site build outputs are present
    Then dist/sitemap.xml lists every public HTML route once without 404, feeds, or lastmod
    And dist/robots.txt allows crawling for * and OAI-SearchBot and points to https://optimum.ba/sitemap.xml

  @DISC-3
  Scenario: Headers enforce security, MIME types, preview noindex, and immutable caching while _routes.json excludes static assets
    Given the site build outputs are present
    Then dist/_headers stays within 100 rules and enforces security, MIME types, preview noindex, and asset caching
    And dist/_routes.json includes /*, routes Markdown twins to the middleware, and excludes other static asset patterns

  @DISC-4
  Scenario: Analytics loads once only on canonical HTTPS optimum.ba and strips query parameters
    Given the site build outputs are present
    Then homepage and blog pages load /js/analytics.js while information pages omit it
    And static/js/analytics.js gates loading to https://optimum.ba once and strips query values via transformRequest
