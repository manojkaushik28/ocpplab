#!/usr/bin/env python3
"""Validate the complete task register and render its readable closure checklist."""
from collections import Counter
from pathlib import Path
import argparse
import json
import re

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'docs/planning/tasks.json'
DETAIL = ROOT / 'docs/21_complete_task_plan.md'
BACKLOG = ROOT / 'docs/15_development_backlog.md'
STATES = ('Done', 'Partial', 'Not started', 'Deferred')


def anchor(task):
    return task['id'].lower()


def validate(data):
    tasks = data['tasks']
    indexed = {t['id']: t for t in tasks}
    expected = {f'DEV-{n:03}' for n in range(1, 107)}
    if len(tasks) != 106 or set(indexed) != expected:
        raise ValueError('Expected all 106 original task IDs exactly once.')
    if Counter(t['release'] for t in tasks) != {'R0': 35, 'R1': 42, 'R2': 29}:
        raise ValueError('Original release assignments changed.')
    gates = {g['id'] for g in data['gates']}
    if len(gates) != len(data['gates']):
        raise ValueError('Duplicate decision/configuration gate.')
    order = {w['id']: n for n, w in enumerate(data['waves'])}
    membership = Counter(t for wave in data['waves'] for t in wave['tasks'])
    if set(membership) != expected or any(n != 1 for n in membership.values()):
        raise ValueError('Every task must belong to one execution wave.')
    for task in tasks:
        if task.get('evidenceUpdatedOn') and not re.fullmatch(r'\d{4}-\d{2}-\d{2}', task['evidenceUpdatedOn']):
            raise ValueError(task['id'] + ': invalid evidence review date')
        for field in ('title', 'description', 'owner', 'size', 'implemented', 'remaining', 'completion', 'requirements'):
            if not task[field].strip():
                raise ValueError(task['id'] + ': missing ' + field)
        if task['status'] not in STATES or task['wave'] not in order:
            raise ValueError(task['id'] + ': unknown state or wave')
        wave = next(w for w in data['waves'] if w['id'] == task['wave'])
        if task['id'] not in wave['tasks']:
            raise ValueError(task['id'] + ': conflicting wave assignment')
        if not set(task['gates']) <= gates:
            raise ValueError(task['id'] + ': unknown gate')
        for path in task['evidence']:
            resolved = (ROOT / path).resolve()
            if not resolved.is_relative_to(ROOT) or not resolved.exists():
                raise ValueError(task['id'] + ': missing inspected evidence ' + path)
        if task.get('specification'):
            specification = (ROOT / task['specification']).resolve()
            if not specification.is_relative_to(ROOT / 'docs/tasks') or not specification.is_file():
                raise ValueError(task['id'] + ': missing task implementation brief')
            brief = specification.read_text()
            if task['id'] not in brief or '**Description:**' not in brief:
                raise ValueError(task['id'] + ': brief lacks its task identity or description')
        for dependency in task['dependencies']:
            if dependency not in indexed:
                raise ValueError(task['id'] + ': unknown dependency ' + dependency)
            if order[indexed[dependency]['wave']] > order[task['wave']]:
                raise ValueError(task['id'] + ': prerequisite assigned to a later wave ' + dependency)
    visited, visiting = set(), set()

    def visit(ident):
        if ident in visiting:
            raise ValueError('Dependency cycle at ' + ident)
        if ident in visited:
            return
        visiting.add(ident)
        for dependency in indexed[ident]['dependencies']:
            visit(dependency)
        visiting.remove(ident)
        visited.add(ident)

    for ident in indexed:
        visit(ident)
    canonical = {
        'BR': (ROOT / 'docs/00_business_requirements.md').read_text(),
        'FR': '\n'.join(path.read_text() for path in (ROOT / 'docs/specs').glob('*.md')),
        'SCN': (ROOT / 'docs/10_delivery_and_acceptance.md').read_text(),
        'AC': (ROOT / 'docs/10_delivery_and_acceptance.md').read_text(),
        'NFR': (ROOT / 'docs/05_non_functional_requirements.md').read_text(),
    }
    for prefix, count in [('BR', 31), ('FR', 75), ('SCN', 40), ('AC', 40), ('NFR', 20)]:
        pattern = r'\b' + prefix + r'-[A-Z0-9]+(?:-\d+)?\b'
        found = {ident for task in tasks for ident in re.findall(pattern, task['requirements'])}
        if len(found) != count:
            raise ValueError(f'{prefix}: expected {count} coverage references; found {len(found)}')
        if found != set(re.findall(pattern, canonical[prefix])):
            raise ValueError(prefix + ': coverage IDs differ from the canonical requirements.')


