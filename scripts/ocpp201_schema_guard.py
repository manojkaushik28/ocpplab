"""Verify exact selected OCPP201 sources before private build-only generation."""
from pathlib import Path
from collections import Counter
import hashlib,json,math,re,sys,importlib.util
from io import BytesIO
from zipfile import ZipFile

REPOSITORY=Path(__file__).resolve().parents[1]
_spec=importlib.util.spec_from_file_location('private_selected_candidate_verifier',REPOSITORY/'scripts/ocpp201_candidate.py')
_candidate=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(_candidate)
verify_candidate=_candidate.verify_candidate;members=_candidate.members

GUARD_REVISION='local-ocpp201-pinned-vocabulary@1'
BASELINE='ocpp201-ed4-errata-2026-11-app15'
CANDIDATE_SHA='d990a144dfc340b3cea0426b9a71d416afd2aa39d0e1abe585286fbf0afd9c94'
BASELINE_RECEIPT_SHA='e43d44cd564500c2725073318a499183ccd3dfea04d9a31358a3fb923b4f4d6d'
ACTION_RECEIPT_SHA='53bcf00416dddc47675c1351929503cec36731645471c66a3bd975eee0d85311'
LOCK_SHA='ba94d343b501d9d6613d443b91db8b4a6cee3bfcdc915e8e6d6cfc475b1b07ea'
DRAFT='http://json-schema.org/draft-06/schema#'
ACTIONS=['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent']
KEYWORDS={'$id','$ref','$schema','additionalItems','additionalProperties','comment','default','definitions','description','enum','format','items','javaType','maxItems','maxLength','maximum','minItems','minimum','properties','required','type'}
EXPECTED_COUNTS={'$id':128,'$ref':667,'$schema':128,'additionalItems':68,'additionalProperties':470,'comment':128,'default':27,'definitions':128,'description':1014,'enum':150,'format':38,'items':68,'javaType':470,'maxItems':29,'maxLength':390,'maximum':3,'minItems':68,'minimum':8,'properties':448,'required':419,'type':1344}

class GuardError(Exception):
    def __init__(self,code):self.code=code;super().__init__(code)

def fail(code):raise GuardError(code)
def sha(data):return hashlib.sha256(data).hexdigest()
def safe_members(data,maximum=120000000):
    # Keep the existing pinned verifier's full checks; additionally disallow a
    # single backslash rather than relying on platform-specific path handling.
    with ZipFile(BytesIO(data)) as archive:
        if any('\\' in row.filename for row in archive.infolist()):fail('ARCHIVE_MEMBER_PATH_INVALID')
    return members(data,maximum)
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()+b'\n'
def read_regular(root,relative,maximum):
    root=Path(root).resolve();path=root/relative
    if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(root):fail('SOURCE_PATH_INVALID')
    if path.stat().st_size>maximum:fail('SOURCE_SIZE_LIMIT')
    try:return path.read_bytes()
    except OSError:fail('SOURCE_UNAVAILABLE')

