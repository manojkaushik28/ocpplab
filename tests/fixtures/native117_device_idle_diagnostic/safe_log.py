"""Read only fixed-category opt-in markers. No raw log content is returned."""
import json
PREFIX='EVLAB_LOCAL_START_DENIED '
PHASES=frozenset({'Unavailable','OriginalTransaction','CurrentAdmissionCheck','QueuedHeaderRead','QueuedShapeCheck','OriginalAdmissionOwnerCheck','OriginalSourceRead','FinalCurrentAdmissionCheck','OriginalPreflightCommit','OriginalPreflightTail','AtomicQueuedClaim','OriginalFactoryConstruction','OriginalSupervisorStartup'})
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
