"""Read only fixed-category opt-in markers. No raw log content is returned."""
import json
PREFIX='EVLAB_LOCAL_START_DENIED '
PHASES=frozenset({'Unavailable','OriginalTransaction','CurrentAdmissionCheck','QueuedHeaderRead','QueuedShapeCheck','OriginalAdmissionOwnerCheck','OriginalSourceRead','FinalCurrentAdmissionCheck','OriginalPreflightCommit','OriginalPreflightTail','AtomicQueuedClaim','OriginalFactoryConstruction','OriginalSupervisorStartup'})
BOUNDARIES=('OriginalSupervisorStartCall','OriginalSupervisorStartAwait','RuntimeStartCall','RuntimeStartTrackedWork','RuntimeStartWork','RuntimeFirstExecution','RuntimeIdentityBind','RuntimeIdentityCurrent','RuntimeInitialPair','RuntimeBoot','RuntimeBootRetryWait','RuntimeBootRetryCurrent','RuntimeInitialStatus','RuntimeCreateActors','RuntimeReadyTransition','RuntimeFailureBlock','RuntimeFailureTranslation')
PHASES=PHASES|frozenset(BOUNDARIES)
FAULTS=frozenset({'Unavailable','CurrentAuthorityDenied','QueuedRunMissing','QueuedProfileUnavailable','QueuedShapeUnproven','OriginalSessionUnavailable','OriginalSourceUnavailable','OriginalClaimUnavailable','OwnershipSourceUnavailable','CommitUnconfirmed','OwnershipStopped','RuntimeUnavailable','StorageUnavailable','SourceIntegrityDenied','RuntimeSourceUnavailable','RuntimeSourceMismatch','RuntimeClockUnavailable','RuntimeRegistrationUnavailable','UnclassifiedRuntime'})
def extract(text):
 markers=[];invalid=0
 if len(text.encode('utf-8'))>1048576:return {'kind':'Unavailable','code':'DIAGNOSTIC_LOG_BOUND','markers':[]}
 for line in text.splitlines():
  if not line.startswith(PREFIX):continue
  try:
   value=json.loads(line[len(PREFIX):]);valid=type(value)is dict and set(value)=={'phase','fault'}and type(value['phase'])is str and type(value['fault'])is str and value['phase']in PHASES and value['fault']in FAULTS
  except(ValueError,TypeError):valid=False
  if not valid:invalid+=1;continue
  if len(markers)>=64:return {'kind':'Unavailable','code':'DIAGNOSTIC_MARKER_BOUND','markers':[]}
  markers.append({'phase':value['phase'],'fault':value['fault']})
 return {'kind':'ClosedMarkers','markers':markers,'invalidMarkers':invalid,'nonDiagnosticLinesExcluded':True}
def read(path):
 if not path.is_file():return {'kind':'NoLog','markers':[]}
 try:
  if path.is_symlink()or path.stat().st_mode&0o777!=0o600:return {'kind':'Unavailable','code':'DIAGNOSTIC_PRIVATE_LOG_REQUIRED','markers':[]}
  if path.stat().st_size>1048576:return {'kind':'Unavailable','code':'DIAGNOSTIC_LOG_BOUND','markers':[]}
  return extract(path.read_text())
 except(OSError,UnicodeError):return {'kind':'Unavailable','code':'DIAGNOSTIC_LOG_UNREADABLE','markers':[]}

def functional_observations(report):
 """Partial witnesses only. A stored report can never promote workflow success."""
 checks=report.get('checks',[])if type(report)is dict else[];observed=report.get('httpObservations',[])if type(report)is dict else[]
 if type(checks)is not list:checks=[]
 if type(observed)is not list:observed=[]
 def status(purpose):
  values=[v.get('status')for v in observed if type(v)is dict and v.get('purpose')==purpose and type(v.get('status'))is int and 100<=v['status']<=599]
  return values[-1]if values else None
 return {'admissionHTTPStatus':status('ActualAssessedSession'),'queuedReceiptValidated':'Actual profile authored one-command plan and assessed admission202'in checks,'originalReadyValidated':'Original owner Live retained Ready no command Step or effect'in checks,'finishHTTPStatus':status('ActualSynchronousReadFinish'),'finishReceiptValidated':'Actual original read command finish after retained checkpoint'in checks,'journalHTTPStatus':status('ActualRetainedJournal'),'journalTruthAndCleanupValidated':'Actual journal200 acknowledged GetVariables false Matched Passed and released originals'in checks,'storedWitnessesAreNotSuccessFallback':True}

def functional_outcome(returned,partial):
 if type(returned)is dict and returned.get('status')=='Passed':return'Passed'
 return'Failed'if returned is not None or partial is not None else'NotRun'
