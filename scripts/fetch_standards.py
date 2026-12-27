#!/usr/bin/env python3
"""Fetch and verify the user-approved local OCPP bundle without publishing it."""
from pathlib import Path, PurePosixPath
from urllib.request import urlopen
import hashlib
import json
import zipfile
from standards_guard import digest, inspect_bundle, load_review

ROOT = Path(__file__).resolve().parents[1]


def main():
    manifest_bytes = (ROOT / 'docs/standards/ocpp16-baseline-candidate.json').read_bytes()
    if digest(manifest_bytes) != load_review()['approvedManifestSha256']:
        raise RuntimeError('The approved manifest changed; review it before fetching a different baseline.')
    manifest = json.loads(manifest_bytes)
    directory = ROOT / '.local/standards'
    directory.mkdir(parents=True, exist_ok=True)
    bundle = directory / 'ocpp-1.6-official-bundle.zip'
    if not bundle.is_file():
        with urlopen(manifest['download_url'], timeout=30) as response:
            content = response.read(10_000_001)
        if len(content) > 10_000_000:
            raise RuntimeError('Unexpected official bundle size')
        if hashlib.sha256(content).hexdigest() != manifest['bundle_sha256']:
            raise RuntimeError('The official download differs from the approved baseline; review it before use.')
        bundle.write_bytes(content)
    inspect_bundle(bundle.read_bytes(), manifest)
    artifacts = {f['path']: f for f in manifest['artifacts']}
    prefix = 'OCPP_1.6_documentation/'
    with zipfile.ZipFile(bundle) as archive:
        if sum(info.file_size for info in archive.infolist()) > 20_000_000:
            raise RuntimeError('Unexpected expanded bundle size')
        for name, record in artifacts.items():
            path = PurePosixPath(name)
            if path.is_absolute() or '..' in path.parts:
                raise RuntimeError('Unsafe artifact path')
            content = archive.read(prefix + name)
            if len(content) != record['bytes'] or hashlib.sha256(content).hexdigest() != record['sha256']:
                raise RuntimeError(f'Artifact differs from approved baseline: {name}')
            output = directory / prefix / name
            output.parent.mkdir(parents=True, exist_ok=True)
            if not output.is_file() or output.read_bytes() != content:
                output.write_bytes(content)
    print(f'Verified approved OCPP 1.6 bundle: {manifest["json_schema_count"]} source schemas, '
          f'{len(artifacts)} artifact checksums. Local files only; protocol support is not implied.')


if __name__ == '__main__':
    main()
