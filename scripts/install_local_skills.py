#!/usr/bin/env python3
"""Install reviewed local EV Lab skills only; never execute them or contact a service."""
import argparse,hashlib,json,os,re,sys,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SLUGS=('drive-test','investigate-evidence','cleanup-resources')
FILES={s+'/SKILL.md'for s in SLUGS}
MANIFEST='.evlab-installed-skills.json'
class Refusal(Exception):pass
def require(ok,code):
 if not ok:raise Refusal(code)
def no_links(path):
 for item in (path,*path.parents):require(not item.is_symlink(),'SYMLINK_DENIED')
def read(path,limit=65536):
 no_links(path);require(path.is_file()and path.stat().st_size<=limit,'BOUNDED_FILE_REQUIRED');return path.read_bytes()
def sha(data):return hashlib.sha256(data).hexdigest()
def unique(pairs):
 value={}
 for key,item in pairs:require(key not in value,'DUPLICATE_JSON_KEY');value[key]=item
 return value
def record(path,limit=65536):
 try:return json.loads(read(path,limit),object_pairs_hook=unique)
 except (ValueError,UnicodeError):raise Refusal('INVALID_MANIFEST')from None
def atomic(path,data):
 no_links(path);path.parent.mkdir(parents=True,exist_ok=True)
 fd,name=tempfile.mkstemp(prefix='.evlab-write-',dir=path.parent)
 try:
  with os.fdopen(fd,'wb')as stream:stream.write(data);stream.flush();os.fsync(stream.fileno())
  no_links(path);os.replace(name,path)
 finally:
  if os.path.exists(name):os.unlink(name)
def install(pack,destination,scope,action='install',dry_run=False):
 pack=Path(os.path.abspath(pack));destination=Path(os.path.abspath(destination));no_links(pack);no_links(destination)
 require(scope in('project','user'),'EXPLICIT_SCOPE_REQUIRED');require(action in('install','update','remove'),'ACTION_REQUIRED')
 catalog_path=ROOT/'packages/clients/operations.json'
 require(sha(read(catalog_path,16777216))==record(ROOT/'packages/clients/catalog-provenance.json')['catalogSha256'],'GENERATED_CATALOG_DRIFT')
 catalog=record(catalog_path,16777216)
 current={op['id']:op for op in catalog['operations']}
 source=record(pack/'evlab-skill-manifest.json')
 require(isinstance(source,dict)and source.get('generator')=='ev-charging-lab'and source.get('format')=='evlab-workflow-skills@1'and source.get('packageVersion')=='1.0.0','PACK_UPGRADE_REQUIRED')
 require(source.get('revision')==catalog.get('revision'),'CATALOG_MISMATCH_REGENERATE_PACK')
 require(isinstance(source.get('files'),dict)and set(source['files'])==FILES and isinstance(source.get('operations'),dict)and set(source['operations'])==FILES,'EXACT_PACK_INVENTORY_REQUIRED')
 content={}
 for name in sorted(FILES):
  data=read(pack/name);require(sha(data)==source['files'][name],'SOURCE_HASH_MISMATCH');ops=source['operations'][name]
  require(isinstance(ops,list)and ops and all(isinstance(op,str)for op in ops)and len(ops)==len(set(ops))and all(op in current for op in ops),'RELEASED_OPERATIONS_REQUIRED')
  if name.startswith('investigate-evidence/'):require(all(current[op]['capability']=='read'for op in ops),'INVESTIGATION_MUST_STAY_READ_ONLY')
  text=data.decode('utf8');slug=name.split('/')[0];require(text.startswith('---\nname: evlab-'+slug+'\n'),'SKILL_NAME_MISMATCH');require(re.findall(r'^- `([A-Za-z0-9.]+)`$',text,re.M)==ops,'SKILL_OPERATION_MISMATCH')
  content['evlab-'+name]=data
 target=destination/MANIFEST;previous=record(target)if target.exists()or target.is_symlink()else None
 if action=='install':require(previous is None,'ALREADY_INSTALLED_USE_UPDATE')
 else:require(previous is not None,'NO_MANAGED_INSTALLATION')
 if previous is not None:
  require(isinstance(previous,dict)and previous.get('format')=='evlab-skill-install@1'and previous.get('scope')==scope and isinstance(previous.get('files'),dict)and set(previous['files'])==set(content),'UNOWNED_INSTALLATION')
  for name,digest in previous['files'].items():require(sha(read(destination/name))==digest,'EDITED_OR_MISSING_SKILL_PRESERVED')
 for name in content:
  path=destination/name;no_links(path)
  if action=='install':require(not path.exists(),'UNOWNED_FILE_PRESERVED')
 result={'format':'evlab-skill-install-result@1','action':action,'dryRun':dry_run,'scope':scope,'packageVersion':'1.0.0','catalogRevision':source['revision'],'files':sorted(content),'executesSkills':False,'apiRequests':0}
 if dry_run:return result
 if action=='remove':
  for name in content:
   path=destination/name;path.unlink()
   try:path.parent.rmdir()
   except OSError:pass # Unrelated notes remain.
  target.unlink();return result
 for name,data in content.items():atomic(destination/name,data)
 receipt={'format':'evlab-skill-install@1','scope':scope,'packageVersion':'1.0.0','catalogRevision':source['revision'],'files':{name:sha(data)for name,data in content.items()}}
 atomic(target,(json.dumps(receipt,sort_keys=True,indent=2)+'\n').encode());return result
def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--pack',required=True);parser.add_argument('--destination',required=True);parser.add_argument('--scope',choices=['project','user'],required=True);parser.add_argument('--action',choices=['install','update','remove'],default='install');parser.add_argument('--dry-run',action='store_true');args=parser.parse_args()
 try:result=install(args.pack,args.destination,args.scope,args.action,args.dry_run)
 except Refusal as error:
  print(json.dumps({'error':str(error),'guidance':'Regenerate an incompatible pack with the matching local CLI/catalog. Preserve edited or unrelated files; select the original managed scope and explicit directory. No skill was executed.'}),file=sys.stderr);return 2
 except (OSError,KeyError,TypeError,UnicodeError):
  print(json.dumps({'error':'LOCAL_SKILL_INSTALL_REFUSED','guidance':'Review local pack structure and filesystem access; preserve partial files for inspection. No skill was executed.'}),file=sys.stderr);return 2
 print(json.dumps(result,sort_keys=True));return 0
if __name__=='__main__':sys.exit(main())
