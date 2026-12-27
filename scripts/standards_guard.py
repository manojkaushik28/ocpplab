"""Engineering checks for the approved local OCPP artifacts and publication boundary.

This is a reproducible artifact check, not a grant of redistribution rights.
"""
import hashlib
import gzip
import html
import io
import json
from pathlib import Path, PurePosixPath
import re
import stat
import tarfile
from urllib.parse import unquote
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BASELINE_PATH = ROOT / 'docs/standards/ocpp16-baseline-candidate.json'
REVIEW_PATH = ROOT / 'docs/standards/ocpp16-local-review.json'
PREFIX = 'OCPP_1.6_documentation/'
PRIVATE_OCPP201_MARKER = b'EVLAB_PRIVATE_OCPP201_GENERATED_VALIDATOR_V1'
MAX_PUBLICATION_ARCHIVE_BYTES = 20_000_000
MAX_PUBLICATION_ARCHIVE_MEMBERS = 4096
PRIVATE_GENERATED_NAMES = re.compile(
    r'^(?:(?:private|error)[-_.]validations|validators-(?:selected|all))'
    r'(?:\.min)?\.(?:[cm]?js)(?:\.(?:map|gz|br))?$', re.I)
PRIVATE_OCPP201_DIRECTORIES = {
    'ocpp201-runtime', 'ocpp201-candidate', 'dev044-validator',
    'dev044-integration', 'private-originals', 'private-originals16',
}
_STRING_ESCAPE = re.compile(rb'\\(?:\\|u\{([0-9a-fA-F]{1,6})\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2}))')


def _escaped_views(data):
    """Finite JS/JSON/HTML decoding, not arbitrary transformed-code analysis."""
    value = data
    if data.startswith((b'\xff\xfe', b'\xfe\xff')):
        try:
            value = data.decode('utf-16').encode('utf-8')
        except UnicodeError:
            pass
    yield value
    for _ in range(4):
        def replace(match):
            if match.group() == b'\\\\':
                return b'\\'
            number = next((part for part in match.groups() if part is not None), None)
            code = int(number, 16)
            return chr(code).encode('utf-8') if code <= 0x10ffff and not 0xd800 <= code <= 0xdfff else match.group()
        decoded = _STRING_ESCAPE.sub(replace, value)
        decoded = html.unescape(decoded.decode('utf-8', errors='replace')).encode('utf-8')
        if decoded == value:
            break
        yield decoded
        value = decoded


def _publication_name(name):
    """Validate actual output/member names; never inspect metadata path strings."""
    decoded = str(name)
    for _ in range(4):
        value = unquote(list(_escaped_views(decoded.encode('utf-8')))[-1].decode('utf-8'))
        if value == decoded:
            break
        decoded = value
    path = PurePosixPath(decoded)
    if (path.is_absolute() or '..' in path.parts or '\\' in decoded or
            re.match(r'^[A-Za-z]:', decoded) or re.search(r'[\x00-\x1f\x7f]', decoded)):
        raise ValueError('Unsafe publication path: ' + str(name))
    parts = {part.lower() for part in path.parts}
    basename = path.name.lower()
    if (parts & PRIVATE_OCPP201_DIRECTORIES or PRIVATE_GENERATED_NAMES.fullmatch(basename) or
            re.fullmatch(r'ocpp(?:201|[-_.]2[._]0[._]1)[-_.].*(?:private.*validator|validator.*private|generated[-_.]validator).*\.(?:[cm]?js)(?:\.(?:map|gz|br))?', basename)):
        raise ValueError('Private generated OCPP validator path in publication output: ' + str(name))
    return path.as_posix()


def _optional_private_fingerprints():
    """Additional exact-byte evidence only; public builds need no private cache."""
    names = [
        '.local/ocpp201-runtime/runtime/private-validations.js',
        '.local/ocpp201-runtime/runtime/pinned_build.js',
        '.local/ocpp201-runtime/artifacts/private-validations.js',
        '.local/dev044-integration/runtime/private-validations.js',
        '.local/dev044-integration/error-experiment/error-validations.js',
        '.local/dev044-validator/generated/validators-selected.mjs',
        '.local/dev044-validator/generated/validators-all.mjs',
    ]
    result = set()
    for name in names:
        path = ROOT / name
        try:
            if path.is_file() and not path.is_symlink() and path.resolve().is_relative_to((ROOT / '.local').resolve()) and 0 < path.stat().st_size <= MAX_PUBLICATION_ARCHIVE_BYTES:
                result.add(digest(path.read_bytes()))
        except OSError:
            # Optional preparation may not exist on a website-only checkout.
            continue
    return result


