# Site handbook

## Addresses

| Address | Holds | Repo |
|---|---|---|
| `/` | Main page | this one |
| `/radio/` `/radar/` `/networks/` `/apps/` | Sections | this one |
| `/<section>/<item>/` | Project pages and framed simulations | this one |
| `/map/`, `/about/` | Map of all work, profile | this one |
| `/labs/<id>/` | Standalone simulations, full screen | this one |
| `/shared.css` | Colours and fonts for pages Astro does not build | this one |
| `/robots.txt`, `/sitemap.xml` | Search engines: this repo's pages, and a pointer to `/rf-academy/sitemap.xml` | this one |
| `/og/` | Link preview pictures, 1200 × 630 | this one |
| `/rf-academy/<page>/` | Story, atlas, roadmap, radio and radar labs | rf-academy |
| `/rf-lab/` | The RF Lab app | rf-lab |

## Repos

This repo is the hub: the frame, the section pages, one page per project, `robots.txt` and the main sitemap. A project keeps its own repo, and GitHub Pages serves it at `mohammediris.com/<repo>/` when it has a website.

| New work | Where it goes | What to add here |
|---|---|---|
| App or tool to download | Its own repo, no website | An item with page text, `source:` and `download:` |
| App that runs in the browser | Its own repo, with GitHub Pages | An item with page text and `app: /<repo>/`, and the address in `elsewhere` in `scripts/check.mjs`. The sitemap follows |
| Many pages of teaching material | Its own repo, with GitHub Pages and its own `sitemap.xml` | An item, and one `Sitemap:` line in `public/robots.txt` |
| Single simulation or note | This repo | An item with `embed:` or page text |

A page published from another repo needs a title, a description, a canonical address, a preview picture and a "Main page" link.

## Publishing

1. Work starts as a draft: add `src/content/items/<id>.md` with `status: draft`. Drafts are never built.
2. Go through the checklist.
3. Set `status: published` and open a pull request. Merging deploys it.
4. Work that is replaced gets `status: archived`.

| Source | Steps |
|---|---|
| Page in another repo | `open:` with its address, or `app:` and page text for a browser app |
| App or tool | Write the page text under the front matter; add `source:` and `download:` |
| Claude artifact | Copy its files to `public/labs/<id>/`, set `embed: /labs/<id>/index.html` |
| Note | Write it under the front matter with `kind: Notes` |
| New section | Add `src/content/sections/<id>.md`. The header, dial, map and section page follow |

### Item file

```yaml
title: OSPF lab
seoTitle: Interactive OSPF lab and simulator   # optional: search results and link previews, 70 characters
section: networks
group: Simulators          # heading in the sidebar
kind: Simulation
order: 1
summary: Adjacencies, LSA flooding and SPF, packet by packet. Twenty lessons.   # 140 characters at most
status: published          # draft, published, archived
updated: 2026-12-23
embed: /labs/ospf/index.html   # or open:, or page text
image: ../../assets/shots/ospf.jpg
alt: Four routers after a link failure
related: [network-tools]   # dotted lines on the map
keywords: [routing, LSA]   # search only
```

The build stops if a field is missing, unknown or misspelled.

### Checklist

- Every part of it can be explained by its author.
- Figures have a source or say "typical". Simulations state what they simplify.
- No client names, site details, real addresses or logs, screenshots included.
- Works on a phone and with a keyboard.
- Screenshots match the current version.
- Every link opens for a visitor who is not signed in. A file in a private repo does not.

## Search

- Search engines ignore everything after `#`. A page that should be found needs a path, its own title and description, and text in the HTML.
- `seoTitle` says what a page is in the words people search for. The heading on the page stays `title`.
- Structured data (`src/lib/schema.ts`) states only what the page also shows.
- RF Academy addresses are listed in `scripts/rf-academy-routes.txt`; publish a new page there before linking to it here.

## Writing

- Titles name the thing. A question is used as a title only in teaching material, and only when the question is the lesson.
- State facts. No instructions for obvious controls, no explanations of the page itself, no slogans.
- The home page has one opening line and one `line` per section (40 characters at most). They suggest. They never explain, give steps or describe what a control does.
- One summary line per item. Technical terms are fine; do not define them outside teaching pages.
- Sentence case. No exclamation marks, no emoji, no first-person commentary.
- No tours, welcome messages, "coming soon" or placeholders. Unfinished work stays a draft.

## Design

- Every page uses the shared frame: logo to the main page, sections, search, Map, About. Section pages add the sidebar.
- Colours come from `src/styles/tokens.json`, with dark and light values. `signal` marks the current item and the one main button. `trace` marks links and live lines.
- Newsreader for titles, IBM Plex Sans for everything else.
- In field animations orange is E, cyan is H and violet is power. Nothing else in those views uses them.
- Corners: 8 px on controls, 12 px on pictures, cards and panels. Motion stops under reduced motion.
- Controls are 44 px high on pages. In labs and instruments they are 36 px, and 44 px by touch.
- In labs, sliders, ticks and the main button use `trace`, because orange belongs to E there. `signal` still marks what is on.
- Pages in `public/labs/` and other repos on this domain link `/shared.css`, load nothing from other hosts, and have a "Main page" link when they are not in a frame.

## Standards

| Area | Standard |
|---|---|
| Accessibility | [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) |
| Design values | [Design Tokens format 2025.10](https://www.designtokens.org/tr/2025.10/) |
| Documentation | [Diátaxis](https://diataxis.fr/): one page, one job |
| Writing | [Google developer style guide](https://developers.google.com/style) |
| Versions | [Semantic Versioning](https://semver.org/) |
| Release notes | [Keep a Changelog](https://keepachangelog.com/) |
