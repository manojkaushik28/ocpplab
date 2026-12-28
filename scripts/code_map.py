#!/usr/bin/env python3
"""Rebuild an offline static code map from explicitly allowlisted tracked source.

No project code is imported or executed. Graphify's local AST API is the only
extraction path. Network and subprocess audit guards are active during parsing.
"""
from __future__ import annotations

import argparse
import collections
import contextlib
import io
import re
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path, PurePosixPath
import subprocess
import sys
import tempfile

VERSION = '0.9.88'
ROOTS = {'apps', 'packages', 'scripts', 'tests', 'tools'}
EXTENSIONS = {'.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py'}
DENIED_PARTS = {'.git', '.local', '.venv', 'venv', 'node_modules', 'vendor',
                'dependencies', 'build', 'dist', 'coverage', '__pycache__',
                'private-standards', 'private_standards', 'standards', 'generated'}
DENIED_NAMES = {'app.json', 'config.json', 'config.example.json', 'package-lock.json',
                'private-validations.js', 'pinned_build.js'}
GENERATED = Path('docs/code-map')


def encode(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=True, separators=(',', ':'))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def selection_reason(name):
    p = PurePosixPath(name)
    lower = [part.lower() for part in p.parts]
    if not p.parts or p.parts[0] not in ROOTS:
        return 'outside-source-allowlist'
    if any(part in DENIED_PARTS for part in lower):
        return 'dependency-build-private-or-local'
    if (p.name.lower() in DENIED_NAMES or p.name.startswith('.env')
            or p.suffix.lower() in {'.pem', '.key', '.p12', '.pfx'}
            or any(part in {'secrets', 'secret', 'credentials'} for part in lower[:-1])):
        return 'secret-or-configuration'
    if p.suffix.lower() not in EXTENSIONS:
        return 'unsupported-or-non-code'
    # Generated private declaration alias contains no implementation and is
    # deliberately outside the map, as are selected-standard schema artifacts.
    if p.name == 'ocpp201-private.d.ts':
        return 'private-standard-artifact'
    return None


def tracked_sources(root):
    root = root.resolve()
    raw = subprocess.check_output(['git', 'ls-files', '-z'], cwd=root)
    names = sorted(raw.decode().rstrip('\0').split('\0'))
    selected, excluded, contents = [], collections.Counter(), {}
    for name in names:
        reason = selection_reason(name)
        if reason:
            excluded[reason] += 1
            continue
        path = root / name
        if path.is_symlink() or not path.is_file():
            raise RuntimeError('Source must be a regular tracked file: ' + name)
        if root not in path.resolve().parents:
            raise RuntimeError('Source escaped root: ' + name)
        contents[name] = path.read_bytes()
        selected.append({'path': name, 'sha256': sha(contents[name])})
    return names, selected, dict(sorted(excluded.items())), contents


def deny_external_activity(event, args):
    if event.startswith('socket.') or event in {'subprocess.Popen', 'os.system', 'os.posix_spawn', 'os.posix_spawnp'}:
        raise RuntimeError('Code map parsing forbids network and subprocess activity: ' + event)


def project_graph(raw, allowed):
    """Export structural identifiers only: never source bodies, comments or literals."""
    nodes = []
    omitted = {n['id'] for n in raw['nodes'] if n.get('file_type') in {'rationale', 'document', 'paper', 'image'}}
    for n in raw['nodes']:
        if n['id'] in omitted:
            continue
        sf = n.get('source_file', '')
        if sf not in allowed:
            # Keep external reference nodes, but never export unexpected paths.
            sf = ''
        node = {k: n[k] for k in ('id', 'label', 'type', 'line', 'line_end') if k in n}
        node['type'] = n.get('type') or ('function' if n.get('_callable') else n.get('file_type', 'symbol'))
        location = re.fullmatch(r'L(\d+)(?:[-:]L?(\d+))?', str(n.get('source_location', '')))
        if location:
            node['line'] = int(location[1])
        node['source_file'] = sf
        node['_origin'] = 'ast'
        nodes.append(node)
    # Duplicate identifiers are reported, not silently rewritten.
    nodes.sort(key=encode)
    edges = [{k: e[k] for k in ('source', 'target', 'relation', 'type', 'confidence') if k in e}
             for e in raw['edges'] if e['source'] not in omitted and e['target'] not in omitted]
    for e in edges:
        e['_origin'] = 'ast'
    edges.sort(key=encode)
    return {'directed': True, 'multigraph': True,
            'graph': {'schema_version': 'ev-lab-code-map@1', 'graphify_version': VERSION,
                      'mode': 'local-ast-only'}, 'nodes': nodes, 'links': edges}


