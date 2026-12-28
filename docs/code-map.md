# Local AST code map

Open [the committed offline map](code-map/index.html) in a browser after cloning,
or download `code-map-<commit>` from the **Local AST code map** GitHub Actions run
and open its `index.html`. Search a file or symbol, select a node, then follow
incoming/outgoing relationships or the link to its recorded source revision.
The viewer includes its JSON and assets, uses the shared Codex-inspired neutral light/dark palette with system fonts and visible keyboard focus, and makes no network requests. Clicking
an explicit source link opens GitHub. No hosted graph service is used.

## Rebuild

Use Python 3.11 and an isolated environment. Setup downloads the official
`graphifyy` package (double-y) and exact dependencies from PyPI; parsing itself
is offline and blocks socket/subprocess operations:

```sh
python3.11 -m venv /tmp/ev-lab-code-map-venv
/tmp/ev-lab-code-map-venv/bin/python -m pip install --require-hashes -r scripts/code_map_requirements.txt
/tmp/ev-lab-code-map-venv/bin/python scripts/code_map_test.py -v
/tmp/ev-lab-code-map-venv/bin/python scripts/code_map.py
/tmp/ev-lab-code-map-venv/bin/python scripts/code_map.py --check
```

An existing Graphify 0.9.88 isolated environment can run the same Python script.
Do not use `graphify install`, hooks, auto-detected providers or semantic commands
for this integration. There are no API keys, LLM requests, embeddings, paid
services, source uploads or model costs. The extractor is
`graphify.extract.extract(explicit_paths, root=isolated_root, parallel=False)`.
It does not import or run EV Lab code. Installed Graphify Python modules were
compared byte-for-byte with the official registry wheel; the wheel digest and
registry source are recorded in [the tool provenance](../scripts/code_map_tool.json).
The lock file includes registry SHA-256 hashes for every pinned base dependency.

## Local Graphify queries

The optional local Graphify MCP server expects `graphify-out/graph.json`.
Generate that ignored query copy with the same offline command, using the
isolated Python environment above:

```sh
/tmp/ev-lab-code-map-venv/bin/python scripts/code_map.py --output graphify-out
```

Pass the repository's absolute directory as `project_path` to `graph_stats`,
`query_graph`, `get_node` or `get_neighbors`. Check that output's `manifest.json`
for its indexed commit and source-dirty/coverage limitations before interpreting
an answer. Queries navigate the stored AST graph; they do not grant runtime
knowledge, execute project code or call a model. Regenerate this local copy after
source changes; CI artifacts do not overwrite a developer's local query cache.
The MCP loader can collapse duplicate identifiers and materialize dangling edge
endpoints as implicit nodes. Its node total is therefore not the number of
explicit extracted source symbols. Use the manifest/diagnostics for source
coverage, and treat implicit nodes as unresolved rather than discovered code.

## Scope and reproducibility

`scripts/code_map.py` enumerates **only `git ls-files`**, then selects `.ts`,
`.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs` and `.py` under `apps`, `packages`, `scripts`,
`tests` and `tools`. It rejects symlinks. It copies only selected bytes into a
fresh temporary corpus before invoking the AST extractor, so resolver walks
cannot read excluded or untracked files. `.local`, dependencies, build outputs,
generated files, private selected standards, secret/configuration files and
non-code inputs are excluded. The allowlist and exclusions are executable policy
in the script and covered by focused tests. Configuration JSON, SQL schemas,
prose and private standards are intentionally not indexed. Ordinary source modules
implementing credentials or private identity are code, not secret data files.

The map exports identifiers, file paths, line positions, structural edges and
confidence tags, never source bodies, rationale comments or literal payloads.
Rationale/comment and document-reference nodes are omitted from the structural export.
It preserves parallel edges and reports unresolved endpoints instead of inventing
nodes. This is a static navigation aid, not a complete runtime/control-flow,
security, authorization or test-coverage claim. Dynamic dispatch and excluded
external dependencies can remain unresolved.

`manifest.json` records the source commit, exact selected file hashes, aggregate
content digest, exclusion counts, parser warnings, missing coverage, a source-input dirty flag and zero model costs. A
committed snapshot can refer to the preceding source commit: the content digest
and `--check` establish whether its source bytes still match. No timestamps,
absolute checkout paths or random clustering are exported. Two generations of
the same tracked bytes and revision must be byte-identical. `--check` verifies
source hashes, graph diagnostics and the HTML's exact embedded graph.

## CI

[The workflow](../.github/workflows/code-map.yml) runs on **push to actual `main`**
(including merges), pull requests targeting `main`, and manual dispatch. Actions
are pinned to commit hashes. It has only `contents: read`, leaves no checkout
credentials, accepts no provider secrets, and publishes a 14-day downloadable
HTML/JSON/report artifact for the exact checked-out commit. It never commits,
pushes, deploys a website or rewrites source, so artifact refresh cannot create
recursive commits. Dependency installation is the only network-dependent build
step; the AST stage rejects network and child-process attempts. The generated
snapshot in this PR is reviewable; `main` CI artifacts refresh independently.
