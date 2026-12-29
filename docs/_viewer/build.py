#!/usr/bin/env python3
"""Build a self-contained, offline documentation viewer from canonical Markdown."""
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit
from collections import Counter
import argparse
import base64
import html
import json
import posixpath
import re

HERE = Path(__file__).resolve().parent
DOCS = HERE.parent
ID = r'(?:BR-\d{2}|FR-[A-Z]+-\d{3}|SCN-\d{2}|AC-\d{2}|NFR-\d{2}|DEC-\d{2}|STD-\d{2}|WF-\d{2}|CHG-\d{3})'


def slug(text):
    text = re.sub(r'[`*_]', '', text.lower())
    return re.sub(r'[^\w\- ]', '', text).replace(' ', '-')


def doc_url(path, anchor=''):
    return '#doc=' + quote(path, safe='/') + ('&anchor=' + quote(anchor, safe='') if anchor else '')


def inline(text, source):
    """Render the Markdown inline subset used here; never execute raw HTML."""
    tokens = []

    def token(value):
        tokens.append(value)
        return f'\x00{len(tokens)-1}\x00'

    def link(match):
        label, target = match.group(1), html.unescape(match.group(2))
        scheme = urlsplit(target).scheme.lower()
        if scheme and scheme not in ('https', 'http', 'mailto'):
            return label  # Refuse javascript:, data:, file: and other active URLs.
        if not scheme and not target.startswith('//'):
            dest, _, anchor = target.partition('#')
            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(source), unquote(dest))) if dest else source
            if resolved.startswith('_viewer/'):
                target = '#start' if resolved == '_viewer/index.html' else quote(resolved.removeprefix('_viewer/'), safe='/')
            elif resolved.endswith('.md') and not resolved.startswith(('../', '/')):
                target = doc_url(resolved, unquote(anchor))
            elif source == 'README.md' and target == '_viewer/index.html':
                target = '#start'
            else:
                target = '../' + resolved + ('#' + anchor if anchor else '')
        elif target.startswith('//'):
            return label
        external = ' target="_blank" rel="noopener noreferrer"' if scheme in ('http', 'https') else ''
        return token(f'<a href="{html.escape(target, quote=True)}"{external}>{label}</a>')

    text = html.escape(text)
    text = re.sub(r'`([^`]+)`', lambda m: token('<code>' + m[1] + '</code>'), text)
    text = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', link, text)
    text = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', text)
    return re.sub(r'\x00(\d+)\x00', lambda m: tokens[int(m[1])], text)


def render(raw, source):
    lines, out, i, headings, seen = raw.splitlines(), [], 0, [], Counter()
    while i < len(lines):
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        if line.startswith('```'):
            language, buf = line[3:].strip(), []
            i += 1
            while i < len(lines) and not lines[i].startswith('```'):
                buf.append(lines[i]); i += 1
            if i == len(lines):
                raise ValueError(f'Unclosed code fence: {source}')
            code = html.escape('\n'.join(buf))
            if language == 'mermaid':
                out.append('<figure class="diagram-source"><figcaption>Diagram · Mermaid source</figcaption><pre><code>' + code + '</code></pre></figure>')
            else:
                out.append('<pre><code>' + code + '</code></pre>')
            i += 1
            continue
        match = re.match(r'^(#{1,6}) (.*)', line)
        if match:
            level, title = len(match[1]), match[2]
            base = slug(title); count = seen[base]; seen[base] += 1
            anchor = base + (f'-{count}' if count else '')
            headings.append(dict(level=level, title=title, anchor=anchor))
            out.append(f'<h{level} id="{anchor}">{inline(title, source)}</h{level}>')
            i += 1
            continue
        if line.startswith('|') and i + 1 < len(lines) and re.match(r'^\|[\s|:-]+\|$', lines[i+1]):
            headers = [x.strip() for x in line.strip('|').split('|')]
            i += 2; rows = []
            while i < len(lines) and lines[i].startswith('|'):
                cells = [x.strip() for x in lines[i].strip('|').split('|')]
                if len(cells) != len(headers):
                    raise ValueError(f'Nonrectangular table: {source}:{i+1}')
                rows.append(cells); i += 1
            out.append('<div class="table-scroll" tabindex="0" role="region" aria-label="' + html.escape('Table: ' + ' / '.join(headers), quote=True) + '"><table><thead><tr>' + ''.join('<th scope="col">'+inline(x, source)+'</th>' for x in headers) + '</tr></thead><tbody>' + ''.join('<tr>'+''.join('<td>'+inline(x, source)+'</td>' for x in row)+'</tr>' for row in rows) + '</tbody></table></div>')
            continue
        if re.match(r'^[-*] |^\d+\. ', line):
            ordered = bool(re.match(r'^\d+\. ', line)); tag = 'ol' if ordered else 'ul'; items = []
            pattern = r'^\d+\. ' if ordered else r'^[-*] '
            while i < len(lines) and re.match(pattern, lines[i]):
                items.append(re.sub(pattern, '', lines[i])); i += 1
            out.append('<'+tag+'>'+''.join('<li>'+inline(x, source)+'</li>' for x in items)+'</'+tag+'>')
            continue
        buf = [line]; i += 1
        while i < len(lines) and lines[i].strip() and not re.match(r'^(#|\||```|[-*] |\d+\. )', lines[i]):
            buf.append(lines[i]); i += 1
        out.append('<p>'+inline(' '.join(buf), source)+'</p>')
    return '\n'.join(out), headings