def schema_shape(schema,expected_id=None):
    """Inspect schema nodes only; property/definition names are data, not keywords."""
    counts=Counter();budget=[0];references=[]
    def walk(node,depth=0,is_root=False):
        budget[0]+=1
        if depth>32 or budget[0]>4096:fail('SCHEMA_STRUCTURE_LIMIT')
        if not isinstance(node,dict):fail('SCHEMA_NODE_UNSUPPORTED')
        if '$ref' in node:
            if set(node)!={'$ref'}:fail('REF_SIBLINGS_UNSUPPORTED')
            ref=node['$ref']
            if not isinstance(ref,str) or not re.fullmatch(r'#/definitions/[A-Za-z0-9_]+',ref):fail('NONLOCAL_REF_UNSUPPORTED')
            name=ref[len('#/definitions/'):]
            if not isinstance(schema.get('definitions'),dict) or name not in schema['definitions']:fail('LOCAL_REF_MISSING')
            references.append(ref)
        for key,value in node.items():
            if key not in KEYWORDS:fail('SCHEMA_KEYWORD_UNSUPPORTED')
            counts[key]+=1
            if key=='$schema':
                if not is_root or value!=DRAFT:fail('SCHEMA_DRAFT_UNSUPPORTED')
            elif key=='$id':
                if not is_root or not isinstance(value,str) or expected_id is not None and value!=expected_id:fail('SCHEMA_ID_UNSUPPORTED')
            elif key=='$ref':pass
            elif key=='type':
                if not isinstance(value,str) or value not in ['object','string','array','integer','number','boolean']:fail('SCHEMA_TYPE_UNSUPPORTED')
            elif key in ['properties','definitions']:
                if not isinstance(value,dict) or key=='definitions' and not is_root:fail('SCHEMA_MAP_UNSUPPORTED')
                for field,child in value.items():
                    if not isinstance(field,str) or not field or len(field)>256:fail('SCHEMA_FIELD_UNSUPPORTED')
                    walk(child,depth+1)
            elif key=='items':walk(value,depth+1)
            elif key in ['additionalItems','additionalProperties']:
                if value is not False:fail('SCHEMA_ADDITIONAL_UNSUPPORTED')
            elif key=='required':
                if not isinstance(value,list) or not value or len(value)>128 or any(not isinstance(x,str) for x in value) or len(set(value))!=len(value) or any(x not in node.get('properties',{}) for x in value):fail('SCHEMA_REQUIRED_UNSUPPORTED')
            elif key=='enum':
                if not isinstance(value,list) or not value or len(value)>256 or any(not isinstance(x,str) for x in value) or len(set(value))!=len(value):fail('SCHEMA_ENUM_UNSUPPORTED')
            elif key in ['maxLength','minItems','maxItems']:
                if type(value) is not int or value<0 or value>10000:fail('SCHEMA_BOUND_UNSUPPORTED')
            elif key in ['minimum','maximum']:
                if type(value) not in [int,float] or not math.isfinite(value) or value<0 or value>100:fail('SCHEMA_NUMERIC_BOUND_UNSUPPORTED')
            elif key=='format':
                if value!='date-time':fail('SCHEMA_FORMAT_UNSUPPORTED')
            elif key=='default':
                if type(value) not in [str,bool,int]:fail('SCHEMA_DEFAULT_UNSUPPORTED')
            elif key in ['comment','description','javaType']:
                if not isinstance(value,str):fail('SCHEMA_ANNOTATION_UNSUPPORTED')
        if is_root and expected_id is not None and (node.get('$schema')!=DRAFT or node.get('$id')!=expected_id):fail('SCHEMA_ID_OR_DRAFT_MISSING')
    walk(schema,is_root=True)
    return {'keywordCounts':dict(counts),'localRefs':len(references),'schemaNodes':budget[0]}

