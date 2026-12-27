"""Read-only exact nine-proposal source census; not installed-schema or PG proof."""
from pathlib import Path
import hashlib,json,re
ROOT=Path(__file__).resolve().parents[3];HERE=Path(__file__).resolve().parent
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def census():
 inventory=json.loads((HERE/'inventory.json').read_text());expected=inventory['schemaPins'];actual=sorted(str(p.relative_to(ROOT)) for p in (ROOT/'apps/api/device201').rglob('*.sql'))
 if len(expected)!=9 or actual!=sorted(expected):raise RuntimeError('DEVICE_RETENTION_NINE_SCHEMA_REVIEW_REQUIRED')
 tables={};private=[]
 for n,fp in expected.items():
  p=ROOT/n
  if not p.is_file() or p.is_symlink() or sha(p)!=fp:raise RuntimeError('DEVICE_RETENTION_SCHEMA_PIN_CHANGED')
  for m in re.finditer(r'CREATE TABLE evlab\.(\w+)\s*\((.*?)\);',p.read_text(),re.S):
   name,body=m.groups();tables[name]=n
   if re.search(r'\brun_id\s+text\b',body) and re.search(r'\b(?:payload|command)\s+jsonb\b|\b(?:raw_rpc_id|identity_seed|authority_reference)\s+text\b',body):private.append(name)
 if len(tables)!=50 or set(tables)!=set(inventory['allTables']) or len(private)!=16 or set(private)!=set(inventory['privateDeleteOrder']):raise RuntimeError('DEVICE_RETENTION_PRIVATE_FAMILY_CENSUS_CHANGED')
 if set(inventory['retainedTables'])!=set(tables)-set(private) or len(inventory['retainedTables'])!=34:raise RuntimeError('DEVICE_RETENTION_RETAINED_CENSUS_CHANGED')
 source=(ROOT/'apps/api/device201/retention.ts').read_text();match=re.search(r'DEVICE201_PRIVATE_TABLES=Object\.freeze\(\[([\s\S]*?)\]as const\)',source)
 names=re.findall(r"'(device201_[a-z_]+)'",match.group(1)) if match else []
 if names!=inventory['privateDeleteOrder']:raise RuntimeError('DEVICE_RETENTION_FIXED_TABLE_ORDER_CHANGED')
 revision={'device201_extension_payloads','device201_comparison_plan_metadata','device201_comparison_plan_payloads'}
 if revision&set(names) or any(re.search(r'\brun_id\s+text\b',re.search(r'CREATE TABLE evlab\.'+name+r'\s*\((.*?)\);',(ROOT/tables[name]).read_text(),re.S).group(1)) for name in revision):raise RuntimeError('DEVICE_RETENTION_REVISION_SCOPE_MISMATCH')
 for n in ['apps/api/operations.ts','apps/api/main.ts']:
  if re.search(r'(?:from|import).*device201/retention', (ROOT/n).read_text()):raise RuntimeError('DEVICE_RETENTION_UNEXPECTED_NORMAL_IMPORT')
 return {'status':'PassedSourceCensusOnly','schemaFiles':9,'tables':50,'privateFamilies':16,'retainedTables':34,'excludedRevisionResources':sorted(revision),'normal049ImportUntouched':True,'schemaPins':expected,'installedSQL':'Not verified','PG':False}
if __name__=='__main__':
 r=census();(HERE/'schema-census-report.json').write_text(json.dumps(r,indent=2,sort_keys=True)+'\n');print(json.dumps({k:r[k] for k in ['status','schemaFiles','tables','privateFamilies','retainedTables','PG']}))
