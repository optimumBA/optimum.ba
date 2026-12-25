Feature: Blog descriptions, related links and article image data

  This feature gives six blog posts their approved descriptions, links related
  posts at the bottom of five of them and adds the post image to the
  BlogPosting data.

  Scenario: Six posts carry the approved descriptions
    Given blog-ctr-descriptions-schema-links: the site is built
    Then blog-ctr-descriptions-schema-links: each post has exactly this description in its frontmatter and on its built page
      | usability-heuristics-for-ui-ux-design           | Jakob Nielsen's usability heuristics explained with practical UI/UX examples for evaluating interfaces and preventing user errors.      |
      | zero-downtime-deployments-with-fly-io           | How to eliminate deployment downtime on Fly.io by picking the right rollout strategy for Phoenix and web apps.                          |
      | getting-started-with-ash-framework-in-elixir    | Introduction to Ash Framework for Elixir: core concepts, resource modeling, and how to get started in a Phoenix project.                |
      | feature-preview-pr-review-apps-on-fly-io        | How to spin up isolated pull-request preview apps on Fly.io so developers and non-technical teammates can test features before merge.   |
      | optimum-elixir-ci-with-github-actions           | Practical Elixir and Phoenix CI setup on GitHub Actions: caching, formatting, static checks, test speed, and release verification.      |
      | maintaining-github-actions-workflows            | How to keep GitHub Actions workflows maintainable across repositories without duplicating CI YAML across Elixir projects.               |
    And blog-ctr-descriptions-schema-links: the existing test "sharing metadata and article descriptions describe canonical pages" in "tests/indexing.test.mjs" passes

  Scenario: Technical posts link to related posts at the bottom
    Given blog-ctr-descriptions-schema-links: the site is built
    Then blog-ctr-descriptions-schema-links: each built article links to these posts after its closing text
      | zero-downtime-deployments-with-fly-io        | Can't wait for this!                                                 | /blog/feature-preview-pr-review-apps-on-fly-io/ /blog/optimum-elixir-ci-with-github-actions/  |
      | getting-started-with-ash-framework-in-elixir | Happy coding with Ash framework!                                     | /blog/optimum-elixir-ci-with-github-actions/                                                  |
      | feature-preview-pr-review-apps-on-fly-io     | investment into higher productivity and quality of work down the line | /blog/zero-downtime-deployments-with-fly-io/ /blog/maintaining-github-actions-workflows/      |
      | optimum-elixir-ci-with-github-actions        | You can reach us at almir@optimum.ba                                 | /blog/maintaining-github-actions-workflows/ /blog/zero-downtime-deployments-with-fly-io/      |
      | maintaining-github-actions-workflows         | Let's bring your vision to life!                                     | /blog/optimum-elixir-ci-with-github-actions/ /blog/feature-preview-pr-review-apps-on-fly-io/  |

  Scenario: BlogPosting data names the post image only when the post has one
    Given blog-ctr-descriptions-schema-links: the site is built
    Then blog-ctr-descriptions-schema-links: the BlogPosting data of each built article has this image
      | usability-heuristics-for-ui-ux-design        | https://optimum.ba/images/blog/usability_heuristics_for_ui_ux_design.png        |
      | zero-downtime-deployments-with-fly-io        | https://optimum.ba/images/blog/zero_downtime_deployments_with_fly_io.png        |
      | getting-started-with-ash-framework-in-elixir | https://optimum.ba/images/blog/getting_started_with_ash_framework_in_elixir.png |
      | feature-preview-pr-review-apps-on-fly-io     | https://optimum.ba/images/blog/feature_preview_pr_review_apps_on_fly_io.png     |
      | optimum-elixir-ci-with-github-actions        | https://optimum.ba/images/blog/optimum_elixir_ci_with_github_actions.png        |
      | maintaining-github-actions-workflows         | https://optimum.ba/images/blog/maintaining_github_actions_workflows.png         |
      | opening-up-our-code                          | none                                                                            |
      | sunsetting-phx-tools                         | none                                                                            |

  Scenario: The request's verification command passes
    Then blog-ctr-descriptions-schema-links: this shell command exits with code 0
      """
      for f in usability-heuristics-for-ui-ux-design.md zero-downtime-deployments-with-fly-io.md getting-started-with-ash-framework-in-elixir.md feature-preview-pr-review-apps-on-fly-io.md optimum-elixir-ci-with-github-actions.md maintaining-github-actions-workflows.md; do grep -q '^description:' "content/blog/$f" || { echo "MISSING description: $f"; exit 1; }; done && grep -q 'image:' src/pages/blog/[slug].astro
      """