def render(data):
    counts = Counter(t['status'] for t in data['tasks'])
    lines = [
        '# Complete task plan and closure checklist for EV Lab', '',
        '**Description:** This register gives every existing development task a clear title, original deliverable, current implemented subset, remaining work, prerequisites, responsible discipline and evidence required to finish. It includes all 106 tasks; no unfinished feature is removed because it is later, optional, credential-dependent or deferred.', '',
        'Status: Updated ' + data['reviewedOn'] + ' from repository source and recorded engineering tests. '
        + ('This is a planning/source-inspection update, not a new runtime test run. ' if data['planningOnly'] else
           'Bounded task closures reference executed engineering evidence; they do not promote whole release, SCN/AC or DX acceptance. ')
        + 'Start with the [master execution plan](14_development_execution_plan.md).', '',
        'Latest scoped evidence update: ' + data.get('lastEvidenceUpdatedOn', data['reviewedOn']) + '. Individual task briefs retain their own review dates; historical receipts are not promoted to current-source acceptance.', '',
        'Generated from [the machine-readable task register](planning/tasks.json) by `python3 scripts/plan.py`. Edit that register and regenerate this document and the backlog status cells together. The [backlog](15_development_backlog.md) retains original deliverables, requirement mappings, dependencies and relative sizes.', '',
        '## Current task accounting', '',
        '| State | Tasks | Meaning |', '| --- | --- | --- |',
    ]
    meanings = {
        'Done': 'The bounded original task has recorded completion evidence; this does not accept a whole release.',
        'Partial': 'Some working code or qualification exists; the full original task and its closure checks remain unfinished.',
        'Not started': 'No delivered implementation of this task; specifications and related source references are preparation only.',
        'Deferred': 'Hosting work explicitly postponed by the user; it remains part of the full completion target.',
    }
    for state in STATES:
        lines.append(f'| {state} | {counts[state]} | {meanings[state]} |')
    lines += [
        '| Total | 106 | 35 R0 + 42 R1 + 29 R2 tasks, preserving all original IDs. |', '',
        'Partial is intentionally conservative. A working local SDK or signup path does not finish distribution, provider paths and all acceptance conditions of its parent task. These counts are not a percentage of effort and do not mean only one working product feature exists. Source links identify inspected code or specifications, not proof that every check passed.', '',
        '## Execution wave index', '',
        '| Wave | Outcome | Tasks | Completion boundary |', '| --- | --- | --- | --- |',
    ]
    for wave in data['waves']:
        lines.append(f"| [{wave['id']}](#{wave['id'].lower()}) | {wave['title']} | {len(wave['tasks'])} | Every listed task must satisfy its individual closure check; dependencies and owner-controlled gates still apply. |")
    lines += [
        '', 'Implementation work may overlap only where prerequisites are satisfied. This is engineering sequencing, not authorization to provision infrastructure or run external/physical effects. W12 hosting remains deferred. The final cross-product release audit in the master plan is mandatory after applicable waves; it is not a substitute for completing these tasks.', '',
        '## Decisions and owner configuration', '',
        'The user selected the Google ADK JavaScript SDK; D01 now tracks runtime qualification, not a pending Python exception. Later questions are asked one at a time when they become blocking. Already selected product name, green highlights, Perry/PostgreSQL, Keycloak, public signup, social providers, MFA audience, local-first priority and the approved local OCPP baseline/limits must not be asked again.', '',
        '| Gate | Clear question or configuration | When needed | Recommendation | Current state |',
        '| --- | --- | --- | --- | --- |',
    ]
    for gate in data['gates']:
        lines.append(f"| {gate['id']} — {gate['title']} | {gate['needed']} | {gate['when']} | {gate['recommendation']} | {gate['status']} |")
    for wave in data['waves']:
        lines += ['', '## ' + wave['id'], '', '**' + wave['title'] + '**', '']
        for ident in wave['tasks']:
            task = next(t for t in data['tasks'] if t['id'] == ident)
            deps = ', '.join(f'[{dep}](#{dep.lower()})' for dep in task['dependencies']) or 'None'
            sources = ', '.join('[' + path + '](../' + path + ')' for path in task['evidence'])
            lines += [
                '### ' + task['id'], '', '**' + task['title'] + '**', '',
                '**Description:** ' + task['description'], '',
                f"State: **{task['status']}**. Original release: {task['release']}. Package: {task['package']}. Responsible discipline: {task['owner']}. Relative size: {task['size']}.", '',
                '- Current subset: ' + task['implemented'],
                '- Remaining work: ' + task['remaining'],
                '- Complete only when: ' + task['completion'],
                '- Prerequisites: ' + deps + '.',
                '- Owner decision/configuration: ' + (', '.join(task['gates']) or 'No additional owner input identified; resolve routine implementation choices within existing authorization.') + '.',
                '- Inspected source or existing evidence: ' + sources + '.', '',
            ]
            if task.get('specification'):
                lines += ['- Implementation brief: [' + task['title'] + '](' + task['specification'].removeprefix('docs/') + ').', '']
    lines += [
        '## Updating completion evidence', '',
        'For each task attach the source revision, exact fixture/environment/artifact revisions, expected and actual outcome, positive/denial/recovery results, applicable SCN/AC/DX/NFR child evidence, known limitations and reviewer. A complete feature includes its API/data model, private UI states, developer-client disposition and customer documentation wherever its original deliverable requires them. A mock, accepted request or compile-only probe cannot close the task.', '',
        'Do not mark a task Done solely because some constituent code works. Keep credential activation, standards qualification, hardware evidence, distribution and deferred hosting visible until satisfied. Any scope reduction needs an explicit recorded user decision and must not be reported as completion of the original full scope.', '',
    ]
    return '\n'.join(lines)


