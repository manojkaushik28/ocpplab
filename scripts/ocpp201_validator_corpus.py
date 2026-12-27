"""Generate private original boundary cases with an independent pinned Python oracle."""
from pathlib import Path
from collections import Counter
from copy import deepcopy
from importlib.metadata import version
import hashlib,json
from jsonschema import Draft6Validator,FormatChecker
import ocpp201_schema_guard as guard
from build_ocpp201_validator import private_directory
from standards_guard import verify_local_artifacts
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'.local/ocpp201-runtime/corpus'

def generate():
    if version('jsonschema')!='4.24.0' or version('rfc3339-validator')!='0.1.4':
        raise RuntimeError('Install the reviewed private oracle requirements before qualification.')
    result=guard.inspect(ROOT,ROOT/'tools/ocpp201-validator/package-lock.json')
    schemas={row['name']:json.loads(row['content']) for row in result['schemas']}
    checker=FormatChecker()
    timestamp=Draft6Validator({'type':'string','format':'date-time'},format_checker=checker)
    if timestamp.is_valid('2026-02-30T01:02:03Z') or timestamp.is_valid('2026-12-26T24:02:03Z'):
        raise RuntimeError('Independent oracle date-time assertions are unavailable.')
    cases=[];expectations=[];case_groups=Counter()
    selected={action+suffix+'.json' for action in guard.ACTIONS for suffix in ['Request','Response']}
    def add(group,instance=None,schema_file=None):
        valid=Draft6Validator(schemas[schema_file],format_checker=checker).is_valid(instance)
        ident=str(len(cases)+1)
        cases.append({'id':ident,'schemaName':schema_file,'instance':instance})
        expectations.append({'id':ident,'group':group,'schemaName':schema_file,'expectedValid':valid})
        case_groups[group]+=1
    def resolved(node,root):
        if isinstance(node,dict) and '$ref' in node:
            reference=node['$ref'];assert reference.startswith('#/')
            target=root
            for part in reference[2:].split('/'):target=target[part.replace('~1','/').replace('~0','~')]
            return resolved(target,root)
        return node
    def minimal(node,root,depth=0):
        assert depth<25
        node=resolved(node,root)
        if node is True:return None
        if node is False:raise ValueError('No instance satisfies false schema.')
        if 'enum' in node:return deepcopy(node['enum'][0])
        kind=node.get('type')
        if kind=='object':return {name:minimal(node['properties'][name],root,depth+1) for name in node.get('required',[])}
        if kind=='array':return [minimal(node['items'],root,depth+1) for _ in range(node.get('minItems',0))]
        if kind=='string':return '2026-12-26T01:02:03.000Z' if node.get('format')=='date-time' else 'L'*max(1,node.get('minLength',0))
        if kind in ['integer','number']:return node.get('minimum',0)
        if kind=='boolean':return False
        if kind=='null':return None
        return {}
    def replace(value,path,replacement):
        if not path:return deepcopy(replacement)
        result=deepcopy(value);target=result
        for part in path[:-1]:target=target[part]
        target[path[-1]]=deepcopy(replacement);return result
    def at(value,path):
        for part in path:value=value[part]
        return value
    def boundaries(name,node,root,payload,path=(),depth=0):
        if depth>10:return
        node=resolved(node,root)
        if not isinstance(node,dict):return
        for replacement,label in [(None,'nested-type-null')]:add(label,replace(payload,path,replacement),schema_file=name)
        if node.get('type')=='integer':add('integer-fraction',replace(payload,path,0.5),schema_file=name)
        if node.get('type')=='number':add('number-string',replace(payload,path,'1'),schema_file=name)
        if 'enum' in node:add('enum-invalid',replace(payload,path,'LAB_UNDECLARED_ENUM'),schema_file=name)
        if 'maxLength' in node and node['maxLength']<65536:
            add('maxLength-over',replace(payload,path,'L'*(node['maxLength']+1)),schema_file=name)
            if node['maxLength']<=1024 and 'enum' not in node:
                add('maxLength-astral-at',replace(payload,path,'\U0001f680'*node['maxLength']),schema_file=name)
                add('maxLength-astral-over',replace(payload,path,'\U0001f680'*(node['maxLength']+1)),schema_file=name)
        if 'minimum' in node:add('minimum-below',replace(payload,path,node['minimum']-1),schema_file=name)
        if 'maximum' in node:add('maximum-over',replace(payload,path,node['maximum']+1),schema_file=name)
        if node.get('format')=='date-time':
            for value in ['2026-02-30T01:02:03Z','2026-12-26T24:02:03Z','2026-12-26T01:02:03','not-a-time']:
                add('date-time-original-boundary',replace(payload,path,value),schema_file=name)
        if node.get('type')=='object':
            for key,child in node.get('properties',{}).items():
                expanded=deepcopy(payload);parent=at(expanded,path);parent[key]=minimal(child,root)
                add('optional-nested-positive',expanded,schema_file=name)
                boundaries(name,child,root,expanded,path+(key,),depth+1)
            for key in node.get('required',[]):
                changed=deepcopy(payload);del at(changed,path)[key];add('nested-required-missing',changed,schema_file=name)
        elif node.get('type')=='array':
            if node.get('minItems',0)>0:add('minItems-under',replace(payload,path,[]),schema_file=name)
            if 'maxItems' in node and node['maxItems']<128:add('maxItems-over',replace(payload,path,[minimal(node['items'],root) for _ in range(node['maxItems']+1)]),schema_file=name)
            values=at(payload,path)
            if not values:
                values=[minimal(node['items'],root)];payload=replace(payload,path,values)
            boundaries(name,node['items'],root,payload,path+(0,),depth+1)

    def numeric_boundaries(name,node,root,payload,path=(),depth=0):
        if depth>10:return
        node=resolved(node,root)
        if not isinstance(node,dict):return
        for key,shift in [('minimum',-1),('maximum',1)]:
            if key in node:
                add('all128-'+key+'-at',replace(payload,path,node[key]),schema_file=name)
                add('all128-'+key+'-outside',replace(payload,path,node[key]+shift),schema_file=name)
        if node.get('type')=='object':
            for key,child in node.get('properties',{}).items():
                expanded=deepcopy(payload);at(expanded,path)[key]=minimal(child,root)
                numeric_boundaries(name,child,root,expanded,path+(key,),depth+1)
        elif node.get('type')=='array':
            values=at(payload,path)
            if not values:payload=replace(payload,path,[minimal(node['items'],root)])
            numeric_boundaries(name,node['items'],root,payload,path+(0,),depth+1)

    for name,schema in schemas.items():
        payload=minimal(schema,schema);assert Draft6Validator(schema,format_checker=checker).is_valid(payload),name
        add('original128-minimal-positive',payload,schema_file=name)
        for wrong in [None,[],False,1,'owned'] :add('original128-root-type',wrong,schema_file=name)
        extra=deepcopy(payload);extra['LAB_UNDECLARED_PROPERTY']=1;add('original128-extra-property',extra,schema_file=name)
        for key in schema.get('required',[]):
            missing=deepcopy(payload);del missing[key];add('original128-root-required',missing,schema_file=name)
        if name in selected:boundaries(name,schema,schema,payload)
        numeric_boundaries(name,schema,schema,payload)

    # Deliberate structural-overlap samples do not infer protocol negotiation.
    # They are checked against the 2.0.1 registry; production context is tested
    # separately and the existing 1.6 validator is never replaced.
    baseline16=verify_local_artifacts(ROOT)
    for action in ['BootNotification','Heartbeat','Authorize','StatusNotification']:
        for suffix in ['Request','Response']:
            name16=action+('Response' if suffix=='Response' else '')+'.json'
            schema16=json.loads((ROOT/'.local/standards/OCPP_1.6_documentation/schemas/json'/name16).read_text())
            add('version-cross-16-to201',minimal(schema16,schema16),schema_file=action+suffix+'.json')
    if len(cases)!=1844 or sum(row['schemaName'] in selected for row in expectations)!=858:
        raise RuntimeError('The reviewed original corpus shape changed; review before qualification.')
    private_directory(OUT)
    payloads={'cases':{'cases':cases},'expected':expectations}
    for name,value in payloads.items():
        path=OUT/(name+'.json');path.write_bytes(guard.canonical(value));path.chmod(0o600)
    summary={'revision':'local-ocpp201-original-corpus@1','cases':len(cases),'selectedPairCases':858,'schemas':128,'groups':dict(sorted(case_groups.items())),'crossPayloadBaseline16Sha256':baseline16['baselineSha256'],'sourceSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'oracle':{'jsonschema':version('jsonschema'),'rfc3339-validator':version('rfc3339-validator')},'caseFileSha256':hashlib.sha256((OUT/'cases.json').read_bytes()).hexdigest(),'expectedFileSha256':hashlib.sha256((OUT/'expected.json').read_bytes()).hexdigest(),'normativeBodiesPublished':False,'protocolActionsExecuted':False}
    (OUT/'manifest.json').write_bytes(guard.canonical(summary));return summary

if __name__=='__main__':print(json.dumps(generate()))
