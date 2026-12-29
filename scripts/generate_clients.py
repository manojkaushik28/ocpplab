#!/usr/bin/env python3
"""Generate local client operations, OpenAPI and parity records from the compiled catalog."""
import argparse
import hashlib
import json
import re
from pathlib import Path
import subprocess
ROOT=Path(__file__).resolve().parents[1]
PRIVATE_PAYLOAD_OPERATIONS={'traceImports.validateCreate','traceImports.projection','traceImports.reviewProjection','traceImports.exportProjection'}

def complete_response(schema):
    if not isinstance(schema,dict):return False
    def required_fields(value):
        required=value.get('required');properties=value.get('properties')
        return isinstance(required,list) and bool(required) and isinstance(properties,dict) and all(isinstance(key,str) and key in properties for key in required) and len(required)==len(set(required))
    if required_fields(schema):return True
    branches=schema.get('oneOf')
    return isinstance(branches,list) and len(branches)>1 and all(isinstance(branch,dict) and branch.get('type')=='object' and branch.get('additionalProperties') is False and required_fields(branch) for branch in branches) and len({tuple(sorted(branch['required'])) for branch in branches})==1

def mcp_disposition(op):
    if op['id'].startswith('fleetDeployments.'):return 'excluded: human fleet deployment'
    if op['id'].startswith('assistantHistory.'):return 'excluded: private human conversation'
    if op['id'] in PRIVATE_PAYLOAD_OPERATIONS:return 'excluded: local payload privacy'
    return 'excluded: read-only MCP' if op['capability']=='write' else op['id'].replace('.','_')

def validate_catalog(catalog,dispositions):
    ops=catalog.get('operations',[])
    if not ops or catalog.get('revision') not in catalog.get('supportedClientRevisions',[]):raise RuntimeError('Catalog revision is not explicitly supported.')
    ids=[op['id'] for op in ops];routes=[(op['method'],op['path']) for op in ops]
    if len(ids)!=len(set(ids)) or len(routes)!=len(set(routes)):raise RuntimeError('Duplicate operation ID or method/path.')
    if set(ids)!=set(dispositions):raise RuntimeError('Missing or extra reviewed client disposition; review every released operation.')
    for op in ops:
        if op['capability'] not in ('read','write','export') or op['method'] not in ('GET','POST','PATCH','DELETE'):raise RuntimeError('Unknown operation classification.')
        if op['method']=='DELETE' and (op['id']!='traceImports.delete' or op['path']!='trace-imports/{id}' or op['capability']!='write' or op.get('body') or not op.get('headers')):raise RuntimeError('Unreviewed DELETE operation contract.')
        if not complete_response(op.get('response')) or not complete_response(op.get('errors')):raise RuntimeError('Released operation lacks a complete response/error contract.')
        if (op['successStatus']==202)!=op['asynchronous']:raise RuntimeError('Accepted operation lifecycle disagrees with status.')
        if op.get('idempotency') and (op['capability']!='write' or not op.get('body')):raise RuntimeError('Invalid idempotent mutation contract.')
        header_parameters(op)
        ui=dispositions[op['id']]
        if ui.get('state') not in ('implemented','not-exposed') or not ui.get('description') or (ui['state']=='implemented')!=bool(ui.get('route')) or (ui['state']=='implemented')!=bool(ui.get('renderer')):raise RuntimeError('Invalid reviewed UI disposition.')

