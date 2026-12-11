Done — Fetch local Figma variables: typed REST fetcher, validation, and focused tests.

Done — Add a local sync command: read credentials from environment variables and save the raw response safely.

Done — Filter color collections: select Base, Theme, and Palette; exclude underscore-prefixed collections, path segments, and names.

Done — Normalize colors to DTCG: generated one DTCG token file per collection mode. Preserve direct aliases and composed-color references with Figma opacity metadata for Style Dictionary. Detect and report alias cycles, unresolved targets, and invalid component types instead of emitting invalid tokens.

Done — Validate tokens: check aliases, cycles, modes, values, and naming collisions.

Build CSS, SCSS, JavaScript, and JSON outputs with Style Dictionary.

- Done — SCSS
- Done — CSS
- Done — Javascript
- Done — JSON

Done — Import Theme extended collections as custom theme token files, applying mode-specific overrides.

Done — Prepare the qgds-tokens npm package and verify its packed contents.

Add GitHub Actions CI for tests, validation, and builds. See [PLAN](PLAN.md)

Add gated npm publishing after deciding on the release trigger.

Clarify difference between unit tests / validation / and build correctness and ensure CI scripts run at relevant point in the pipeline

Document setup, usage, and releases.

Future — Evaluate Android and iOS outputs after the initial formats are established.