def digest(content):
    return hashlib.sha256(content).hexdigest()


def load_review():
    return json.loads(REVIEW_PATH.read_text())


def inspect_bundle(content, baseline):
    if len(content) > 10_000_000 or digest(content) != baseline['bundle_sha256']:
        raise ValueError('Archive differs from the approved OCPP baseline.')
    records = {}
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        if sum(i.file_size for i in archive.infolist()) > 20_000_000:
            raise ValueError('Unexpected expanded OCPP archive size.')
        seen = set()
        for info in archive.infolist():
            path = PurePosixPath(info.filename)
            if (info.filename in seen or path.is_absolute() or '..' in path.parts or
                    '\\' in info.filename or not info.filename.startswith(PREFIX) or
                    stat.S_ISLNK(info.external_attr >> 16)):
                raise ValueError('Unsafe or duplicate OCPP archive member.')
            seen.add(info.filename)
            if info.is_dir():
                continue
            data = archive.read(info)
            name = info.filename[len(PREFIX):]
            records[name] = {'path': name, 'sha256': digest(data), 'bytes': len(data)}
    approved = {a['path']: a for a in baseline['artifacts']}
    if len(approved) != len(baseline['artifacts']):
        raise ValueError('Duplicate approved artifact.')
    for name, record in approved.items():
        if records.get(name) != record:
            raise ValueError('Artifact differs from approved baseline: ' + name)
    return records


