#!/usr/bin/env python3
"""Generate a candid R0 assertion/evidence index without accepting a release."""
import argparse,hashlib,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SCENARIOS={1:('Internal OCPP 1.6J charge',['dev018','dev028','dev032']),2:('Internal expected rejection and protocol error',['dev015','dev016','dev020']),3:('Typed suite authoring and failed evidence investigation',['dev019','dev021','dev024','dev033']),4:('Local human/service role and workspace/environment isolation',['dev007','dev008','dev028']),5:('Sealed internal target and external dispatch denial',['dev009']),9:('Local cancellation, interruption and bounded cleanup',['dev011','dev017','dev022']),10:('Local JSON/JUnit/machine result; later CI integration excluded',['dev023','dev026']),17:('Local quotas, redaction and evidence expiry; hosted sharing excluded',['dev010','dev012','dev013','dev026']),18:('Local retry, cursor, operation and event authority',['dev006','dev008','dev024','dev034']),21:('Internal observed health and isolated local restore; hosted recovery excluded',['dev025','dev034']),23:('Private offline validation only; live-send branches excluded',['dev027']),25:('Public synthetic preview and real local first-run/accessibility',['dev028','dev029','dev030','dev031','dev032','dev033'])}
NFRS=[1,2,3,4,5,6,7,8,9,11,12,13,14,15]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def build():
 source=ROOT/'docs/10_delivery_and_acceptance.md';text=source.read_text();register=json.loads((ROOT/'docs/planning/tasks.json').read_text());all_evidence=sorted((ROOT/'docs/planning/evidence').glob('*.json'));scenarios=[]
 for number,(scope,prefixes) in SCENARIOS.items():
  ident=f'SCN-{number:02d}';section=re.search(r'^### '+ident+r' — (.+)\n(.*?)(?=^### |\Z)',text,re.M|re.S)
  if not section:raise RuntimeError('Canonical scenario missing: '+ident)
  fields=dict(re.findall(r'^- ([^:\n]+): (.+)$',section[2],re.M))
  evidence=[{'path':str(path.relative_to(ROOT)),'sha256':sha(path)} for path in all_evidence if any(path.name.startswith(prefix+'-') for prefix in prefixes)]
  assertions=[{'kind':key,'expected':fields[key],'releaseStatus':'Not run / release-qualified assertion mapping and review pending'} for key in ['Given','When','Then','Negative/recovery checks'] if key in fields]
  scenarios.append({'id':ident,'title':section[1],'localScope':scope,'acceptanceSlot':f'AC-{number:02d}','status':'Pending full local branch qualification','candidateHistoricalEvidence':evidence,'assertions':assertions})
 pending=[{'id':t['id'],'title':t['title'],'status':t['status'],'remaining':t['remaining']} for t in register['tasks'] if 1<=int(t['id'].split('-')[1])<=34 and t['status']!='Done']
 workload=ROOT/'docs/planning/evidence/dev035-native-workload.json';measurement={'state':'Not run'}
 if workload.exists():
  value=json.loads(workload.read_text());measurement={'state':'Measured checkpoint passed' if value.get('passed') else 'Failed/incomplete checkpoint','path':str(workload.relative_to(ROOT)),'sha256':sha(workload),'nativeBuild':value.get('nativeBuild'),'checks':value.get('checks',{}),'releaseAccepted':False}
 nfrsource=ROOT/'docs/05_non_functional_requirements.md';nfrs=[]
 for line in nfrsource.read_text().splitlines():
  cells=[c.strip() for c in line.strip('|').split('|')]
  if len(cells)==5 and re.fullmatch(r'NFR-\d+',cells[0]) and int(cells[0][4:]) in NFRS:nfrs.append({'id':cells[0],'title':cells[1],'target':cells[2],'requiredVerification':cells[3],'status':'Pending complete assertion/reviewer evidence','measurementCandidate':'dev035-native-workload.json' if cells[0] in ['NFR-01','NFR-02','NFR-03'] else None})
 return {'task':'DEV-035','schemaVersion':1,'release':'Local R0','releaseAccepted':False,'description':'Candidate engineering evidence and unexecuted release assertions remain distinct. This generated index cannot promote canonical AC records.','sources':{str(p.relative_to(ROOT)):sha(p) for p in [source,nfrsource,ROOT/'docs/planning/tasks.json']},'scenarioBranches':scenarios,'nonFunctionalRequirements':nfrs,'incompletePrerequisiteTasks':pending,'measuredNativeCheckpoint':measurement,'unresolved':['Complete release-qualified assertion mapping, current-artifact execution and reviewer findings for every local branch.','Actual browser 200-percent zoom, screen reader, full motion/network and remaining role/state/account interactions.','Destructive reset/live restore and identity backup contracts remain incomplete; no owner database switch is authorized by an isolated restore.','A measured historical binary is not silently promoted to a newer artifact.','Deferred external identity/SMTP/enquiry/model/cloud settings remain explicit configuration boundaries.'],'excluded':['R1/R2 protocol/physical/roaming/hosted/commercial branches','Registry/package publication','External provider/model/physical target activation','AWS deployment']}
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--check',action='store_true');args=p.parse_args();path=ROOT/'docs/planning/r0_release_matrix.json';value=json.dumps(build(),indent=2)+'\n'
 if args.check:
  if not path.exists() or path.read_text()!=value:raise SystemExit('R0 release matrix is stale. Run python3 scripts/release_matrix.py.')
 else:path.write_text(value)
 print('Indexed 12 local scenario branches and 14 NFRs; release acceptance remains pending.')
if __name__=='__main__':main()
