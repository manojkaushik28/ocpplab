#!/usr/bin/env python3
"""Render and validate a concrete implementation specification for every task."""
import argparse
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[1]
REGISTER=ROOT/'docs/planning/tasks.json'
CONTRACTS=ROOT/'docs/planning/task_specs.json'
TASKS=ROOT/'docs/tasks'
MANUAL={'DEV-005':'docs/tasks/DEV-005_local_tooling.md'}
HEADINGS=['Outcome and scope','Interfaces and data contracts','Behavior and business rules',
          'UI and accessibility','Authorization and data handling','Failure and recovery',
          'Acceptance and verification','Dependencies, decisions and implementation order']


def path_for(task):
    return MANUAL.get(task['id'],'docs/tasks/'+task['id']+'.md')


def fr_catalog():
    result={}
    for path in sorted((ROOT/'docs/specs').glob('*.md')):
        parts=re.split(r'(?m)^## (FR-[A-Z]+-\d{3}) — (.+)\n',path.read_text())
        for i in range(1,len(parts),3):
            key,title,body=parts[i:i+3]
            fields=dict(re.findall(r'(?m)^- ([^:\n]+): (.+)$',body))
            result[key]={'title':title,'path':path.relative_to(ROOT).as_posix(),'fields':fields}
    return result


def link(path,label):
    target='../'+path.removeprefix('docs/') if path.startswith('docs/') else '../../'+path
    return '['+label+']('+target+')'