def verify_local_artifacts(root=ROOT):
    baseline_bytes = (root / 'docs/standards/ocpp16-baseline-candidate.json').read_bytes()
    baseline = json.loads(baseline_bytes)
    review = json.loads((root / 'docs/standards/ocpp16-local-review.json').read_text())
    if (digest(baseline_bytes) != review['approvedManifestSha256'] or
            baseline['bundle_sha256'] != review['bundleSha256']):
        raise ValueError('The approved manifest changed; repeat the baseline review.')
    cache = root / '.local/standards'
    records = inspect_bundle((cache / 'ocpp-1.6-official-bundle.zip').read_bytes(), baseline)
    inventory = {r['path']: {k: r[k] for k in ('path', 'sha256', 'bytes')} for r in review['artifacts']}
    if records != inventory or len(review['artifacts']) != len(inventory):
        raise ValueError('Complete archive inventory differs from the reviewed inventory.')
    for record in baseline['artifacts']:
        path = cache / PREFIX / record['path']
        if path.is_symlink() or not path.resolve().is_relative_to(cache.resolve()):
            raise ValueError('Artifact cache must contain local regular files.')
        data = path.read_bytes()
        if digest(data) != record['sha256'] or len(data) != record['bytes']:
            raise ValueError('Local artifact differs from approved baseline: ' + record['path'])
    schema_names = set()
    schema_ids = set()
    for record in review['artifacts']:
        if not record['path'].startswith('schemas/json/'):
            continue
        path = cache / PREFIX / record['path']
        data = path.read_bytes()
        schema = json.loads(data)
        if (digest(data) != record['sha256'] or len(data) != record['bytes'] or
                schema.get('id') != record['schemaId'] or
                schema.get('$schema') != record['schemaDraft'] or
                schema.get('id') in schema_ids):
            raise ValueError('Local schema differs from reviewed artifact: ' + record['path'])
        schema_ids.add(schema['id'])
        schema_names.add(Path(record['path']).stem)
    pairs = {r['action'] for r in review['actions']}
    expected = {a for a in schema_names if a + 'Response' in schema_names}
    if pairs != expected or len(review['actions']) != len(expected) or len(schema_names) != 2 * len(expected):
        raise ValueError('Action provenance must cover every request/response schema exactly once.')
    source = (root / 'apps/api/ocpp16.ts').read_text()
    match = re.search(r'export const LOCAL_ACTIONS = (\[[\s\S]*?\]);', source)
    if not match:
        raise ValueError('Local action declaration changed; repeat provenance review.')
    implemented = set(re.findall(r"'([A-Za-z]+)'", match[1]))
    if implemented != {a['action'] for a in review['actions'] if a['runtime'] == 'internal-lifecycle'}:
        raise ValueError('Implemented actions differ from the reviewed local subset.')
    for action in review['actions']:
        if not action['behaviorClauses'] or not action['usageDisposition']:
            raise ValueError('Missing behavior provenance or usage disposition.')
        for key, suffix in [('request', ''), ('response', 'Response')]:
            ref = action[key]
            name = 'schemas/json/' + action['action'] + suffix + '.json'
            if ref['path'] != name or ref['sha256'] != inventory[name]['sha256'] or not ref['payloadClause']:
                raise ValueError('Action schema provenance differs from the reviewed artifact.')
    for document in review['documents']:
        if document['sha256'] != records[document['path']]['sha256']:
            raise ValueError('Document provenance differs from the archive.')
    documents = {d['path']: d for d in review['documents']}
    for action in review['actions']:
        for ref in action['behaviorClauses']:
            if (ref['document'] not in documents or not re.fullmatch(r'[45]\.\d+', ref['section']) or
                    not 1 <= ref['pdfPage'] <= documents[ref['document']]['pdfPages']):
                raise ValueError('Invalid action clause/document provenance.')
        for key in ('request', 'response'):
            ref = action[key]
            if (ref['payloadDocument'] not in documents or not re.fullmatch(r'6\.\d+', ref['payloadClause']) or
                    not 1 <= ref['pdfPage'] <= documents[ref['payloadDocument']]['pdfPages']):
                raise ValueError('Invalid payload clause/document provenance.')
    for name in review['transportProvenance']['implementation'] + review['transportProvenance']['evidence']:
        if not (root / name).is_file():
            raise ValueError('Missing transport provenance reference: ' + name)
    errata = {e['document']: e for e in review['errataInventory']}
    for name, inventory in errata.items():
        if inventory['sha256'] != records[name]['sha256']:
            raise ValueError('Errata inventory differs from the pinned artifact.')
    for group in review['errataGroups']:
        inventory = errata[group['document']]
        if (not set(group['sections']).issubset({s['section'] for s in inventory['sections']}) or
                not set(group['actions']).issubset(pairs)):
            raise ValueError('Errata group has an unknown clause or action.')
    if (review['usage']['scope'] != 'approved-local-r0-only' or
            review['usage']['publicRedistribution'] != 'excluded-pending-separate-review'):
        raise ValueError('Usage disposition changed; review before broadening artifact access.')
    return {'archiveFiles': len(records), 'approvedExtractedArtifacts': len(baseline['artifacts']),
            'jsonSchemas': len(schema_names), 'actionPairs': len(pairs),
            'internalLifecycleActions': len(implemented), 'baselineSha256': baseline['bundle_sha256']}


