"""Only namespace/artifact/DB-port operational adaptation of qualified owner helpers."""
from pathlib import Path
from types import SimpleNamespace
import importlib.util,json,os,re
ROOT=Path(__file__).resolve().parents[3]
BASE=ROOT/'.local/trace-credential-expiry-iam'
def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v);return v
qualified=load('expiry_qualified_52_support',ROOT/'tests/fixtures/validated_trace_sdk_iam/support.py')
resources=qualified.resources;groups=qualified.groups;CONFIG=qualified.CONFIG
ARTIFACT=json.loads(Path(__file__).with_name('artifact.json').read_text())
BINARY=ROOT/ARTIFACT['binary']
private=qualified.private
class Database(qualified.Database):
 def guard(self):
  resources.need(self.round.parent==BASE and self.round==self.round.resolve()and not self.round.is_symlink()and self.round.stat().st_uid==os.getuid()and self.data==self.round/'postgres'and self.db.DATA==self.data and self.workspace==self.round/'workspace'and self.socket.parent==Path('/private/tmp')and self.socket.name.startswith('evlab-journal-iam-')and not self.socket.is_symlink(),'OWN_EXPIRY_DATABASE_REQUIRED')
class Identity(qualified.Identity):
 def guard(self):
  resources.need(self.round.parent==BASE and self.round==self.round.resolve()and not self.round.is_symlink(),'OWN_EXPIRY_IDENTITY_REQUIRED');return super().guard()
# Reuse the already qualified configurable native operational launcher, without
# rebinding any historical BINARY global or changing a product import.
previous=load('expiry_configurable_operational_launcher',ROOT/'tests/fixtures/preupgrade_trace_credential/resources.py')
_,_,NativeOperationalMain,launcher_resources,_=previous.adapters(CONFIG)
class Main(NativeOperationalMain):
 def __init__(self,round_dir,db,identity,live,binary_hash,proxy):
  resources.need(binary_hash==ARTIFACT['binarySha256']and ARTIFACT['status']=='RootReviewedFreshNativeArtifact','ROOT_REVIEWED_FIXED_NATIVE_REQUIRED')
  super().__init__(round_dir,SimpleNamespace(port=proxy.port,data=db.data),identity,live,{'binary':ARTIFACT['binary'],'sha256':binary_hash},'new117')
def product_markers():
 authority=(ROOT/'apps/api/offline_trace/authority.ts').read_text();service=(ROOT/'apps/api/offline_trace/service.ts').read_text();validated=(ROOT/'apps/api/offline_trace/validated_service.ts').read_text()
 grant=[q for q in re.findall(r'client\.query\(`([^`]+)`',authority)if 'FROM evlab.developer_credentials'in q]
 live=[q for q in re.findall(r'client\.query\(`([^`]+)`',service)if q.startswith('SELECT floor(extract(epoch FROM(expires_at-clock_timestamp()))')]
 content=[q for q in re.findall(r"client\.query\('([^']+)'",validated)if q.startswith('SELECT projection,report FROM evlab.offline_trace_payload_contents')]
 resources.need(len(grant)==len(live)==len(content)==1 and all('${'not in q for q in grant+live+content),'EXACT_PINNED_STATIC_PRODUCT_QUERY_MARKERS_REQUIRED')
 return {'Grant':grant[0],'ProjectionContent':content[0],'LiveContent':live[0]}