def inventory(graph):
    ids = {n['id'] for n in graph['nodes']}
    unresolved = collections.Counter()
    for e in graph['links']:
        for side in ('source', 'target'):
            if e[side] not in ids:
                unresolved[e[side]] += 1
    return {'nodes': len(graph['nodes']), 'edges': len(graph['links']),
            'duplicateNodeIds': len(graph['nodes']) - len(ids),
            'mappedSourceFiles': len({n['source_file'] for n in graph['nodes'] if n['source_file']}),
            'unresolvedEndpoints': len(unresolved),
            'edgesWithUnresolvedEndpoints': sum(any(e[s] not in ids for s in ('source', 'target')) for e in graph['links']),
            'unresolvedReferences': [{'id': k, 'edgeEndpointOccurrences': v} for k, v in sorted(unresolved.items())],
            'relations': dict(sorted(collections.Counter(e.get('relation', e.get('type', 'unknown')) for e in graph['links']).items()))}


def html(graph, manifest):
    template = Path(__file__).with_name('code_map_viewer.html').read_text()
    payload = encode({'graph': graph, 'manifest': manifest}).replace('<', '\\u003c')
    return template.replace('/*__CODE_MAP_DATA__*/', payload)


def report(manifest, stats):
    missing = '\n'.join('- `' + p + '`' for p in manifest['unmappedSources']) or '- None'
    return f'''# EV Lab static code map

- Source commit: `{manifest['sourceCommit']}`
- Source inputs dirty at extraction: **{manifest['sourceDirty']}** (generated outputs excluded).
- Source content digest: `{manifest['sourceContentSha256']}`
- Tool: official `graphifyy=={VERSION}`; local AST extraction only.
- Tracked source files selected: **{manifest['selectedSourceFiles']}** of {manifest['trackedFiles']} tracked files.
- Files represented by source-owned nodes: **{stats['mappedSourceFiles']}**.
- Structural nodes: **{stats['nodes']}**; directed edges (parallel relations retained): **{stats['edges']}**.
- Unresolved endpoint identifiers: **{stats['unresolvedEndpoints']}** across **{stats['edgesWithUnresolvedEndpoints']}** edges.
- Duplicate node identifiers: **{stats['duplicateNodeIds']}**.
- LLM calls / input tokens / output tokens / cost USD: **0 / 0 / 0 / 0**.
- Network and subprocess operations during parsing: **blocked by Python audit hook**.

Open [index.html](index.html) directly in a browser. It embeds all data and assets;
no server, CDN, model, API key, provider account or upload is needed. JSON is in
[graph.json](graph.json); exact source hashes, exclusions and coverage are in
[manifest.json](manifest.json); every unresolved identifier is in
[diagnostics.json](diagnostics.json).

Parser warnings (including partial syntax recovery) are retained verbatim with
portable source paths in `manifest.json`. Large maps are searched/paged in the
viewer; its diagram shows only the selected node's first 12 neighbors.

This is a static structural map, not a complete runtime model. Dynamic dispatch,
reflective calls, package aliases and dependencies outside the selected corpus
may remain unresolved. TypeScript declarations and tests are included. SQL,
configuration, prose, private selected standards, dependencies, generated outputs
and untracked files are excluded. AST resolution can infer links; confidence tags
are retained. No missing node or edge is fabricated. Source bodies, comments and
literal payloads are not exported. Node labels are identifiers from the code.

## Selected files without source-owned nodes

{missing}
'''


