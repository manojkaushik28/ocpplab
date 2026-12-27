# Documentation viewer user and build guide

**Description:** This guide explains how to open, navigate, rebuild and validate the offline documentation viewer. It identifies the source files, supported interactions and verification limits while keeping the Markdown requirements canonical.

Open [index.html](index.html) directly in a browser. The generated file is self-contained: it embeds all canonical Markdown content, styles and JavaScript. It needs no web server, package install, CDN, account or network connection. Browser storage is optional; unavailable storage does not stop navigation or theme switching.

The viewer follows the same dashboard approach as the requested reference: section navigation, business and functional cards, domain mapping, journey selection, protocol tables, build-plan/QA details, decision cards, a full-text document reader, contents links and nested detail drawers. Markdown remains canonical; editing a viewer card does not change requirements. Protocol support and implementation completion remain unverified.

Rebuild from the repository root:

```sh
python3 docs/_viewer/build.py
```

Verify that the generated viewer matches its sources:

```sh
python3 docs/_viewer/build.py --check
python3 -m unittest discover -s docs/_viewer -p 'test_*.py'
node --check docs/_viewer/app.js
```

`build.py` uses only Python's standard library. It excludes viewer helper files from the product-document catalogue, derives requirements/relationships from their canonical definitions, checks local document links/anchors and traceability, escapes HTML and restricts link schemes. Do not edit generated `index.html`; edit `template.html`, `style.css`, `app.js` or the canonical Markdown, then rebuild. Output is deterministic and includes no build-time timestamp.

Keyboard: Tab/Shift+Tab move through controls; Enter opens cards and activates links; Escape closes a detail drawer and returns focus to its trigger. Nested records expose Back. All docs supports full-text filtering and heading deep links. Browser Back/Forward restores document routes. The theme switch uses local preference storage when available. Print the current document or open detail using the browser print dialog.

Examples:

- `index.html#business`
- `index.html#requirements`
- `index.html#delivery` (legacy `#build` also works)
- `index.html#doc=specs/simulation.md`
- `index.html#doc=00_business_requirements.md&anchor=br-01--self-service-test-onboarding`

Mermaid code fences show the actual diagram source with a visible caption. The viewer does not substitute a generic drawing or load an external rendering library. The canonical ASCII screen layouts remain readable as preformatted blocks.

For local browser development, serve only on the loopback interface:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory docs/_viewer
```

Open `http://127.0.0.1:8765/`. This development server is optional; the distributed HTML works when opened as a local file.

## Verification recorded 2026-12-22

The eleven Python regression tests and JavaScript syntax check passed. The generated-file freshness check passed. Browser checks over the loopback server covered all nine sections, requirement search and R1 filtering, empty search results, nested business/functional detail with Back and Escape, protocol version/action filtering, full-text document search, heading deep links, build-slice handover, keyboard skip-link focus, dark/light mode and 390 px mobile layout. Tested mobile views had no page-level horizontal overflow; protocol tables scroll inside their own region. No browser console errors were observed.

Direct `file://` navigation is blocked by the browser automation environment, so direct-file execution was not browser-tested. Offline packaging is verified structurally: the HTML embeds content/styles/scripts, has no external script/style imports, and the application contains no fetch, WebSocket or XMLHttpRequest calls. External standard references open only when selected.

The substantive documentation review additionally checked index/traceability release and scenario consistency and split asynchronous report directions. Its findings are in [the review register](../97_substantive_review.md).

## Clear titles and descriptions

Business cards display each requirement’s full Description, rather than its former compressed need/outcome sentence. Functional and scenario cards also use their Description fields. Journeys, decisions, releases and delivery slices have separately named titles and descriptions; their detailed rules remain in their canonical documents. Every canonical document begins with a description of its purpose.

Renamed headings retain the stable requirement IDs. `anchor_aliases.json` maps previous heading fragments to the new headings so existing viewer deep links still open the intended record. Internal Markdown links and indexes use the new headings. The builder validates every alias destination.

## Responsive navigation and reading layout

The section navigation uses numbered cards with a title and short description, a visible current-section border and keyboard focus indicators. The grid adapts to available width. Under 640 px it sits behind the Browse sections disclosure, which shows the current section and collapses after navigation. Document contents is collapsible below 900 px. Requirement descriptions appear above the detail metadata at full width.

Browser validation covered navigation at 1440, 1104, 768, 550, 390 and 320 px: all nine cards stayed within the viewport with no horizontal page overflow or clipped card content. All nine views were checked at 390 px, along with search, nested details, Back/Escape focus return, contents disclosure and dark/light themes. No browser console errors were observed. Existing document links, offline packaging and the eleven regression tests remain checked by the commands above.
