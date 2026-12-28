# Code-map integration verification

The initial snapshot indexes source commit `254acbbd3a5b6e9f6f3f67ba1f0e6e16045aa630`
with `sourceDirty: false`. Its exact source content digest is in
[manifest.json](code-map/manifest.json).

Focused local checks completed:

- Ten policy/artifact tests passed, covering tracked-only enumeration, untracked
  exclusion, symlink refusal, configuration/private/dependency exclusions,
  network/subprocess refusal during parsing, structural projection, unresolved
  endpoints, parallel edges, deterministic order and safe HTML embedding.
- Two full AST generations were byte-identical across separate fresh temporary
  corpora. The artifact check passed against current tracked source hashes.
- Viewer JavaScript passed `node --check`.
- The installed official `graphifyy` 0.9.88 package's 95 Python modules matched
  its PyPI wheel byte-for-byte. All three pinned GitHub Action commits resolved
  to their upstream `action.yml` files.

Actual output: 978 selected tracked files; 10,276 nodes; 39,808 structural edges;
126 unresolved endpoint identifiers; 30 duplicate node IDs reported without
rewriting extractor results. The 334 rationale/comment nodes are omitted.
978 files have source-owned nodes; this includes file nodes. Graphify warned of
24 files with no extracted symbols beyond their file node and one fixture with
partial syntax recovery. Exact warnings are retained in the manifest. These are
coverage limitations, not runtime or correctness claims.

The first focused test exposed macOS `/var` versus `/private/var` temporary-path
normalization; resolving the root fixed it. Initial extraction coverage output
was therefore not accepted. The committed snapshot and repeated generation use
the resolved-root implementation.

CI publishes a fresh artifact on pushes to `main` and PRs targeting `main`;
it does not commit generated files. The GitHub execution result is independent
of these local checks and can be read from the branch's Actions/PR checks.
There were no model calls, provider invocations, application imports, private
standard reads, uploads, normal application rebuilds or service changes.