def specification(task,contract,register,requirements):
    ident=task['id'];number=int(ident[-3:]);gates={g['id']:g for g in register['gates']}
    linked=list(dict.fromkeys(re.findall(r'FR-[A-Z]+-\d{3}',task['requirements'])))
    gate_state='Specified; owner-controlled activation/acceptance gates remain' if task['gates'] else 'Specified for implementation in dependency order'
    if task['status']=='Done':gate_state='Specified; existing bounded engineering closure retained'
    if task['status']=='Deferred':gate_state='Specified; hosting execution remains explicitly deferred'
    lines=['# '+ident+' — '+task['title'],'', '**Description:** '+task['description'],'',
           'Specification state: **'+gate_state+'**. Implementation state: **'+task['status']+'**. Reviewed: '+task.get('evidenceUpdatedOn',register['reviewedOn'])+'. Owner: '+task['owner']+'. Release/package: '+task['release']+' / '+task['package']+'.', '',
           'This specification defines the full original task. Preparing it does not implement the feature, approve an external effect or accept a release. Existing evidence stays historical; execution updates belong in the task/evidence register.', '',
           '## Outcome and scope','',task['completion'],'',
           'Current implementation: '+task['implemented'],'',
           'Work still required: '+task['remaining'],'',
           'Requirement traceability: '+re.sub(r'\]\(([^)]+)\)',lambda m:'](../'+m[1]+')',task['requirements']), '',
           'The task owns the interface/data/invariant below and the release-applicable portions of its linked requirements. Other releases or optional protocol modules are not silently included as qualified support.', '',
           '## Interfaces and data contracts','',
           '- Entry points and deliverables: '+contract['interface']+'.',
           '- Persisted or versioned contract: '+contract['dataContract']+'.',
           '- Observable contract: '+contract['verification'],'',
           'Environment-owned API resources use `/v1/workspaces/{workspaceId}/environments/{environmentId}`. Account/workspace administration uses separately authorized account/workspace routes. These names are an implementation contract where absent; discovery must list only actually implemented and qualified handlers. Existing released routes remain compatible or receive an explicit versioned migration.', '',
           'Requests use bounded typed fields, reject unknown/unsupported input and return `{error:{code,message,fieldErrors,retryable,requestId}}` on control failures. Side-effecting creates bind idempotency to principal/workspace/environment/operation/key; expected revisions protect edits. Accepted asynchronous work returns its durable resource/operation link, not a successful effect. Protocol validation, business result, cleanup and release gate remain separate.', '',
           '## Behavior and business rules','',
           'Primary task invariant: '+contract['verification'],'']
    for fr in linked:
        source=requirements[fr];f=source['fields']
        lines += ['- '+link(source['path'],fr+' — '+source['title'])+': '+f.get('Rules and success behavior',f.get('Description',''))]
    if not linked:
        lines += ['- Preserve the full task deliverable and closure check above; use the canonical NFR/security/data/acceptance contracts linked below for this technical qualification. A compile, accepted request or synthetic placeholder is insufficient evidence.']
    lines += ['', 'Shared rules: '+link('docs/07_data_and_lifecycles.md','data and lifecycle contracts')+', '+link('docs/08_security_and_permissions.md','permissions')+', '+link('docs/05_non_functional_requirements.md','quality and approved local limits')+'. Local R0 defaults remain 10 online stations, two concurrent runs, five-minute run, 30-second step, two-minute queue, 30-second cleanup, seven-day evidence and 90-day audit; 64 KiB text and eight outstanding CALLs are local transport bounds. New capacity/provider/commercial defaults must not be invented.', '',
              '## UI and accessibility','']
    technical=number in [1,2,3,4,5,11,12,13,15,20,34,35,36,44,61,70,76,77,83,103,104,105]
    if technical:
        lines += ['This task primarily supplies '+contract['interface']+'. Its consuming screens/tools must show actual readiness/progress/error/completeness; no additional standalone screen is required merely to rename the technical deliverable. Terminal diagnostics identify the failed prerequisite and recovery action without secret values.']
    else:
        lines += ['Provide the interface for '+contract['interface']+'. Use the owner-selected neutral design tokens in docs/93_ui_ux_guidelines.md and shared typography/forms/buttons/tables/badges. Preserve workspace/environment and list/detail/evidence navigation. Include explicit loading, empty, denied, unavailable, stale/conflict, success and retry states where applicable. A queued/accepted action cannot render as observed success. Keyboard/focus, labelled controls, screen-reader alternatives, mobile layout, 200% zoom and reduced-motion behavior are required.']
    lines += ['', '## Authorization and data handling','',
              'Derive scope from current authenticated membership; supplied resource IDs never confer access. Viewer has only permitted reads; normal operational mutations require Operator/Administrator; membership/policy/credential administration requires the canonical administrator or human-MFA gate. An environment credential cannot administer accounts/membership. Reauthorize reads, retries, streams, exports and new dispatch; preserve narrowly bounded run-owned cleanup authority. Use non-enumerating foreign-resource denial, scoped audit and redaction before persistence/model delivery.', '',
              'Use original synthetic fixtures and reviewed artifacts. Never copy provider secrets, normative schema bodies or private evidence into public assets/generated skills. External/physical dispatch, AI model egress, commercial activation and deployment retain their explicit gates. The website, public synthetic preview and signed-in real-data platform retain their separate sources.', '',
              '## Failure and recovery','',
              '- Task-specific failure fixture: exercise the denial/interruption branches in the observable contract above and preserve the first known terminal cause.',
              '- A failed database/transport/model/provider cannot imply success; return an actionable bounded error and preserve committed work. Response loss must resolve the original durable resource; never blindly replay an uncertain side effect.',
              '- Retry/pagination/checkpoint resumption rechecks current authorization and exact input/resource revisions. Failed or missing evidence stays explicitly incomplete. Cleanup/recovery must not operate on another task/run/scope.', '']
    for fr in linked:
        source=requirements[fr];failure=source['fields'].get('Failure and recovery')
        if failure:lines += ['- '+fr+': '+failure]
    lines += ['', '## Acceptance and verification','',
              '| Case | Required observation |', '| --- | --- |',
              '| '+ident+'-positive | '+task['completion'].replace('|','/')+' |',
              '| '+ident+'-edge-recovery | '+contract['verification'].replace('|','/')+' |',
              '| '+ident+'-scope | Applicable foreign/stale/revoked/invalid references fail without leaking protected state or starting an unauthorized effect; technical-only tasks prove owned fixture/source/process isolation. |',
              '| '+ident+'-evidence | Record exact source/build/fixture/standard revisions, expected/actual outcomes, failure/restart results and limitations; assertions not executed remain Not run. |']
    for fr in linked:
        accepted=requirements[fr]['fields'].get('Acceptance')
        if accepted:lines += ['| '+fr+' | '+accepted.replace('|','/')+' |']
    lines += ['', 'Task-specific qualification must exercise real implementation boundaries, not a mock success or an assertion mirroring the code. Validate relevant API/UI/client/protocol paths and error states; record fixture scope and runtime/platform limitations. Preserve the canonical SCN/AC/DX registers until their complete release-qualified assertions actually execute.', '',
              '## Dependencies, decisions and implementation order','',
              'Prerequisites: '+(', '.join(link(path_for(next(t for t in register['tasks'] if t['id']==dep)),dep) for dep in task['dependencies']) or 'No task dependency declared; inspect shared contracts before implementation.')+'.', '',
              'Current source/evidence: '+', '.join(link(p,p) for p in task['evidence'])+'.', '']
    if task['gates']:
        lines += ['| Gate | Owner-controlled requirement | Current disposition |','| --- | --- | --- |']
        for gid in task['gates']:
            g=gates[gid];lines += ['| '+gid+' | '+g['needed'].replace('|','/')+' | '+g['status'].replace('|','/')+' |']
        lines += ['', 'Implement and verify independent local contracts/negative fixtures first. Keep gated activation unavailable, retain unfinished acceptance visibly and ask one concrete question with a recommendation when that gate becomes blocking. General implementation authorization does not supply missing credentials, grant hardware authority or resume the explicitly deferred AWS deployment.']
    else:lines += ['No additional owner choice is identified for this task. Resolve routine local implementation choices within the existing authorization and record them.']
    lines += ['', 'Order: reconcile canonical contracts → implement data/validation/authorization → implement behavior and relevant UI/client bindings → exercise positive/denial/interruption/recovery → update docs/catalog/coverage → attach evidence and close only the full task. Do not stop at scaffolded endpoints or claim success for unavailable integrations.', '']
    return '\n'.join(lines)