def sections(raw, pattern):
    matches = list(re.finditer(r'^#{2,3} ('+pattern+r') — (.+)$', raw, re.M))
    result = []
    for n, match in enumerate(matches):
        end = matches[n+1].start() if n+1 < len(matches) else len(raw)
        body = raw[match.end():end].strip()
        # The final entry may be followed by non-record sections (e.g. API contract).
        body = re.split(r'^## (?!'+pattern+r')', body, maxsplit=1, flags=re.M)[0].strip()
        fields = dict(re.findall(r'^- ([^:\n]+): (.+)$', body, re.M))
        result.append(dict(id=match[1], title=match[2], fields=fields, raw=body, anchor=slug(match[1]+' — '+match[2])))
    return result


def tables(raw):
    lines = raw.splitlines(); result = []; i = 0
    while i < len(lines)-1:
        if lines[i].startswith('|') and re.match(r'^\|[\s|:-]+\|$', lines[i+1]):
            headers = [x.strip() for x in lines[i].strip('|').split('|')]; rows = []; i += 2
            while i < len(lines) and lines[i].startswith('|'):
                rows.append([x.strip() for x in lines[i].strip('|').split('|')]); i += 1
            result.append(dict(headers=headers, rows=rows))
        else:
            i += 1
    return result


def build_data():
    paths = [DOCS/'README.md', *sorted(p for p in DOCS.rglob('*.md') if p != DOCS/'README.md' and '_viewer' not in p.relative_to(DOCS).parts)]
    documents, rawdocs = [], {}
    for path in paths:
        source = path.relative_to(DOCS).as_posix(); raw = path.read_text(encoding='utf-8'); rawdocs[source] = raw
        body, headings = render(raw, source)
        documents.append(dict(id=source, title=raw.splitlines()[0].removeprefix('# '), body=body, headings=headings, search=raw.lower(), raw=raw, words=len(raw.split())))
    bydoc = {d['id']: d for d in documents}
    business = sections(rawdocs['00_business_requirements.md'], r'BR-\d{2}')
    requirements, domains = [], []
    for path in sorted((DOCS/'specs').glob('*.md')):
        source = path.relative_to(DOCS).as_posix(); raw = rawdocs[source]
        rows = sections(raw, r'FR-[A-Z]+-\d{3}')
        domain = dict(id=path.stem, title=bydoc[source]['title'], source=source, requirements=[r['id'] for r in rows])
        domains.append(domain)
        for row in rows:
            row.update(source=source, domain=domain['id'], business=re.findall(r'BR-\d{2}', row['fields'].get('Release / business need', '')), scenarios=re.findall(r'SCN-\d{2}', row['fields'].get('Dependencies', '')))
            row['release'] = row['fields'].get('Release / business need', '').split('; [')[0]
            requirements.append(row)
    for b in business:
        b['source'] = '00_business_requirements.md'
        b['release'] = b['fields'].get('Proposed release', '').rstrip('.')
    scenarios = sections(rawdocs['10_delivery_and_acceptance.md'], r'SCN-\d{2}')
    for s in scenarios:
        s.update(source='10_delivery_and_acceptance.md', release=s['fields'].get('Proposed release', '').rstrip('.'))
    docs_tables = {key: tables(raw) for key, raw in rawdocs.items()}
    decisions = [dict(zip(('id','title','description','options','recommendation','owner','gate'), row)) for row in docs_tables['90_decision_log.md'][0]['rows']]
    for decision in decisions:
        decision['status'] = 'Accepted' if decision['gate'].startswith('Accepted ') else 'Partially accepted' if decision['gate'].startswith('Partially accepted ') else 'Open'
    journeys = [dict(zip(('id','title','description','actor','flow','failure','evidence'), row)) for row in docs_tables['02_user_journeys.md'][0]['rows']]
    for journey in journeys:
        journey['identity'] = journey['id']+' / '+journey['title']
    slices = [dict(zip(('id','title','description','paths','interface','verification','demo'), row)) for row in docs_tables['10_delivery_and_acceptance.md'][0]['rows']]
    acceptance = [dict(zip(('id','scenario','artifact','status'), row)) for row in docs_tables['10_delivery_and_acceptance.md'][1]['rows']]
    definitions = {}
    for d in documents:
        for heading in d['headings']:
            match = re.match('^('+ID+r')\b', heading['title'])
            if match:
                if match[1] in definitions:
                    raise ValueError('Duplicate definition '+match[1])
                definitions[match[1]] = dict(source=d['id'], anchor=heading['anchor'])
    for name in ('05_non_functional_requirements.md','90_decision_log.md','92_standards_and_glossary.md','99_change_history.md'):
        for table in docs_tables[name]:
            for row in table['rows']:
                if re.fullmatch(ID, row[0]):
                    if row[0] in definitions: raise ValueError('Duplicate definition '+row[0])
                    definitions[row[0]] = dict(source=name, anchor='')
    for a in acceptance:
        definitions[a['id']] = dict(source='10_delivery_and_acceptance.md', anchor='acceptance-evidence-register')
    for j in journeys:
        match = re.match(r'WF-\d{2}',j['identity'])
        definitions[match[0]] = dict(source='02_user_journeys.md', anchor='journey-register')
    # Fail builds when docs links or coverage drift, instead of silently losing records.
    for d in documents:
        for match in re.finditer(r'href="(#doc=[^"]+)"', d['body']):
            route = html.unescape(match[1]); parts = dict(x.split('=',1) for x in route[1:].split('&'))
            target = unquote(parts['doc']); anchor = unquote(parts.get('anchor',''))
            if target not in bydoc: raise ValueError('Missing document '+target)
            if anchor and anchor not in {h['anchor'] for h in bydoc[target]['headings']}:
                raise ValueError('Missing anchor '+target+'#'+anchor)
    assert business and requirements and scenarios and domains, 'Missing required catalogues'
    assert all(r['business'] and all(b in definitions for b in r['business']) for r in requirements), 'BR references missing'
    assert all(r['scenarios'] and all(s in definitions for s in r['scenarios']) for r in requirements), 'Scenario references missing'
    trace = rawdocs['91_traceability.md']
    assert all(r['id'] in trace for r in business+requirements), 'Traceability drift'
    assert {a['id'].replace('AC-','SCN-') for a in acceptance} == {s['id'] for s in scenarios}, 'Acceptance drift'
    checks = [dict(title='Canonical documents', detail=f'{len(documents)} Markdown sources embedded'), dict(title='Requirement traceability', detail=f'{len(business)} business and {len(requirements)} functional requirements mapped'), dict(title='Acceptance mapping', detail=f'{len(scenarios)} scenarios linked to evidence slots; none executed'), dict(title='Links and identifiers', detail=f'{len(definitions)} unique IDs and all embedded document links checked')]
    # Use document history as the deterministic revision date, never build time.
    dates = re.findall(r'\d{4}-\d{2}-\d{2}',rawdocs['99_change_history.md'])
    aliases = json.loads((HERE/'anchor_aliases.json').read_text()) if (HERE/'anchor_aliases.json').exists() else {}
    for key, target in aliases.items():
        file, _, old_anchor = key.partition('#')
        if file not in bydoc or target not in {h['anchor'] for h in bydoc[file]['headings']}:
            raise ValueError('Invalid legacy heading alias '+key)
    return dict(anchorAliases=aliases, revision=dates[-1], docs=documents, business=business, requirements=requirements, domains=domains, scenarios=scenarios, decisions=decisions, journeys=journeys, slices=slices, acceptance=acceptance, tables=docs_tables, definitions=definitions, checks=checks)


