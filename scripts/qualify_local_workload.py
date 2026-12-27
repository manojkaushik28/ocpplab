#!/usr/bin/env python3
"""Measure an owned ten-minute native local workload; never accepts a whole release."""
import hashlib,json,math,os,subprocess,sys,threading,time,uuid
from pathlib import Path
from datetime import datetime,timezone
from concurrent.futures import ThreadPoolExecutor
from workspace_lab import WorkspaceLab
from build_artifacts import verify_native
ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def summary(values):
 ordered=sorted(values)
 return {'samples':len(ordered),**{key:round(ordered[max(0,math.ceil(len(ordered)*q)-1)],3) if ordered else None for key,q in [('p50',.5),('p95',.95),('p99',.99)]},'max':round(max(ordered),3) if ordered else None}

def main():
 lab=WorkspaceLab();lock=threading.Lock();stop=threading.Event();admissions=[];reads=[];visibility=[];outcomes=[];errors=[];resources=[];capacities=[];sequences=[];started=None
 report={'task':'DEV-035','kind':'native-reference-workload@1','startedAt':datetime.now(timezone.utc).isoformat(),'passed':False,'releaseAccepted':False,'profile':{'durationSeconds':600,'configuredStations':10,'concurrentWorkers':2,'runBudgetSeconds':300,'pollSeconds':.1,'warmupRunsExcluded':1},'nativeBuild':verify_native(ROOT/'.local/native/control-api'),'driverSha256':sha(Path(__file__)),'limitations':['One native server/runner on the current macOS ARM64 host and owned PostgreSQL; no customer browser or external target.','Two simultaneously executing stations across ten saved configurations; not ten observed simultaneous charger connections.','Capture-to-first-API-visibility includes pre-commit and polling/HTTP delay; browser display latency remains unmeasured.','One-second RSS/CPU observations can miss peaks. PostgreSQL, OS and the Python measurement client are excluded.','This workload does not close full accessibility, isolation, recovery or release acceptance.']}
 def request(method,path,body=None,key=None,metric=None):
  before=time.perf_counter();status,headers,value=lab.request(method,path,body,key=key);elapsed=(time.perf_counter()-before)*1000
  if metric is not None:
   with lock:metric.append(elapsed)
  if status not in (200,201,202):raise RuntimeError(f'{method} {path.split("?")[0]} returned {status}')
  return value
 base='/v1/workspaces/pilot/environments/local'
 def execute(station,warm=False):
  run=request('POST',base+'/runs',{'stationId':station,'suiteRevisionId':'local-charge@1','seed':123},str(uuid.uuid4()),None if warm else admissions);seen=set();first=time.monotonic()
  while True:
   current=request('GET',base+'/runs/'+run['id'],metric=None if warm else reads)
   frame_set=request('GET',base+'/runs/'+run['id']+'/frames');observed=time.time()
   for frame in frame_set['items']:
    if frame['sequence'] not in seen:
     seen.add(frame['sequence'])
     if not warm:
      source=datetime.fromisoformat(frame['capturedAt'].replace('Z','+00:00')).timestamp()
      with lock:visibility.append((observed-source)*1000)
   if current['state'] not in ('Queued','Running'):
    # A final read pairs the terminal result with complete retained frames.
    frames=request('GET',base+'/runs/'+run['id']+'/frames')['items'];epochs={}
    for frame in frames:epochs.setdefault(frame['epoch'],[]).append(int(frame['captureOrdinal']))
    complete=all(sorted(v)==list(range(1,len(v)+1)) for v in epochs.values()) and bool(frames)
    result={'id':run['id'],'state':current['state'],'cleanup':current['cleanup'],'gate':current['gate'],'frames':len(frames),'captureOrdinalsComplete':complete}
    if not warm:
     with lock:outcomes.append(result)
    if (current['state'],current['cleanup'],current['gate'])!=('Passed','Complete','Passed') or not complete:raise RuntimeError('Non-passing or incomplete native charging result: '+run['id'])
    return
   if time.monotonic()-first>330:raise RuntimeError('Owned measurement run exceeded its existing execution/cleanup bound.')
   time.sleep(.1)
 def worker(index,stations):
  ordinal=0
  try:
   while not stop.is_set() and time.monotonic()<deadline:
    execute(stations[index*5+ordinal%5]);ordinal+=1
  except Exception as error:
   with lock:errors.append({'worker':index,'message':str(error)})
   stop.set()
 try:
  lab.initialize();report['fixture']={'output':str(lab.output.relative_to(ROOT)),'databasePort':int(lab.db.PORT),'apiPort':lab.port}
  stations=[request('POST',base+'/stations',{'identity':f'WORKLOAD-{n:02d}','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},str(uuid.uuid4()))['id'] for n in range(10)]
  execute(stations[0],warm=True);started=time.monotonic();deadline=started+600;last_progress=started-30
  pool=ThreadPoolExecutor(max_workers=2)
  try:
   futures=[pool.submit(worker,index,stations) for index in range(2)]
   while not all(f.done() for f in futures):
    now=time.monotonic()
    sample=subprocess.run(['ps','-p',str(lab.process.pid),'-o','rss=','-o','%cpu='],capture_output=True,text=True,timeout=3)
    parts=sample.stdout.strip().split()
    if sample.returncode or len(parts)!=2:raise RuntimeError('Native resource sample unavailable.')
    resources.append({'elapsedSeconds':round(now-started,3),'rssKiB':int(parts[0]),'cpuPercent':float(parts[1])})
    try:counts=json.loads(lab.sql("SELECT json_build_object('running',(SELECT count(*) FROM evlab.runs WHERE state='Running'),'queued',(SELECT count(*) FROM evlab.runs WHERE state='Queued'),'executing',(SELECT count(*) FROM evlab.run_reservations WHERE state='Executing'),'online',(SELECT count(*) FROM evlab.run_reservations WHERE online_reserved_at IS NOT NULL AND online_released_at IS NULL));"))
    except BaseException:stop.set();raise
    capacities.append(counts)
    if counts['running']>2 or counts['executing']>2 or counts['online']>10:errors.append({'message':'Observed capacity overshoot','counts':counts});stop.set()
    if now-last_progress>=30:
     progress={'elapsedSeconds':round(now-started,1),'admissions':len(admissions),'reads':len(reads),'capturedVisibilitySamples':len(visibility),'completedRuns':len(outcomes),'errors':len(errors)}
     (lab.output/'workload-progress.json').write_text(json.dumps(progress)+'\n');print(json.dumps(progress),flush=True);last_progress=now
    stop.wait(1) if stop.is_set() else time.sleep(1)
  finally:
   stop.set();pool.shutdown(wait=True)
  duration=time.monotonic()-started
  report.update(durationSeconds=round(duration,3),admissionMs=summary(admissions),controlReadMs=summary(reads),captureToApiVisibilityMs=summary(visibility),completedRuns=len(outcomes),errors=errors,resourceSamples=len(resources),maxNativeRssKiB=max((r['rssKiB'] for r in resources),default=0),maxObservedCpuPercent=max((r['cpuPercent'] for r in resources),default=0),maxObservedCapacity={k:max((r[k] for r in capacities),default=0) for k in ('running','queued','executing','online')},allCompletedRunsPassed=all(r['state']=='Passed' and r['cleanup']=='Complete' and r['gate']=='Passed' and r['captureOrdinalsComplete'] for r in outcomes))
  report['checks']={'tenMinuteProfile':duration>=600,'admissionSamplesAtLeast1000':len(admissions)>=1000,'readSamplesAtLeast1000':len(reads)>=1000,'captureSamplesAtLeast1000':len(visibility)>=1000,'admissionP95AtMost1000ms':len(admissions)>=1000 and report['admissionMs']['p95']<=1000,'readP95AtMost300ms':len(reads)>=1000 and report['controlReadMs']['p95']<=300,'captureToApiP95AtMost2000ms':len(visibility)>=1000 and report['captureToApiVisibilityMs']['p95']<=2000,'sampledNativeRssBelow2GiB':bool(resources) and report['maxNativeRssKiB']<=2*1024*1024,'noObservedQuotaOvershoot':all(c['running']<=2 and c['executing']<=2 and c['online']<=10 for c in capacities),'noErrors':not errors,'everyResultCompleteAndPassing':bool(outcomes) and report['allCompletedRunsPassed']}
  raw=lab.output/'workload-measurements.json';raw.write_text(json.dumps({'admissionMs':admissions,'readMs':reads,'captureToApiVisibilityMs':visibility,'resources':resources,'capacity':capacities,'runs':outcomes})+'\n');raw.chmod(0o600);report['measurements']={'path':str(raw.relative_to(ROOT)),'sha256':sha(raw)};report['passed']=all(report['checks'].values())
 except (Exception,KeyboardInterrupt) as error:
  stop.set();report['failure']=str(error);print(str(error),file=sys.stderr)
 finally:
  try:lab.close();report['ownedServicesStopped']=True
  except Exception as error:report.update(passed=False,cleanupFailure=str(error))
  report['finishedAt']=datetime.now(timezone.utc).isoformat();path=ROOT/'docs/planning/evidence/dev035-native-workload.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Evidence: '+str(path.relative_to(ROOT)),flush=True)
 return 0 if report['passed'] else 1
if __name__=='__main__':raise SystemExit(main())