def check(root, output, selected):
    manifest = json.loads((output / 'manifest.json').read_text())
    graph = json.loads((output / 'graph.json').read_text())
    assert manifest['sources'] == selected, 'Source bytes changed: regenerate the map'
    assert manifest['sourceContentSha256'] == sha(encode(selected).encode())
    assert manifest['toolVersion'] == VERSION
    assert manifest['llm'] == {'calls': 0, 'inputTokens': 0, 'outputTokens': 0, 'costUsd': 0}
    assert inventory(graph) == json.loads((output / 'diagnostics.json').read_text())
    assert (output / 'index.html').read_text() == html(graph, manifest), 'HTML/data drift'
    for n in graph['nodes']:
        assert not n['source_file'] or n['source_file'] in {s['path'] for s in selected}
    print(encode({'status': 'checked', 'sourceCommit': manifest['sourceCommit'], 'selectedFiles': len(selected), 'nodes': len(graph['nodes']), 'edges': len(graph['links'])}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=GENERATED)
    parser.add_argument('--check', action='store_true', help='Check committed map against current tracked source bytes')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    output = args.output.resolve()
    names, selected, excluded, contents = tracked_sources(root)
    if args.check:
        check(root, output, selected)
        return
    if importlib.metadata.version('graphifyy') != VERSION:
        raise RuntimeError('Use the exact Graphify version in scripts/code_map_requirements.txt')
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
    source_dirty = subprocess.run(['git', 'diff', '--quiet', 'HEAD', '--', *contents], cwd=root).returncode != 0
    # Only selected tracked bytes are materialized. Resolver walks cannot discover
    # .local, config, private standards, node_modules or untracked files.
    with tempfile.TemporaryDirectory(prefix='ev-lab-code-map-') as tmp:
        scan = Path(tmp).resolve() / 'source'
        scan.mkdir()
        for name, data in contents.items():
            p = scan / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
        from graphify.extract import extract
        previous = Path.cwd()
        os.chdir(scan)
        sys.addaudithook(deny_external_activity)
        warnings = io.StringIO()
        try:
            with contextlib.redirect_stderr(warnings):
                raw = extract([scan / s['path'] for s in selected], cache_root=Path(tmp).resolve() / 'cache', root=scan, parallel=False)
        finally:
            os.chdir(previous)
        if raw.get('input_tokens') or raw.get('output_tokens'):
            raise RuntimeError('AST extraction unexpectedly used tokens')
        if raw.get('failed_sources'):
            failed = [str(Path(p).relative_to(scan)) for p in raw['failed_sources']]
            raise RuntimeError('AST extraction failed for: ' + ', '.join(failed))
    if any((root / name).read_bytes() != data for name, data in contents.items()):
        raise RuntimeError('Tracked source changed during extraction')
    graph = project_graph(raw, contents)
    stats = inventory(graph)
    if not stats['nodes'] or not stats['edges']:
        raise RuntimeError('Empty extraction')
    covered = {n['source_file'] for n in graph['nodes']}
    manifest = {'format': 'ev-lab-code-map-manifest@1', 'sourceCommit': commit,
                'sourceContentSha256': sha(encode(selected).encode()),
                'sourceDirty': source_dirty,
                'extractionWarnings': warnings.getvalue().replace(str(scan)+'/', '').strip().splitlines(),
                'omittedCommentOrDocumentNodes': sum(n.get('file_type') in {'rationale', 'document', 'paper', 'image'} for n in raw['nodes']),
                'toolPackage': 'graphifyy', 'toolVersion': VERSION,
                'trackedFiles': len(names), 'selectedSourceFiles': len(selected),
                'exclusions': excluded, 'sources': selected,
                'unmappedSources': sorted(set(contents) - covered),
                'llm': {'calls': 0, 'inputTokens': 0, 'outputTokens': 0, 'costUsd': 0},
                'networkDuringParse': 'blocked', 'subprocessDuringParse': 'blocked'}
    output.mkdir(parents=True, exist_ok=True)
    for name, data in {'graph.json': encode(graph)+'\n', 'manifest.json': json.dumps(manifest, indent=2)+'\n',
                       'diagnostics.json': json.dumps(stats, indent=2)+'\n', 'index.html': html(graph, manifest),
                       'GRAPH_REPORT.md': report(manifest, stats)}.items():
        pending = output / (name + '.tmp')
        pending.write_text(data)
        pending.replace(output / name)
    print(encode({'status': 'generated', **{k: v for k, v in stats.items() if k != 'unresolvedReferences'}}))


if __name__ == '__main__':
    main()
