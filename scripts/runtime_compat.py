"""Version-checked source compatibility guards for the pinned native build.

Never modify node_modules. Alias a generated complete package copy so circular
relative imports retain one module identity; preserve its installed license.
"""
from pathlib import Path
import hashlib
import json
import os


def native_ws_guard(root: Path):
    package = root / 'node_modules/ws'
    if json.loads((package / 'package.json').read_text())['version'] != '8.23.4':
        raise RuntimeError('Review native WebSocket compatibility before changing the pinned ws version.')
    original = package / 'lib/websocket.js'
    if hashlib.sha256(original.read_bytes()).hexdigest() != '80be452383aab2073f632abf3825f61454e458fc6487b05d770ee15bb0ff5a23':
        raise RuntimeError('Pinned ws source checksum changed; review the native compatibility guard before building.')
    source = original.read_text()
    before = '    const chunk = this.read(this._readableState.length);\n\n    websocket._receiver.write(chunk);'
    after = ('    const chunk = this.read(this._readableState.length);\n\n'
             '    // Native socket metadata can be stale after forced destruction.\n'
             '    // An empty read is not a writable stream chunk.\n'
             '    if (chunk !== null && chunk !== undefined) websocket._receiver.write(chunk);')
    if source.count(before) != 1:
        raise RuntimeError('Pinned ws close-handler source changed; review the native null-buffer guard.')
    directory = root / '.local/runtime-compat'
    directory.mkdir(parents=True, exist_ok=True)
    copied = directory / 'ws'
    patched = copied / 'lib/websocket.js'
    # Keep identical files untouched. Atomic file replacement also avoids a
    # partially copied module if another native build reads this owned cache.
    for file in package.rglob('*'):
        if not file.is_file():
            continue
        destination = copied / file.relative_to(package)
        content = source.replace(before, after).encode() if file == original else file.read_bytes()
        if destination.is_file() and destination.read_bytes() == content:
            continue
        destination.parent.mkdir(parents=True, exist_ok=True)
        pending = destination.with_name(destination.name + '.pending-' + str(os.getpid()))
        pending.write_bytes(content)
        pending.replace(destination)
    # Alias the complete package entry so its circular relative imports retain
    # one module identity. A single-file alias is not runtime-safe under Perry.
    alias = 'ws=./.local/runtime-compat/ws/wrapper.mjs'
    return ['--module-alias', alias], {
        'revision': 'ws-close-null-buffer@1', 'package': 'ws', 'version': '8.23.4',
        'originalSha256': hashlib.sha256(original.read_bytes()).hexdigest(),
        'patchedSha256': hashlib.sha256(patched.read_bytes()).hexdigest(),
        'purpose': 'Skip an empty buffered read during forced-close receiver drain; nonempty chunks retain original handling.',
    }
