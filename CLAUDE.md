# CLAUDE.md

Read `docs/HANDBOOK.md` before changing anything. It holds the publishing steps, design rules and writing rules.

- Astro, static output. `npm test` must pass before a push.
- Content is in `src/content/items/*.md` (one file per item) and `src/content/sections/*.md`. The schema is `src/content.config.ts`.
- Colours are only in `src/styles/tokens.json`; layout classes are in `src/styles/site.css`. Pages set neither.
- `src/layouts/Base.astro` is the frame for every page. `Section.astro` adds the sidebar.
- `public/labs/<id>/` holds standalone simulations shown in the frame through `embed`.
- Never merge to `main` without Iris's approval: it deploys.
