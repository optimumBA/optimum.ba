Feature: Company pages, blog archive, metadata, feeds, and redirects

  @SITE-1
  Scenario: Homepage renders consulting, products, tools, archives, recent posts, contact, and shared footer
    Given the site build outputs are present
    Then dist/index.html publishes main navigation, consulting, products, tools, archived repositories, contact, and shared footer links
    And dist/index.html lists the 3 newest non-draft blog posts in newest-first order

  @SITE-2
  Scenario: Information pages share metadata and omit analytics while 404 stays noindex without Markdown twins
    Given the site build outputs are present
    Then /about/, /contact/, and /privacy/ publish metadata, active footer state, verified contact, and no analytics script
    And dist/404.html is non-empty, noindex, free of analytics, links back to the site, and has no Markdown twin

  @SITE-3
  Scenario: Blog archive and article pages uphold ordering, descriptions, TOC anchors, images, highlighting, and BlogPosting JSON-LD
    Given the site build outputs are present
    Then dist/blog/index.html lists every non-draft post in newest-first order
    And every built article page has valid heading hierarchy, descriptions, TOC anchors, BlogPosting JSON-LD, syntax highlighting, and responsive images

  @SITE-4
  Scenario: RSS feeds match published posts and legacy portfolio paths redirect to #work
    Given the site build outputs are present
    Then dist/index.xml, dist/blog/index.xml, and dist/portfolio/index.xml publish valid RSS 2.0 feeds matching published posts
    And dist/_redirects permanently redirects /portfolio and /portfolio/ to /#work
