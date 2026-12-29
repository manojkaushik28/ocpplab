# Find a public guide in EV Lab

Open `/docs` and use **Search public guides**. Try `CLI`, `account`, or
`evidence`. The directory includes the 21 public destinations in the current
build. It uses the existing guide titles, descriptions, categories and link
labels from product, developer and documentation pages.

Type to filter. Each word must occur somewhere in the same guide's metadata.
The search ignores case and repeated spacing and normalizes Unicode text.
Press Enter to move focus to the result count. Use **Clear search** or press
Escape while the field has text to restore the directory. The search accepts
at most 120 characters. If JavaScript is unavailable, **Browse all public
guides** still opens the complete list of links.

The page filters already-rendered cards locally. The query stays in the input
field. The search makes no requests and uses no storage. Guide bodies, private
workspace records, internal project files and credentials are outside the index.

## Local checks

Run these commands in order from the repository root with the checked-in
dependencies installed.

```sh
npm run build
python3 -I -B tests/guide_search_test.py
```

The static checks compare the generated metadata and destinations against
the public page registry, verify route boundaries and exclude private body
sentinels. The emitted JavaScript runs against controlled DOM events for
search, focus, reset, empty results, length limits and the fallback directory.
The checks cover the built assets and interaction handlers. Screen-reader and release qualification remain open.

## Local browser verification

The public /docs directory searches 20 guide titles, descriptions, category labels and link labels locally. It preserves browsing without JavaScript. Three static checks and five handler cases passed. Chrome verified a CLI match, keyboard focus, empty results, Escape, reset and the 375 px layout.

See the [integrated browser checks](../planning/evidence/dev088-dev106-browser-delivery.json).
