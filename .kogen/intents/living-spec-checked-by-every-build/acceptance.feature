Feature: Living spec checked by every Build

  This feature runs the living spec the way every Build runs it, through the check configured for the project.

  Scenario: Every Build runs the spec check right after the build check
    Given living-spec-checked-by-every-build: the checkout configures the check "build" running "npm run build"
    Then living-spec-checked-by-every-build: the check "spec" running "sh spec/check.sh" comes right after the check "build"

  @living-spec-restore
  Scenario: The spec check fails on a broken promise
    Given living-spec-checked-by-every-build: a copy of the checkout with only 3 posts in "content/blog"
    When living-spec-checked-by-every-build: the copy loses the lines starting "/portfolio" from "static/_redirects"
    And living-spec-checked-by-every-build: the configured check "spec" runs in the copy
    Then living-spec-checked-by-every-build: the run fails with requirement "SITE-4" reported as failed

  Scenario: The spec check passes after the posts change and covers every requirement
    Given living-spec-checked-by-every-build: a copy of the checkout with only 3 posts in "content/blog"
    When living-spec-checked-by-every-build: the copy publishes one more post in "content/blog" and a new rule in "src/styles/brand.css"
    And living-spec-checked-by-every-build: the configured check "spec" runs in the copy
    Then living-spec-checked-by-every-build: the run passes and "spec/check.sh" is executable
    And living-spec-checked-by-every-build: the new post and style rule are in the built site
    And living-spec-checked-by-every-build: no file under "spec" holds a full commit hash
    And living-spec-checked-by-every-build: each requirement is defined in prose, tagged in a feature and reported as passed
      | requirement | prose                                   | feature                                        |
      | SITE-1      | spec/prose/01-site-and-blog.md          | spec/features/01-site-and-blog.feature         |
      | SITE-2      | spec/prose/01-site-and-blog.md          | spec/features/01-site-and-blog.feature         |
      | SITE-3      | spec/prose/01-site-and-blog.md          | spec/features/01-site-and-blog.feature         |
      | SITE-4      | spec/prose/01-site-and-blog.md          | spec/features/01-site-and-blog.feature         |
      | DISC-1      | spec/prose/02-discovery-and-headers.md  | spec/features/02-discovery-and-headers.feature |
      | DISC-2      | spec/prose/02-discovery-and-headers.md  | spec/features/02-discovery-and-headers.feature |
      | DISC-3      | spec/prose/02-discovery-and-headers.md  | spec/features/02-discovery-and-headers.feature |
      | DISC-4      | spec/prose/02-discovery-and-headers.md  | spec/features/02-discovery-and-headers.feature |
      | AGNT-1      | spec/prose/03-agent-markdown.md         | spec/features/03-agent-markdown.feature        |
      | AGNT-2      | spec/prose/03-agent-markdown.md         | spec/features/03-agent-markdown.feature        |
      | AGNT-3      | spec/prose/03-agent-markdown.md         | spec/features/03-agent-markdown.feature        |
      | AGNT-4      | spec/prose/03-agent-markdown.md         | spec/features/03-agent-markdown.feature        |

  @living-spec-restore
  Scenario: The spec check rejects lost coverage or integrity
    Given living-spec-checked-by-every-build: a copy of the checkout with only 3 posts in "content/blog"
    When living-spec-checked-by-every-build: the copy defines one more requirement in "spec/prose/01-site-and-blog.md" written like "SITE-4"
    And living-spec-checked-by-every-build: the configured check "spec" runs in the copy
    Then living-spec-checked-by-every-build: the run fails naming that requirement
    When living-spec-checked-by-every-build: the copy restores "spec/prose/01-site-and-blog.md"
    And living-spec-checked-by-every-build: the copy defines "SITE-4" a second time in "spec/prose/01-site-and-blog.md"
    And living-spec-checked-by-every-build: the configured check "spec" runs in the copy
    Then living-spec-checked-by-every-build: the run fails although "SITE-1 SITE-2 SITE-3 SITE-4 DISC-1 DISC-2 DISC-3 DISC-4 AGNT-1 AGNT-2 AGNT-3 AGNT-4" are still reported as passed
    When living-spec-checked-by-every-build: the copy restores "spec/prose/01-site-and-blog.md"
    And living-spec-checked-by-every-build: the copy drops the last step of "spec/features/01-site-and-blog.feature"
    And living-spec-checked-by-every-build: the configured check "spec" runs in the copy
    Then living-spec-checked-by-every-build: the run fails although "SITE-1 SITE-2 SITE-3 SITE-4 DISC-1 DISC-2 DISC-3 DISC-4 AGNT-1 AGNT-2 AGNT-3 AGNT-4" are still reported as passed
    When living-spec-checked-by-every-build: the copy restores "spec/features/01-site-and-blog.feature"
    And living-spec-checked-by-every-build: the copy gives the first step of "spec/features/01-site-and-blog.feature" a second definition in "spec/steps.mjs"
    And living-spec-checked-by-every-build: the configured check "spec" runs in the copy
    Then living-spec-checked-by-every-build: the run fails

  Scenario: The spec README explains why there is no Quint model
    Then living-spec-checked-by-every-build: the file "spec/README.md" contains "no Quint model"