def build(check=False):
    data = build_data()
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<','\\u003c').replace('\u2028','\\u2028').replace('\u2029','\\u2029')
    app = (HERE/'app.js').read_text(); css = (HERE/'style.css').read_text()
    # Embed the same icon and palette so the viewer works without the website.
    root = DOCS.parent
    icon = root/'apps/website/public/brand/ev-lab-icon-v2.png'
    tokens = (root/'packages/ui/tokens.css').read_text().split('*{box-sizing', 1)[0]
    css = tokens + css.replace('/*BRAND_ICON*/', base64.b64encode(icon.read_bytes()).decode('ascii'))
    assert '</script' not in app.lower() and '</style' not in css.lower()
    output = (HERE/'template.html').read_text().replace('/*STYLE*/',css).replace('/*DATA*/',payload).replace('/*APP*/',app)
    target = HERE/'index.html'
    if check:
        if not target.exists() or target.read_text() != output:
            raise SystemExit('Viewer is stale. Run python3 docs/_viewer/build.py')
    else:
        target.write_text(output,encoding='utf-8')
    print(f'{"Checked" if check else "Built"} {len(data["docs"])} documents, {len(data["requirements"])} requirements, {len(data["definitions"])} IDs; {len(data["checks"])} structural checks passed.')


if __name__ == '__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('--check',action='store_true')
    build(parser.parse_args().check)
