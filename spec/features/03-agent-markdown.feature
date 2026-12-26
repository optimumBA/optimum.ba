Feature: Generated Markdown twins and Pages content negotiation

  @AGNT-1
  Scenario: Public HTML pages produce clean Markdown twins and llms.txt discovery index
    Given the site build outputs are present
    Then every public HTML page has matching root and agent-content Markdown twins with a canonical footer and content parity
    And generated Markdown strips script, style, nav, footer, button, svg, hidden, and aria-hidden markup and text
    And dist/llms.txt includes agent-site.json guidance and public site resources

  @AGNT-2
  Scenario: Accept negotiation evaluates quality weights, case, zero weights, and tie-breaking accurately
    When wantsMarkdown evaluates Accept header quality cases
    Then wantsMarkdown selects text/markdown only when its positive weight is at least HTML and wildcard weights

  @AGNT-3
  Scenario: Pages middleware emits canonical Link, Vary, and Cache-Control headers and negotiates 200 GET and HEAD Markdown
    When the Pages middleware handles 200 HTML, GET and HEAD Markdown, non-GET, and non-HTML requests
    Then 200 HTML and Markdown responses carry Vary Accept, Cache-Control, and canonical plus discovery Link headers
    And Markdown responses strip downstream conditional headers and HTML validators, return empty HEAD bodies, and pass through non-HTML or non-GET requests
    And direct 200 GET and HEAD Markdown twin responses name their page as canonical while other twin responses carry no Link

  @AGNT-4
  Scenario: Pages middleware returns 404 and 503 Markdown failure responses cleanly
    When the Pages middleware handles 404 HTML and missing or non-Markdown backing asset responses
    Then 404 Markdown responses omit Link and return 404 text/markdown with empty HEAD body
    And missing or non-Markdown backing assets return 503 text/markdown with empty HEAD body