def reconcile_backlog(data, raw):
    lookup = {task['id']: task for task in data['tasks']}
    counts = Counter(task['status'] for task in data['tasks'])
    summary = (f"Current task states are **{counts['Done']} Done, {counts['Partial']} Partial, "
               f"{counts['Not started']} Not started and {counts['Deferred']} Deferred**")
    raw, summaries = re.subn(
        r'Current task states are \*\*\d+ Done, \d+ Partial, \d+ Not started and \d+ Deferred\*\*',
        summary, raw)
    if summaries != 1:
        raise ValueError('Backlog must contain one generated task-state summary.')
    lines = []
    for line in raw.splitlines():
        match = re.match(r'^\| (DEV-\d{3}) / ', line)
        if match:
            task = lookup[match[1]]
            cells = [cell.strip() for cell in line.strip('|').split('|')]
            cells[-1] = f"{task['status']} ([closure](21_complete_task_plan.md#{anchor(task)}))"
            line = '| ' + ' | '.join(cells) + ' |'
        lines.append(line)
    return '\n'.join(lines) + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = json.loads(SOURCE.read_text())
    validate(data)
    rendered = render(data)
    backlog = reconcile_backlog(data, BACKLOG.read_text())
    if args.check:
        if not DETAIL.is_file() or DETAIL.read_text() != rendered or BACKLOG.read_text() != backlog:
            raise ValueError('Task documents are stale. Run python3 scripts/plan.py.')
    else:
        DETAIL.write_text(rendered)
        BACKLOG.write_text(backlog)
    print(('Checked' if args.check else 'Rendered') + ' 106 tasks, 12 waves, acyclic dependencies, 15 gates and complete BR/FR/SCN/AC/NFR coverage.')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError) as error:
        raise SystemExit(str(error)) from None