def assert_no_normative_assets(directory, review=None, paths=None):
    """Reject originals, marked/private generated validators and unsafe archives.

    Checks exact fingerprints, private names and finitely decoded markers. This
    cannot identify every transformed derivative, string construction, arbitrary
    obfuscation or unsupported encoding/archive (including Brotli and legacy
    tar layouts). Code review still owns that boundary and redistribution review.
    No local download/cache or network is required for the website build.
    """
    review = review or load_review()
    directory = Path(directory)
    if not directory.is_dir() or directory.is_symlink():
        raise ValueError('Publication directory must be a regular directory.')
    fingerprints = {r['sha256'] for r in review['artifacts']} | {review['bundleSha256']}
    private_fingerprints = _optional_private_fingerprints()
    schema_ids = [r['schemaId'].encode() for r in review['artifacts'] if 'schemaId' in r]
    # The pinned 2.0.1 inventory widens only the exclusion boundary. It
    # cannot select a protocol baseline or enable a validator/adapter.
    candidate = json.loads((ROOT / 'docs/standards/ocpp201-baseline-candidate.json').read_text())
    for archive in candidate['archives']:
        fingerprints.add(archive['sha256'])
        fingerprints.update(record['sha256'] for record in archive['artifacts'])
    fingerprints.update(record['sha256'] for record in candidate['nestedArtifacts'])
    schema_ids.extend(record['id'].encode() for record in candidate['schemas'])
    forbidden_names = {Path(r['path']).name.lower() for r in review['artifacts'] if not r['path'].startswith('schemas/json/')}
    forbidden_names.update(Path(record['path']).name.lower() for archive in candidate['archives'] for record in archive['artifacts'] if record['path'].endswith('.pdf'))

    def check(data, name, depth=0, budget=None):
        name = _publication_name(name)
        if digest(data) in private_fingerprints:
            raise ValueError('Private generated OCPP validator in publication output: ' + name)
        if digest(data) in fingerprints or PurePosixPath(name).name.lower() in forbidden_names:
            raise ValueError('Official OCPP artifact in publication output: ' + name)
        for decoded in _escaped_views(data):
            if PRIVATE_OCPP201_MARKER in decoded:
                raise ValueError('Private generated OCPP validator marker in publication output: ' + name)
            if (b'$schema' in decoded and any(draft in decoded for draft in (b'draft-04/schema', b'draft-06/schema')) and any(marker in decoded for marker in schema_ids)):
                raise ValueError('Official OCPP schema body in publication output: ' + name)
        if budget is None:
            budget = [MAX_PUBLICATION_ARCHIVE_BYTES]

        def consume(stream, size=None):
            if size is not None and size > budget[0]:
                raise ValueError('Publication archive requires a separate size review: ' + name)
            value = stream.read(budget[0] + 1)
            if len(value) > budget[0]:
                raise ValueError('Publication archive requires a separate size review: ' + name)
            budget[0] -= len(value)
            return value

        def archive_depth():
            if depth >= 2:
                raise ValueError('Nested publication archive requires review: ' + name)

        if zipfile.is_zipfile(io.BytesIO(data)):
            archive_depth()
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                entries = archive.infolist()
                if len(entries) > MAX_PUBLICATION_ARCHIVE_MEMBERS or sum(i.file_size for i in entries) > budget[0]:
                    raise ValueError('Publication archive requires a separate size review: ' + name)
                seen = set()
                for member in entries:
                    member_name = _publication_name(member.filename)
                    if member_name in seen or stat.S_ISLNK(member.external_attr >> 16):
                        raise ValueError('Unsafe or duplicate publication archive member: ' + name)
                    seen.add(member_name)
                    if not member.is_dir():
                        with archive.open(member) as stream:
                            content = consume(stream, member.file_size)
                        check(content, name + '/' + member_name, depth + 1, budget)
            return
        if data.startswith(b'\x1f\x8b'):
            archive_depth()
            with gzip.GzipFile(fileobj=io.BytesIO(data)) as stream:
                content = consume(stream)
            check(content, name[:-3] if name.lower().endswith('.gz') else name + '/decoded', depth + 1, budget)
            return
        if len(data) >= 262 and data[257:262] == b'ustar':
            archive_depth()
            with tarfile.open(fileobj=io.BytesIO(data), mode='r:') as archive:
                seen = set()
                for index, member in enumerate(archive):
                    if index >= MAX_PUBLICATION_ARCHIVE_MEMBERS:
                        raise ValueError('Publication archive requires a separate size review: ' + name)
                    member_name = _publication_name(member.name)
                    if member_name in seen or not (member.isfile() or member.isdir()):
                        raise ValueError('Unsafe or duplicate publication archive member: ' + name)
                    seen.add(member_name)
                    if member.isfile():
                        with archive.extractfile(member) as stream:
                            content = consume(stream, member.size)
                        check(content, name + '/' + member_name, depth + 1, budget)

    count = 0
    for path in sorted(directory.rglob('*') if paths is None else paths):
        path = Path(path)
        if '..' in path.parts or not path.absolute().is_relative_to(directory.absolute()):
            raise ValueError('Publication scan path is outside its root.')
        ancestors = [path, *path.parents[:len(path.absolute().relative_to(directory.absolute()).parts)]]
        if any(parent.is_symlink() for parent in ancestors):
            raise ValueError('Symlink in publication output: ' + str(path.relative_to(directory)))
        if not path.resolve().is_relative_to(directory.resolve()):
            raise ValueError('Publication scan path is outside its root.')
        if path.is_file():
            check(path.read_bytes(), path.relative_to(directory).as_posix())
            count += 1
    return count
