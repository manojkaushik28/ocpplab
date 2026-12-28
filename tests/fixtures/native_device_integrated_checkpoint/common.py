"""Fixture-only pin, tool and environment checks. No application imports."""
from pathlib import Path
import hashlib
import json
import os
import subprocess


def need(value, code):
    if not value:
        raise RuntimeError(code)


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def regular(root, name):
    path = root / name
    need(path.is_relative_to(root) and path.resolve() == path and path.is_file()
         and not path.is_symlink(), 'OWN_REGULAR_INPUT_REQUIRED')
    return path


def verify_pins(root, pins):
    for name, digest in pins.items():
        need(sha(regular(root, name)) == digest, 'CAPTURED_INPUT_CHANGED')


def verify_tools(root, seed):
    verify_pins(root, seed['toolPins'])
    for directory, names in seed['toolTrees'].items():
        actual = sorted(str(p.relative_to(root)) for p in (root / directory).rglob('*') if p.is_file())
        need(actual == names, 'TOOL_TREE_MEMBERSHIP_CHANGED')
    need(sum(map(len, seed['toolTrees'].values())) == 68, 'EXACT68_TOOL_TREE_REQUIRED')
    for role, row in seed['tools'].items():
        path = Path(row['path'])
        need(path.resolve() == path and path.is_file() and sha(path) == row['sha256'], 'EXTERNAL_TOOL_CHANGED')
        invocation = Path(seed['invocations'][role]['path'])
        links = {str(p): os.readlink(p) for p in [invocation, *invocation.parents] if p.is_symlink()}
        need(invocation.resolve() == path and links == seed['invocations'][role]['symlinks'], 'TOOL_INVOCATION_CHANGED')
    for name, row in seed['symlinks'].items():
        path = root / name
        need(path.is_symlink() and os.readlink(path) == row['link']
             and str(path.resolve().relative_to(root)) == row['target']
             and sha(path.resolve()) == row['sha256'], 'COMPILER_LINK_CHANGED')


def environment(tools):
    value = {k: os.environ[k] for k in ['HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'USER', 'LOGNAME'] if k in os.environ}
    value.update(PATH=os.pathsep.join(dict.fromkeys(
        [str(Path(tools[k]['path']).parent) for k in ['llvmObjcopy', 'node', 'python']]
        + ['/usr/local/bin', '/opt/homebrew/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'])),
        PYTHONDONTWRITEBYTECODE='1', PYTHONOPTIMIZE='0',
        PERRY_LLVM_OBJCOPY=tools['llvmObjcopy']['path'], PERRY_LLVM_NM=tools['llvmNm']['path'],
        PERRY_LLVM_AR=tools['llvmAr']['path'])
    return value


def git_tree(root, commit):
    result = subprocess.run(['/usr/bin/git', 'ls-tree', '-rz', commit, '--', 'apps/api', 'packages/contracts', 'apps/assistant-js'],
                            cwd=root, capture_output=True, timeout=15, check=True)
    rows = {}
    for entry in result.stdout.split(b'\0'):
        if not entry:
            continue
        header, raw = entry.split(b'\t', 1)
        mode, kind, oid = header.decode('ascii').split()
        name = raw.decode('utf8')
        if Path(name).suffix not in ['.ts', '.sql']:
            continue
        need(kind == 'blob' and mode in ['100644', '100755'], 'TRACKED_SOURCE_BLOB_REQUIRED')
        path = regular(root, name)
        content = path.read_bytes()
        actual = hashlib.sha1(b'blob ' + str(len(content)).encode() + b'\0' + content).hexdigest()
        need(actual == oid, 'GIT_SOURCE_BYTES_CHANGED')
        rows[name] = sha(path)
    need('apps/api/main.ts' in rows and 'packages/contracts/catalog.ts' in rows, 'ACTUAL_MAIN_SOURCE_REQUIRED')
    return rows


def successful(result):
    return (result['returncode'] == 0 and result['stderrBytes'] == 0
            and not result['timedOut'] and not result['diskFloorAborted']
            and result['failureClass'] is None and result['cleanupFailureClass'] is None
            and result['ownedProcessGroupGone'])