def render_index(data):
    lines=['# Implementation specifications for all 106 tasks','',
           '**Description:** This index links a complete implementation specification for every original task, including finished, unfinished, gated and deferred work. Each specification defines scope, interfaces/data, behavior, UI applicability, authorization, failure/recovery, acceptance and owner-controlled prerequisites. Specifications are separate from implementation evidence.', '',
           'The user requested all specifications before further feature implementation. Task-specific contracts are maintained in '+link('docs/planning/task_specs.json','the specification source')+' and generated by `python3 scripts/specs.py`; the established DEV-005 brief remains manually authored. Shared domain requirements remain canonical. Existing closed tasks retain their actual historical qualification evidence.', '',
           'The selected AI framework is the official Google ADK JavaScript SDK. Perry runtime compatibility must be qualified; no Python worker exception or Node product-backend replacement is inferred. Credentials and previously deferred hosting remain visible gates.', '',
           '| Task | Specification | Release | Implementation state | Activation/acceptance gates |', '| --- | --- | --- | --- | --- |']
    for t in data['tasks']:
        lines.append('| '+t['id']+' | ['+t['title']+']('+Path(path_for(t)).name+') | '+t['release']+' | '+t['status']+' | '+(', '.join(t['gates']) or 'None identified')+' |')
    lines += ['', 'All 106 task briefs must pass structural/traceability/staleness checks before implementation continues. A gate is not permission to drop the feature: build independent local pieces, preserve the full required outcome and request missing owner input at the actual boundary. The '+link('docs/21_complete_task_plan.md','implementation register')+' reports completion; this index does not.', '']
    return '\n'.join(lines)


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args()
    data=json.loads(REGISTER.read_text());contracts=json.loads(CONTRACTS.read_text())['contracts'];requirements=fr_catalog()
    expected={t['id'] for t in data['tasks']}
    if set(contracts)!=expected or len(contracts)!=106:raise ValueError('All 106 task-specific contracts are required.')
    outputs={TASKS/'README.md':render_index(data)}
    distinct=set()
    for t in data['tasks']:
        c=contracts[t['id']]
        if any(not isinstance(c.get(k),str) or len(c[k])<30 for k in ('interface','dataContract','verification')):raise ValueError(t['id']+': incomplete concrete contract')
        distinct.add(c['verification'])
        if t['id'] in MANUAL:
            path=ROOT/MANUAL[t['id']]
            if not path.is_file() or '**Description:**' not in path.read_text():raise ValueError('Missing established DEV-005 specification')
        else:outputs[ROOT/path_for(t)]=specification(t,c,data,requirements)
        t['specification']=path_for(t)
    if len(distinct)!=106:raise ValueError('Task verification contracts must be distinct.')
    if args.check:
        for path,content in outputs.items():
            if not path.is_file() or path.read_text()!=content:raise ValueError('Stale task specification: '+str(path.relative_to(ROOT)))
        registered=json.loads(REGISTER.read_text())
        if any(t.get('specification')!=path_for(t) for t in registered['tasks']):raise ValueError('Missing registered specification link.')
    else:
        TASKS.mkdir(parents=True,exist_ok=True)
        for path,content in outputs.items():path.write_text(content)
        REGISTER.write_text(json.dumps(data,indent=2)+'\n')
    print(('Checked' if args.check else 'Rendered')+' 106 concrete task specifications, unique verification contracts, canonical requirement links and explicit gates.')


if __name__=='__main__':
    try:main()
    except (ValueError,KeyError) as error:raise SystemExit(str(error)) from None