def inspect(workspace,lock_path):
    workspace=Path(workspace).resolve()
    records=[('docs/standards/ocpp201-baseline-candidate.json',CANDIDATE_SHA),('docs/standards/ocpp201-local-selection.json',BASELINE_RECEIPT_SHA),('docs/standards/ocpp201-internal-action-selection.json',ACTION_RECEIPT_SHA)]
    documents={}
    for name,expected in records:
        data=read_regular(workspace,name,512000)
        if sha(data)!=expected:fail('SELECTION_OR_CANDIDATE_CHANGED')
        documents[name]=json.loads(data)
    candidate=documents[records[0][0]];baseline=documents[records[1][0]];actions=documents[records[2][0]]
    if baseline.get('baselineId')!=BASELINE or baseline.get('candidateManifestSha256')!=CANDIDATE_SHA or actions.get('baselineId')!=BASELINE or actions.get('baselineSelectionSha256')!=BASELINE_RECEIPT_SHA or actions.get('actions')!=ACTIONS or baseline.get('runtimeEnabled') is not False or actions.get('runtimeEnabled') is not False:fail('SELECTION_CHAIN_INVALID')
    lock_path=Path(lock_path)
    if lock_path.is_symlink() or not lock_path.is_file() or lock_path.stat().st_size>256000:fail('DEPENDENCY_LOCK_INVALID')
    if sha(lock_path.read_bytes())!=LOCK_SHA:fail('DEPENDENCY_LOCK_CHANGED')
    try:verified=verify_candidate(workspace)
    except (ValueError,OSError,KeyError,json.JSONDecodeError):fail('ORIGINAL_ARCHIVE_OR_INVENTORY_CHANGED')
    # The existing verifier checks all archive and nested member metadata. Reuse
    # its bounded safe byte reader; preserve original JSON bytes in the result.
    edition=read_regular(workspace,'.local/standards/ocpp201-candidate/edition4.zip',50000000)
    outer=safe_members(edition)
    containers=[name for name in outer if name.endswith('part3_JSON_schemas.zip')]
    if len(containers)!=1:fail('SCHEMA_CONTAINER_CHANGED')
    inner=safe_members(outer[containers[0]],40000000)
    expected={row['path']:row for row in candidate['schemas']}
    schemas=[];counts=Counter();total_bytes=0;refs=0;ids=set()
    for name,content in sorted(inner.items()):
        if not name.endswith('.json') or name not in expected:fail('SCHEMA_INVENTORY_CHANGED')
        row=expected[name];filename=Path(name).name
        if len(content)>256000 or len(content)!=row['bytes'] or sha(content)!=row['sha256']:fail('SCHEMA_BYTES_CHANGED')
        if not re.fullmatch(r'[A-Za-z][A-Za-z0-9]*(?:Request|Response)\.json',filename):fail('SCHEMA_NAME_UNSUPPORTED')
        schema=json.loads(content);schema_id='urn:OCPP:Cp:2:2020:3:'+filename[:-5]
        if row['schema']!=DRAFT or row['id']!=schema_id or schema_id in ids:fail('SCHEMA_ID_OR_DRAFT_CHANGED')
        ids.add(schema_id);shape=schema_shape(schema,schema_id);counts.update(shape['keywordCounts']);refs+=shape['localRefs'];total_bytes+=len(content)
        if total_bytes>8000000:fail('SCHEMA_TOTAL_SIZE_LIMIT')
        schemas.append({'name':filename,'bytes':len(content),'sha256':sha(content),'id':schema_id,'draft':DRAFT,'content':content})
    names={row['name'] for row in schemas}
    if len(schemas)!=128 or refs!=667 or dict(counts)!=EXPECTED_COUNTS or any(action+suffix+'.json' not in names for action in ACTIONS for suffix in ['Request','Response']):fail('REVIEWED_VOCABULARY_CHANGED')
    return {'baselineId':BASELINE,'guardRevision':GUARD_REVISION,'candidateManifestSha256':CANDIDATE_SHA,'baselineReceiptSha256':BASELINE_RECEIPT_SHA,'actionReceiptSha256':ACTION_RECEIPT_SHA,'dependencyLockSha256':LOCK_SHA,'actions':ACTIONS,'schemaCount':128,'localRefs':refs,'keywordCounts':dict(counts),'verifiedArchives':candidate['archives'],'schemas':schemas,'documents':records,'verification':verified}

if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workspace',type=Path,default=REPOSITORY)
    parser.add_argument('--lock',type=Path,default=REPOSITORY/'tools/ocpp201-validator/package-lock.json')
    args=parser.parse_args()
    try:
        result=inspect(args.workspace,args.lock)
        print(json.dumps({'ok':True,'baseline':result['baselineId'],'schemas':result['schemaCount'],'localRefs':result['localRefs'],'generationInvoked':False}))
    except GuardError as error:
        print(json.dumps({'ok':False,'code':error.code,'generationInvoked':False}));sys.exit(2)