def header_parameters(op):
    schema=op.get('headers')
    if schema is None:return []
    if schema.get('type')!='object' or schema.get('additionalProperties') is not False or set(schema.get('properties',{}))!={'If-Match'} or schema.get('required')!=['If-Match']:raise RuntimeError('Unreviewed operation request-header contract.')
    return [{'in':'header','name':'If-Match','required':True,'schema':schema['properties']['If-Match']}]

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true',help='Fail on generated drift without rewriting shipped files.');args=parser.parse_args()
    # tsc emits extensionless ES-module imports. Give the development-only Node
    # generator a closed set of contract .mjs modules instead of a data URL that cannot
    # resolve the catalog's DTO dependency. No API service is run in Node.
    cache=ROOT/'.local/catalog-runtime';cache.mkdir(parents=True,exist_ok=True)
    # Generate from current source even when no website build preceded this
    # command; cached browser modules can describe an older contract revision.
    subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'--pretty','false','--target','ES2022','--module','ES2022',
        '--moduleResolution','Bundler','--strict','--skipLibCheck','--rootDir',str(ROOT),'--outDir',str(cache/'compiled'),
        str(ROOT/'packages/contracts/catalog.ts')],cwd=ROOT,check=True)
    compiled=cache/'compiled/packages/contracts'
    # This is a closed contract-only module graph. Reject unexpected imports
    # rather than evaluating arbitrary product/service modules in the generator.
    allowed={'session_states','fleet_deployment_schemas','assistant_history','assistant_history_schema','catalog','operation_schemas','reference','local','triggers','test_price_schemas','ocpp201_schemas','ocpp201_runtime','ocpp201_capability','ocpp201_device_journal_schema','ocpp201_device_journal_capability','ocpp201_device_workflow_schema','ocpp201_device','trace_import_records','trace_payload_records','trace_payload_projection','imported_trace'}
    for name in sorted(allowed):
        source=(compiled/(name+'.js')).read_text()
        def rewrite(match):
            target=match[1]
            if target not in allowed:raise RuntimeError('Unexpected client contract import; review the closed generator graph.')
            return "from './"+target+".mjs'"
        source=re.sub(r"from ['\"]\./([A-Za-z_][A-Za-z0-9_]*)['\"]",rewrite,source)
        if re.search(r"(?:from\s+|import\s*\()['\"](?!\./(?:session_states|fleet_deployment_schemas|assistant_history|assistant_history_schema|catalog|operation_schemas|reference|local|triggers|test_price_schemas|ocpp201_schemas|ocpp201_runtime|ocpp201_capability|ocpp201_device_journal_schema|ocpp201_device_journal_capability|ocpp201_device_workflow_schema|ocpp201_device|trace_import_records|trace_payload_records|trace_payload_projection|imported_trace)\.mjs['\"])",source):raise RuntimeError('Unreviewed client module import.')
        (cache/(name+'.mjs')).write_text(source)
    result=subprocess.run(['node','--input-type=module','-e',
      "const m=await import('./.local/catalog-runtime/catalog.mjs');process.stdout.write(JSON.stringify(m.catalog()));"],cwd=ROOT,capture_output=True,text=True,check=True)
    catalog=json.loads(result.stdout);ops=catalog['operations']
    dispositions=json.loads((ROOT/'packages/contracts/client_dispositions.json').read_text())['operations']
    validate_catalog(catalog,dispositions)
    target=ROOT/'packages/clients'
    outputs={target/'operations.json':json.dumps(catalog,indent=2)+'\n',
        target/'typescript/src/operations.ts':'// Generated by scripts/generate_clients.py; do not edit.\nexport const OPERATIONS = '+json.dumps(ops,indent=2)+' as const;\n',
        target/'python/evcharginglab/operations.py':'# Generated by scripts/generate_clients.py; do not edit.\nimport json\nOPERATIONS = json.loads('+repr(json.dumps(ops))+')\n'}
    # The packaged SDK gets the same exact-operation limit leaf; never a second policy.
    outputs[target/'typescript/src/operation_limits.ts']=(ROOT/'packages/contracts/operation_limits.ts').read_text()
    paths={};parity=[]
    for op in ops:
        route='/v1/workspaces/{workspaceId}/environments/{environmentId}'+('/'+op['path'] if op['path'] else '')
        parameters=[{'in':'path','name':name,'required':True,'schema':{'type':'string'}} for name in ('workspaceId','environmentId')]
        if '{id}' in op['path']:parameters.append({'in':'path','name':'id','required':True,'schema':{'type':'string','pattern':'^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$'}})
        for name in op.get('query',[]):
            field=op['querySchema']['properties'][name]
            parameters.append({'in':'query','name':name,'schema':field if 'enum' in field and op['id']=='sessionhistory.list' else {'type':'string'}})
        if op.get('idempotency'):parameters.append({'in':'header','name':'Idempotency-Key','required':True,'schema':{'type':'string','minLength':1,'maxLength':128}})
        parameters += header_parameters(op)
        success=str(op['successStatus'])
        headers={'X-Request-Id':{'schema':{'type':'string'},'description':'Server request correlation ID'},'X-EVLab-API-Revision':{'schema':{'type':'string'},'description':'Released control contract revision'}}
        if success in ('201','202'):headers['Location']={'schema':{'type':'string'},'description':'Authorized durable resource URL for response-loss recovery'}
        content={'application/json':{'schema':op['response']}}
        if op['id']=='runs.report':content['application/xml']={'schema':{'type':'string'},'description':'JUnit XML when format=junit'}
        if op['id'] in ('events.list','runs.events'):content['text/event-stream']={'schema':{'type':'string'},'description':'Bounded batch with opaque checkpoint ID; reconnect reauthorizes'}
        responses={success:{'description':'Authorized result; accepted work is separate from business outcome and current evidence gate.','headers':headers,'content':content}}
        for code,label in [('400','Invalid request/cursor'),('401','Expired/revoked/missing credential'),('403','Insufficient capability or role'),('404','Unavailable resource in verified scope'),('406','Unsupported contract revision'),('409','Input/revision/idempotency conflict'),('410','Expired evidence or unsafe legacy event cursor'),('413','Bounded request size exceeded'),('415','Use application/json'),('429','Admission capacity exceeded'),('503','Dependency unavailable; do not assume an action succeeded')]:
            responses[code]={'description':label,'headers':headers,'content':{'application/json':{'schema':op['errors']}}}
        entry={'operationId':op['id'],'summary':op['title'],'parameters':parameters,'security':[{'bearer':[]}],
          'x-required-capability':op['capability'],'x-asynchronous':op['asynchronous'],'x-ui-disposition':dispositions[op['id']],'x-mcp-disposition':mcp_disposition(op),'responses':responses}
        if op.get('body'):entry['requestBody']={'required':True,'content':{'application/json':{'schema':op['body']}}}
        paths.setdefault(route,{})[op['method'].lower()]=entry
        parity.append({'operation':op['id'],'api':route,'ui':dispositions[op['id']],'typescript':'client.call("'+op['id']+'", ...)', 'python':'client.call("'+op['id']+'", ...)', 'cli':'lab call --operation '+op['id'], 'mcp':mcp_disposition(op), 'docs':'/docs/api/reference#operation-'+op['id'].replace('.','-')})
    outputs[target/'openapi.json']=json.dumps({'openapi':'3.1.0','info':{'title':'EV Lab local developer API','version':catalog['revision']},'paths':paths,'components':{'securitySchemes':{'bearer':{'type':'http','scheme':'bearer'}}}},indent=2)+'\n'
    outputs[target/'parity.json']=json.dumps(parity,indent=2)+'\n'
    provenance_names=[*('packages/contracts/'+name+'.ts' for name in sorted(allowed)),'scripts/generate_clients.py','packages/contracts/client_dispositions.json','packages/contracts/operation_limits.ts']
    outputs[target/'catalog-provenance.json']=json.dumps({'version':1,'catalogSha256':hashlib.sha256(outputs[target/'operations.json'].encode()).hexdigest(),'sources':{name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in provenance_names}},indent=2)+'\n'
    changed=[str(path.relative_to(ROOT)) for path,text in outputs.items() if not path.is_file() or path.read_text()!=text]
    if args.check:
        if changed:raise SystemExit('Generated client discovery is stale: '+', '.join(changed)+'. Run npm run clients:generate.')
        print(f'Checked {len(ops)} operations and {len(outputs)} current generated discovery files.');return
    for path,text in outputs.items():path.write_text(text)
    print(f'Generated {len(ops)} catalog operations, OpenAPI and reviewed client parity records.')
if __name__=='__main__':main()
