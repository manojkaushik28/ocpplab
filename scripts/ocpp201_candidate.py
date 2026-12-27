"""Verify an unapproved OCPP 2.0.1 candidate without selecting or loading it."""
from pathlib import Path,PurePosixPath
import hashlib,io,json,stat,zipfile
ROOT=Path(__file__).resolve().parents[1]
def sha(data):return hashlib.sha256(data).hexdigest()
def members(content,maximum=120_000_000):
 if len(content)>50_000_000:raise ValueError('Candidate archive exceeds its bound.')
 rows={}
 with zipfile.ZipFile(io.BytesIO(content)) as archive:
  if sum(x.file_size for x in archive.infolist())>maximum:raise ValueError('Candidate expanded archive exceeds its bound.')
  seen=set()
  for item in archive.infolist():
   path=PurePosixPath(item.filename)
   if item.filename in seen or path.is_absolute() or '..' in path.parts or '\\' in item.filename or stat.S_ISLNK(item.external_attr>>16):raise ValueError('Unsafe or duplicate candidate artifact.')
   seen.add(item.filename)
   if not item.is_dir():rows[item.filename]=archive.read(item)
 return rows
def verify_candidate(root):
 manifest_path=root/'docs/standards/ocpp201-baseline-candidate.json';raw=manifest_path.read_bytes();manifest=json.loads(raw);cache=root/'.local/standards/ocpp201-candidate'
 if cache.is_symlink() or not cache.resolve().is_relative_to(root.resolve()):raise ValueError('Candidate cache must be local regular storage.')
 allowed={'edition4.zip','errata-2026-11.zip','appendices-v1.5.zip'}
 if {x['archive'] for x in manifest['archives']}!=allowed or len(manifest['archives'])!=3:raise ValueError('Candidate archive inventory changed.')
 nested={};schemas={};originals={}
 for record in manifest['archives']:
  path=cache/record['archive']
  if path.is_symlink() or not path.is_file():raise ValueError('Candidate archive must be a regular file.')
  data=path.read_bytes()
  if len(data)!=record['bytes'] or sha(data)!=record['sha256']:raise ValueError('Candidate archive differs from its inventory.')
  rows=members(data);expected={x['path']:x for x in record['artifacts']}
  if len(expected)!=len(record['artifacts']) or set(rows)!=set(expected):raise ValueError('Candidate artifact inventory changed.')
  for name,value in rows.items():
   ref=expected[name]
   if len(value)!=ref['bytes'] or sha(value)!=ref['sha256']:raise ValueError('Candidate artifact differs from its inventory.')
   originals[(record['archive'],PurePosixPath(name).name)]=ref
   if name.endswith('.zip'):
    for inner,content in members(value,40_000_000).items():
     key=(name,inner)
     if key in nested:raise ValueError('Duplicate nested candidate artifact.')
     nested[key]={'container':name,'path':inner,'bytes':len(content),'sha256':sha(content)}
     if inner.endswith('.json'):
      schema=json.loads(content);schemas[key]={**nested[key],'schema':schema.get('$schema'),'id':schema.get('$id'),'title':schema.get('title'),'hasLicenseText':'license' in content.decode().lower()}
 expected_nested={(x['container'],x['path']):x for x in manifest['nestedArtifacts']};expected_schemas={(x['container'],x['path']):x for x in manifest['schemas']}
 if nested!=expected_nested or len(expected_nested)!=len(manifest['nestedArtifacts']):raise ValueError('Candidate nested artifact inventory changed.')
 if schemas!=expected_schemas or len(schemas)!=manifest['schemaCount'] or len(schemas)!=len(manifest['schemas']):raise ValueError('Candidate schema inventory changed.')
 if {x['schema'] for x in schemas.values()}!={'http://json-schema.org/draft-06/schema#'} or len({x['id'] for x in schemas.values()})!=len(schemas):raise ValueError('Candidate schema identity/draft changed.')
 names={PurePosixPath(x['path']).stem for x in schemas.values()};requests={x[:-7] for x in names if x.endswith('Request')}
 if names!={name+suffix for name in requests for suffix in ['Request','Response']}:raise ValueError('Candidate request/response inventory is incomplete.')
 derived={(archive,name) for archive,name in originals if archive!='edition4.zip' and ('edition4.zip',name) in originals}
 listed={(row['archive'],row['file']) for row in manifest['standaloneComparisons']}
 if listed!=derived or len(listed)!=len(manifest['standaloneComparisons']):raise ValueError('Candidate standalone comparison inventory changed.')
 for comparison in manifest['standaloneComparisons']:
  name=comparison['file'];same=originals[(comparison['archive'],name)]['sha256']==originals[('edition4.zip',name)]['sha256']
  if same!=comparison['matchesAllFiles'] or not same and name!='ReadMe.md':raise ValueError('Candidate standalone comparison changed.')
 if manifest['usage']['runtime']!='No 2.0.1 validator/adapter or support claim enabled' or manifest['usage']['publicRedistribution']!='Excluded pending separate review':raise ValueError('Candidate usage scope changed; review before activation.')
 return {'candidateSha256':sha(raw),'archives':len(manifest['archives']),'topLevelArtifacts':sum(len(x['artifacts']) for x in manifest['archives']),'nestedArtifacts':len(nested),'schemas':len(schemas),'actionPairs':len(requests),'runtimeEnabled':False,'baselineSelected':False}
def fetch_candidate(root):
 from urllib.request import urlopen
 import os,re
 manifest=json.loads((root/'docs/standards/ocpp201-baseline-candidate.json').read_text());cache=root/'.local/standards/ocpp201-candidate';cache.mkdir(parents=True,exist_ok=True,mode=0o700)
 if cache.is_symlink() or not cache.resolve().is_relative_to(root.resolve()):raise ValueError('Candidate cache must be local regular storage.')
 for record in manifest['archives']:
  if record['archive'] not in {'edition4.zip','errata-2026-11.zip','appendices-v1.5.zip'} or not re.fullmatch(r'https://openchargealliance\.org/download/[0-9a-f]{64}',record['source']):raise ValueError('Unreviewed candidate download source.')
  path=cache/record['archive']
  if path.is_symlink():raise ValueError('Candidate archive must be a regular file.')
  if path.exists():
   data=path.read_bytes()
   if len(data)!=record['bytes'] or sha(data)!=record['sha256']:raise ValueError('Cached candidate differs; review it before replacing originals.')
   continue
  with urlopen(record['source'],timeout=45) as response:
   if not response.url.startswith('https://'):raise ValueError('Candidate download requires HTTPS.')
   data=response.read(50_000_001)
  if len(data)!=record['bytes'] or sha(data)!=record['sha256']:raise ValueError('Candidate download differs from its exact inventory.')
  descriptor=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
  try:
   with os.fdopen(descriptor,'wb') as stream:stream.write(data);stream.flush();os.fsync(stream.fileno())
  except BaseException:path.unlink(missing_ok=True);raise
 return verify_candidate(root)
if __name__=='__main__':
 import argparse
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--fetch',action='store_true',help='Fetch exact candidate originals to ignored local storage; never selects a runtime baseline.');args=parser.parse_args()
 print(json.dumps(fetch_candidate(ROOT) if args.fetch else verify_candidate(ROOT),indent=2))
