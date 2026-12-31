"""EV Lab local SDK: explicit scoped credentials; no automatic mutation retries."""
import json
import hashlib
import time
import math
import threading
from datetime import datetime
from dataclasses import dataclass
from typing import Literal, TypedDict, Any, Iterator, NotRequired
from urllib.request import Request, build_opener, HTTPRedirectHandler, ProxyHandler
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
import re
from .operations import OPERATIONS

class LabError(Exception):
    def __init__(self, code, message, status=0, field_errors=None, request_id='', retryable=False):
        super().__init__(message)
        self.code,self.status,self.field_errors,self.request_id,self.retryable=code,status,field_errors or {},request_id,retryable

@dataclass(frozen=True)
class RunReportDownload:
    run_id:str
    workspace_id:str
    environment_id:str
    file_name:str
    media_type:Literal['application/json']
    data:bytes
    gate:Literal['Passed','Blocked']
    evidence_complete:bool


@dataclass(frozen=True)
class SessionMeasurementDownload:
    session_id:str
    workspace_id:str
    environment_id:str
    file_name:str
    media_type:Literal['application/json']
    data:bytes
    from_capture:str|None
    to_capture:str|None
    returned_points:int
    available_points:int
    truncated:bool


SessionRunState=Literal['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped']
SessionTransactionState=Literal['Start failed','Start rejected','Start unconfirmed','Start acknowledged','Stop failed','Stop unconfirmed','Stop acknowledged','No retained stop acknowledgment']
SessionHistoryQuery=TypedDict('SessionHistoryQuery',{'stationId':str,'runId':str,'runState':SessionRunState,'transactionState':SessionTransactionState,'from':str,'to':str,'limit':int,'cursor':str},total=False)
class SessionSummary(TypedDict):
    id:str
    startCapturedAt:NotRequired[str]
    runId:str
    stationId:str
    state:SessionTransactionState
    runState:SessionRunState
    source:Literal['Simulated']
    energyWh:float|None
    startAcknowledged:bool
    stopAcknowledged:bool
    captureIntegrity:str
class SessionHistoryPage(TypedDict):
    revision:str
    scope:dict[str,str]
    source:Literal['Simulated']
    physicalSessions:bool
    query:dict[str,Any]
    items:list[SessionSummary]
    nextCursor:str|None
    matchedCount:int
    returnedCount:int
    denominator:dict[str,Any]
class SessionMeasurementPoint(TypedDict):
    ordinal:int
    kind:Literal['Start','Meter','Stop']
    capturedAt:str|None
    acknowledgedAt:str|None
    payloadTimestamp:str|None
    requestSequence:str
    responseSequence:str|None
    energyRegisterWh:float|None
    deliveredEnergyWh:float|None
    powerW:float|None
    energyStatus:Literal['Gap','Acknowledged']
    powerStatus:Literal['Unknown','Acknowledged']
    energyReason:str
    powerReason:str
    sourceEnergyUnits:list[str]
    sourcePowerUnits:list[str]
    epoch:str
class SessionMeasurements(TypedDict):
    revision:str
    meteringRevision:str
    points:list[SessionMeasurementPoint]
    truncated:bool
    units:dict[str,str]
    clock:str
    gapPolicy:str
    pricing:dict[str,Any]
class SessionHistoryDetail(TypedDict):
    id:str
    summary:SessionSummary
    measurements:SessionMeasurements
    range:dict[str,Any]
class SessionHistory:
    def __init__(self,client):
        self.client=client

    def context(self):
        return(self.client.base_url,self.client.workspace_id,self.client.environment_id)

    def check(self,value,context):
        if self.context()!=context:
            raise LabError('CLIENT_CONTEXT_CHANGED','Session scope changed; start a separate query explicitly.')
        expected_scope={'workspaceId':context[1],'environmentId':context[2]}
        valid=(isinstance(value,dict) and value.get('revision')=='local-session-history@1'
               and value.get('source')=='Simulated' and value.get('physicalSessions')is False
               and value.get('scope')==expected_scope)
        if not valid:
            raise LabError('INVALID_RESPONSE','Session response scope or revision did not match.')

    def list(self,query:SessionHistoryQuery|None=None)->SessionHistoryPage:
        original=dict(query or {})
        context=self.context()
        op=next(op for op in OPERATIONS if op['id']=='sessionhistory.list')
        for field in('transactionState','runState'):
            if field in original and original[field]not in op['querySchema']['properties'][field]['enum']:
                raise LabError('VALIDATION_FAILED','Use an exact released session filter.')
        if 'limit'in original and(type(original['limit'])is not int or not 1<=original['limit']<=200):
            raise LabError('VALIDATION_FAILED','Use a session page limit from 1 to 200.')
        value=self.client.call('sessionhistory.list',query=original)
        self.check(value,context)
        items=value.get('items')
        cursor=value.get('nextCursor')
        denominator=value.get('denominator')
        valid_page=(isinstance(value.get('query'),dict) and isinstance(denominator,dict)
                    and 'nextCursor'in value and isinstance(items,list)
                    and type(value.get('matchedCount'))is int and value['matchedCount']>=0
                    and type(value.get('returnedCount'))is int and value['returnedCount']==len(items)
                    and value['matchedCount']>=len(items)
                    and len(items)<=original.get('limit',25)
                    and (cursor is None or len(items)>0)
                    and type(denominator.get('matched'))is int
                    and denominator['matched']==value['matchedCount']
                    and type(denominator.get('loaded'))is int and denominator['loaded']==len(items)
                    and (cursor is None or isinstance(cursor,str)and 0<len(cursor)<=64))
        if not valid_page:
            raise LabError('INVALID_RESPONSE','Session page query, counts or cursor unavailable.')
        for field in('transactionState','runState','stationId','runId','limit'):
            if field in original and value['query'].get(field)!=original[field]:
                raise LabError('INVALID_RESPONSE','Session filter response changed.')
        selected_bounds={}
        if any(field in original for field in('from','to')):
            for field in('from','to'):
                selected_bounds[field]=self.canonical_range(original.get(field))
                # Lists echo empty bounds as '', unlike detail range nulls.
                if value['query'].get(field)!=(selected_bounds[field]or''):
                    raise LabError('INVALID_RESPONSE','Session list capture range changed.')
        row_filters=(('transactionState','state'),('runState','runState'),
                     ('stationId','stationId'),('runId','runId'))
        for item in items:
            if not isinstance(item,dict)or item.get('source')!='Simulated'or not isinstance(item.get('id'),str):
                raise LabError('INVALID_RESPONSE','Session item identity/source is unavailable.')
            if any(selected_bounds.values()):
                captured=self.canonical_range(item.get('startCapturedAt'))
                if (captured is None
                        or selected_bounds.get('from')and captured<selected_bounds['from']
                        or selected_bounds.get('to')and captured>selected_bounds['to']):
                    raise LabError('INVALID_RESPONSE','Session item start-capture range changed.')
            for query_field,row_field in row_filters:
                if query_field in original and original[query_field]!='' and item.get(row_field)!=original[query_field]:
                    raise LabError('INVALID_RESPONSE','Session item/filter binding changed.')
        return value

    def pages(self,query:SessionHistoryQuery|None=None)->Iterator[SessionHistoryPage]:
        original=dict(query or {})
        context=self.context()
        def iterate():
            # A resumed cursor already belongs to this chain; never refetch it.
            initial=original.get('cursor')
            seen={initial}if isinstance(initial,str)and initial else set()
            while True:
                if self.context()!=context:
                    raise LabError('CLIENT_CONTEXT_CHANGED','Session scope changed; start a separate query explicitly.')
                page=self.list(original)
                cursor=page['nextCursor']
                if cursor is not None and cursor in seen:
                    raise LabError('CURSOR_LOOP','Server repeated a session cursor.')
                if cursor is not None:
                    seen.add(cursor)
                yield page
                if cursor is None:
                    return
                original['cursor']=cursor
        return iterate()

    @staticmethod
    def canonical_range(value):
        if value is None or value=='':
            return None
        if not isinstance(value,str)or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z',value):
            raise LabError('INVALID_RESPONSE','Session selected range cannot be matched.')
        try:
            return datetime.fromisoformat(value[:-1]+'+00:00').isoformat(timespec='milliseconds').replace('+00:00','Z')
        except ValueError:
            raise LabError('INVALID_RESPONSE','Session selected range cannot be matched.')from None

    def get(self,id:str,range:dict[str,str]|None=None)->SessionHistoryDetail:
        selected=dict(range or {})
        if any(key not in('from','to')for key in selected):
            raise LabError('VALIDATION_FAILED','Detail accepts only the measurement range.')
        context=self.context()
        value=self.client.call('sessionhistory.get',id=id,query=selected)
        return self._detail(value,id,selected,context)

    def _detail(self,value,id,selected,context):
        self.check(value,context)
        summary=value.get('summary')
        measurements=value.get('measurements')
        returned_range=value.get('range')
        points=measurements.get('points')if isinstance(measurements,dict)else None
        valid_detail=(isinstance(summary,dict) and isinstance(returned_range,dict)
                      and value.get('id')==id and summary.get('id')==id
                      and summary.get('source')=='Simulated' and isinstance(points,list)
                      and len(points)<=2048 and type(returned_range.get('returnedPoints'))is int
                      and returned_range['returnedPoints']==len(points))
        if not valid_detail:
            raise LabError('INVALID_RESPONSE','Original session detail identity/source or points changed.')
        for name in('from','to'):
            if name not in returned_range or returned_range[name]!=self.canonical_range(selected.get(name)):
                raise LabError('INVALID_RESPONSE','Session returned range changed.')
        return value


    def download_measurements(self,id:str,range:dict[str,str]|None=None)->SessionMeasurementDownload:
        """One entitled export, exact JSON bytes in memory; never save or retry."""
        if not isinstance(id,str)or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}',id):
            raise LabError('VALIDATION_FAILED','A valid original session ID is required.')
        if range is not None and not isinstance(range,dict):
            raise LabError('VALIDATION_FAILED','Export accepts only the measurement range.')
        selected=dict(range or {})
        if any(key not in('from','to')for key in selected):
            raise LabError('VALIDATION_FAILED','Export accepts only the measurement range.')
        try:
            bounds={key:self.canonical_range(selected.get(key)) for key in('from','to')}
        except LabError:
            raise LabError('VALIDATION_FAILED','Use valid UTC capture range boundaries.')from None
        if any(not isinstance(value,str)for value in selected.values())or (bounds['from']is not None and bounds['to']is not None and bounds['from']>bounds['to']):
            raise LabError('VALIDATION_FAILED','Use an ordered UTC capture range.')
        context=self.context()
        data,value=self.client._call('sessionhistory.export',id=id,query=selected,_download_measurements=True)
        self._detail(value,id,selected,context)
        measurements=value['measurements']
        returned=value['range']['returnedPoints']
        available=value['range'].get('availablePoints')
        if (measurements.get('revision')!='local-session-measurements@1'
                or measurements.get('units')!={'energy':'Wh','power':'W'}
                or type(measurements.get('truncated'))is not bool
                or type(available)is not int or not returned<=available<=2048):
            raise LabError('INVALID_RESPONSE','Session export measurement metadata is unavailable.')
        return SessionMeasurementDownload(id,context[1],context[2],
            'session-'+id+'-measurements.json','application/json',data,
            value['range']['from'],value['range']['to'],returned,available,measurements['truncated'])


class TraceImportRecord(TypedDict):
    format:Literal['local-offline-trace-record@1']
    id:str
    workspaceId:str
    environmentId:str
    revision:int
    state:Literal['Quarantined','Reviewed']
    evidenceState:Literal['Available','Expired','Deleted']
    protocol:Literal['OCPP1.6J','OCPP2.0.1']
    createdBy:str
    createdAt:str
    expiresAt:str
    reviewedBy:str|None
    reviewedAt:str|None
    deletedAt:str|None
    expiredAt:str|None
    digest:str
    byteLength:int
    eventCount:int
    connections:int
    rpcAliases:int
    timestampRegressions:int
    coverage:Literal['EnvelopeAndCorrelationOnly']
    payloadPolicy:Literal['AllBodiesOmitted']
    validation:Literal['WireSchemaNotValidated']
    clock:Literal['DeclaredUnverifiedUTC']
    deviceEffect:Literal['NotEvaluated']
    testAcceptance:Literal['NotEvaluated']

class TraceImportList(TypedDict):
    items:list[TraceImportRecord]
    limit:Literal[200]
    truncated:bool

class TraceImportDetail(TypedDict):
    record:TraceImportRecord
    bundle:str

@dataclass(frozen=True)
class TraceEnvelopeDownload:
    import_id:str
    workspace_id:str
    environment_id:str
    selected_revision:int
    digest:str
    file_name:str
    media_type:Literal['application/json']
    data:bytes

_TRACE_POLICIES={'coverage':'EnvelopeAndCorrelationOnly','payloadPolicy':'AllBodiesOmitted','validation':'WireSchemaNotValidated','clock':'DeclaredUnverifiedUTC'}
_TRACE_ACTIONS={'OCPP1.6J':('BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction'),'OCPP2.0.1':('BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent','Reset','ChangeAvailability','GetVariables','SetVariables')}
_TRACE_EVENT_KEYS=('ordinal','line','connection','direction','rpc','kind','action','correlation','observedAt','relativeMicros','payload','errorDescription')

def _trace_invalid():
    raise LabError('INVALID_RESPONSE','Retained sanitized trace identity, shape or integrity did not match.')

def _trace_exact(value,keys):
    if not isinstance(value,dict)or set(value)!=set(keys):_trace_invalid()

def _trace_integer(value,minimum,maximum):
    return type(value)is int and minimum<=value<=maximum

def _trace_record(value,workspace,environment):
    _trace_exact(value,TraceImportRecord.__annotations__)
    if (value['format']!='local-offline-trace-record@1' or not isinstance(value['id'],str)
            or not re.fullmatch(r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}',value['id'])
            or value['workspaceId']!=workspace or value['environmentId']!=environment
            or not _trace_integer(value['revision'],1,2147483647)
            or value['state']not in('Quarantined','Reviewed')or value['evidenceState']not in('Available','Expired','Deleted')
            or not isinstance(value['protocol'],str)or value['protocol']not in _TRACE_ACTIONS or not isinstance(value['digest'],str)
            or not re.fullmatch(r'[a-f0-9]{64}',value['digest'])):_trace_invalid()
    for key,expected in {**_TRACE_POLICIES,'deviceEffect':'NotEvaluated','testAcceptance':'NotEvaluated'}.items():
        if value[key]!=expected:_trace_invalid()
    for key in('createdBy','createdAt','expiresAt'):
        if not isinstance(value[key],str)or not 1<=len(value[key])<=128:_trace_invalid()
    for key in('reviewedBy','reviewedAt','deletedAt','expiredAt'):
        if value[key]is not None and(not isinstance(value[key],str)or not 1<=len(value[key])<=128):_trace_invalid()
    for key,minimum,maximum in [('byteLength',1,16777216),('eventCount',1,8192),('connections',1,8192),('rpcAliases',1,8192),('timestampRegressions',0,8191)]:
        if not _trace_integer(value[key],minimum,maximum):_trace_invalid()
    return value

def _trace_envelope(value,record):
    _trace_exact(value,('format','protocol',*_TRACE_POLICIES,'events','connections','rpcAliases','timestampRegressions'))
    if value['format']!='local-offline-trace-envelope@1'or value['protocol']!=record['protocol']:_trace_invalid()
    for key,expected in _TRACE_POLICIES.items():
        if value[key]!=expected:_trace_invalid()
    events=value['events']
    if not isinstance(events,list)or not 1<=len(events)<=8192 or len(events)!=record['eventCount']:_trace_invalid()
    canonical_events=[];connections=set();rpcs=set()
    for index,event in enumerate(events):
        _trace_exact(event,_TRACE_EVENT_KEYS)
        if (type(event['ordinal'])is not int or event['ordinal']!=index+1 or type(event['line'])is not int or event['line']!=index+2
                or event['direction']not in('StationToCSMS','CSMSToStation')or event['kind']not in('Call','Result','Error')
                or event['correlation']not in('Call','Matched','Orphan','Duplicate')
                or event['action']is not None and event['action']not in _TRACE_ACTIONS[record['protocol']]
                or event['payload']!='Omitted'or event['errorDescription']!='Omitted'):_trace_invalid()
        for key,prefix,seen in [('connection','connection',connections),('rpc','rpc',rpcs)]:
            if not isinstance(event[key],str)or not re.fullmatch(prefix+r'-[1-9][0-9]{0,3}',event[key])or int(event[key].split('-')[1])>8192:_trace_invalid()
            seen.add(event[key])
        if event['observedAt']is not None and(not isinstance(event['observedAt'],str)or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?Z',event['observedAt'])):_trace_invalid()
        if event['relativeMicros']is not None and(not isinstance(event['relativeMicros'],str)or len(event['relativeMicros'])>32 or not re.fullmatch(r'-?(?:0|[1-9][0-9]*)',event['relativeMicros'])):_trace_invalid()
        canonical_events.append({key:event[key]for key in _TRACE_EVENT_KEYS})
    if (value['connections']!=len(connections)or value['rpcAliases']!=len(rpcs)
            or any(type(value[key])is not int or value[key]!=record[key]for key in('connections','rpcAliases','timestampRegressions'))):_trace_invalid()
    canonical={'format':value['format'],'protocol':value['protocol'],**_TRACE_POLICIES,'events':canonical_events,'connections':value['connections'],'rpcAliases':value['rpcAliases'],'timestampRegressions':value['timestampRegressions']}
    data=json.dumps(canonical,ensure_ascii=False,separators=(',',':')).encode('utf8')
    if len(data)!=record['byteLength']or hashlib.sha256(data).hexdigest()!=record['digest']:_trace_invalid()
    return data

class TraceImports:
    def __init__(self,client):self.client=client
    def context(self):return(self.client.base_url,self.client.workspace_id,self.client.environment_id)
    def check(self,context):
        if self.context()!=context:raise LabError('CLIENT_CONTEXT_CHANGED','Trace scope changed; begin a separate explicit read.')
    def list(self)->TraceImportList:
        context=self.context();value=self.client.call('traceImports.list');self.check(context)
        _trace_exact(value,('items','limit','truncated'))
        if (type(value['limit'])is not int or value['limit']!=200 or type(value['truncated'])is not bool
                or not isinstance(value['items'],list)or len(value['items'])>200
                or value['truncated']and len(value['items'])!=200):_trace_invalid()
        identities=set()
        for item in value['items']:
            record=_trace_record(item,*context[1:])
            if record['id']in identities:_trace_invalid()
            identities.add(record['id'])
        return value
    def get(self,id:str)->TraceImportDetail:
        if not isinstance(id,str)or not re.fullmatch(r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}',id):raise LabError('VALIDATION_FAILED','Use an original retained import ID.')
        context=self.context();value=self.client.call('traceImports.get',id=id);self.check(context)
        _trace_exact(value,('record','bundle'));record=_trace_record(value['record'],*context[1:])
        if record['id']!=id or record['evidenceState']!='Available' or not isinstance(value['bundle'],str):_trace_invalid()
        if len(value['bundle'])>16777216:_trace_invalid()
        try:decoded=json.loads(value['bundle'])
        except(ValueError,UnicodeError,RecursionError):_trace_invalid()
        data=_trace_envelope(decoded,record)
        if data.decode('utf8')!=value['bundle']:_trace_invalid()
        return value
    def download(self,record:TraceImportRecord)->TraceEnvelopeDownload:
        if not isinstance(record,dict):_trace_invalid()
        context=self.context();selected=_trace_record(dict(record),*context[1:])
        if selected['state']!='Reviewed'or selected['evidenceState']!='Available':raise LabError('VALIDATION_FAILED','Select an available reviewed record; metadata never grants export access.')
        value=self.client.call('traceImports.export',id=selected['id']);self.check(context)
        data=_trace_envelope(value,selected)
        return TraceEnvelopeDownload(selected['id'],context[1],context[2],selected['revision'],selected['digest'],'sanitized-trace-'+selected['id']+'.json','application/json',data)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise LabError('REDIRECT_DENIED','API redirects are not followed with credentials.')

class Resource:
    def __init__(self,client,name):self.client,self.name=client,name
    def list(self,**query):return self.client.call(self.name+'.list',query=query)
    def get(self,id):return self.client.call(self.name+'.get',id=id)
    def create(self,body,*,idempotency_key):return self.client.call(self.name+'.create',body=body,idempotency_key=idempotency_key)
    def wait(self,id,*,timeout_seconds=120,cancel_event=None):return self.client.wait_run(id,timeout_seconds=timeout_seconds,cancel_event=cancel_event)
    def cancel(self,id):return self.client.call(self.name+'.cancel',id=id,body={})
    def frames(self,id):return self.client.call(self.name+'.frames',id=id)
    def download_report(self,id):
        if self.name!='runs':raise LabError('UNKNOWN_OPERATION','Download preparation is available only for runs.report.')
        return self.client.download_run_report(id)
    def report(self,id,*,format='json'):return self.client.call(self.name+'.report',id=id,query={'format':format})

class Client:
    def __init__(self,*,base_url,token,workspace_id,environment_id,request_timeout=10):
        url=urlsplit(base_url)
        if url.username or url.password or url.query or url.fragment or (url.scheme!='https' and not(url.scheme=='http' and url.hostname in ('localhost','127.0.0.1','::1'))):raise LabError('CLIENT_CONFIG','Use HTTPS or a loopback development API URL.')
        if not all(re.fullmatch(r'[A-Za-z0-9_.-]{1,64}',v or '') for v in (workspace_id,environment_id)):raise LabError('CLIENT_CONFIG','Explicit workspace/environment IDs are required.')
        self.base_url,self.token,self.workspace_id,self.environment_id=base_url.rstrip('/'),token,workspace_id,environment_id
        self.origin=f'{url.scheme}://{url.netloc}';self.request_timeout=request_timeout
        self.opener=build_opener(ProxyHandler({}),NoRedirect())
        self.trace_imports=TraceImports(self);self.session_history=SessionHistory(self);self.stations=Resource(self,'stations');self.suites=Resource(self,'suites');self.runs=Resource(self,'runs')
    def call(self,operation_id,*,id=None,body=None,query=None,idempotency_key=None,headers=None):
        return self._call(operation_id,id=id,body=body,query=query,idempotency_key=idempotency_key,headers=headers)
    def _call(self,operation_id,*,id=None,body=None,query=None,idempotency_key=None,headers=None,_watch_deadline=None,_cancel_event=None,_download_report=False,_download_measurements=False):
        _watch_check(_watch_deadline,_cancel_event)
        download_scope=(self.workspace_id,self.environment_id)
        op=next((o for o in OPERATIONS if o['id']==operation_id),None)
        if not op:raise LabError('UNKNOWN_OPERATION','Operation is absent from the released catalog.')
        if operation_id=='traceImports.validateCreate':
            destination=urlsplit(self.base_url)
            if destination.scheme not in ('http','https') or destination.hostname not in ('localhost','127.0.0.1','::1'):raise LabError('CLIENT_CONFIG','Raw trace validation requires a loopback EV Lab API URL.')
        if '{id}' in op['path'] and not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}',id or ''):raise LabError('VALIDATION_FAILED','A valid resource ID is required.')
        if op.get('idempotency') and not re.fullmatch(r'[A-Za-z0-9_.:-]{1,128}',idempotency_key or ''):raise LabError('VALIDATION_FAILED','Use the original logical request idempotency key.')
        if bool(op.get('body')) != (body is not None):raise LabError('VALIDATION_FAILED','Body does not match this operation contract.')
        extra={}
        if headers is not None and (not op.get('headers') or not isinstance(headers,dict)):raise LabError('VALIDATION_FAILED','Headers must match the declared operation contract.')
        for name,value in (headers or {}).items():
            if name!='If-Match' or name not in op.get('headers',{}).get('properties',{}) or not isinstance(value,str) or not re.fullmatch(r'"[1-9][0-9]{0,9}"',value) or int(value[1:-1])>2147483646:raise LabError('VALIDATION_FAILED','Use only a declared quoted If-Match revision.')
            extra[name]=value
        if any(name not in extra for name in op.get('headers',{}).get('required',[])):raise LabError('VALIDATION_FAILED','Required operation headers are missing.')
        version201=op['path']=='ocpp201' or op['path'].startswith('ocpp201/')
        query={k:('true' if v else 'false') if isinstance(v,bool) else v for k,v in dict(query or {}).items()}
        if any(key not in op.get('query',[]) for key in query):raise LabError('VALIDATION_FAILED','Unknown query parameter.')
        path=op['path'].replace('{id}',id or '')
        url=self.base_url+f'/v1/workspaces/{self.workspace_id}/environments/{self.environment_id}'+('/'+path if path else '')+('?' + urlencode(query) if query else '')
        _watch_check(_watch_deadline,_cancel_event)
        token=self.token() if callable(self.token) else self.token
        _watch_check(_watch_deadline,_cancel_event)
        if not isinstance(token,str) or not token or '\r' in token or '\n' in token:raise LabError('CLIENT_CONFIG','An explicit credential is required.')
        headers={'Authorization':'Bearer '+token,'Accept':'application/json','Origin':self.origin}
        raw=None
        if body is not None:
            raw=json.dumps(body,ensure_ascii=False,separators=(',',':')).encode('utf8');headers['Content-Type']='application/json'
            if len(raw)>(33554944 if operation_id=='traceImports.validateCreate' else 33554496 if operation_id=='traceImports.create' else 65536 if version201 or operation_id=='devicePlans201.create' else 16384):raise LabError('VALIDATION_FAILED','Request exceeds this operation byte limit.')
        if idempotency_key:headers['Idempotency-Key']=idempotency_key
        headers.update(extra)
        _watch_check(_watch_deadline,_cancel_event)
        timeout=self.request_timeout if _watch_deadline is None else min(self.request_timeout,10,_watch_deadline-time.monotonic())
        _watch_check(_watch_deadline,_cancel_event)
        try:response=self.opener.open(Request(url,data=raw,headers=headers,method=op['method']),timeout=timeout)
        except HTTPError as error:response=error
        with response:
            limit=33587200 if operation_id in ('traceImports.validateCreate','traceImports.projection','traceImports.reviewProjection','traceImports.exportProjection') else 33570880 if operation_id=='traceImports.get' else 16777216 if operation_id in ('deviceResults201.journal','traceImports.export') or version201 else 5242880
            text=response.read(limit+1)
            _watch_check(_watch_deadline,_cancel_event)
            if len(text)>limit:raise LabError('RESULT_TOO_LARGE','Narrow the requested evidence.')
            if _download_report or _download_measurements:
                try:value=json.loads(text.decode('utf8'))
                except (ValueError,UnicodeError):raise LabError('INVALID_RESPONSE','Unreadable UTF-8 session export response.' if _download_measurements else 'Unreadable UTF-8 report response.',response.status)from None
            else:value=None
            try:value=value if _download_report or _download_measurements else json.loads(text)
            except (ValueError,UnicodeError):
                if response.status<400 and operation_id=='runs.report' and query.get('format')=='junit':return text.decode()
                raise LabError('INVALID_RESPONSE','Unreadable API response.',response.status)
            if response.status>=400:
                e=value.get('error',{});raise LabError(e.get('code','API_ERROR'),e.get('message','Request rejected.'),response.status,e.get('fieldErrors'),e.get('requestId',''),e.get('retryable',False))
            if _download_measurements:
                return bytes(text),value
            if _download_report:
                manifest=value.get('manifest')if isinstance(value,dict)else None
                scope=manifest.get('scope')if isinstance(manifest,dict)else None
                run=value.get('run')if isinstance(value,dict)else None
                if not isinstance(scope,dict)or not isinstance(run,dict)or manifest.get('kind')!='Export'or manifest.get('runId')!=id or run.get('id')!=id or scope.get('workspaceId')!=download_scope[0] or scope.get('environmentId')!=download_scope[1] or value.get('schemaVersion')!=1 or isinstance(value.get('schemaVersion'),bool) or value.get('redacted')is not True or manifest.get('revision')!='local-evidence-manifest@1' or value.get('gate')not in('Passed','Blocked') or value.get('gate')=='Passed'and value.get('evidenceComplete')is not True or not isinstance(value.get('evidenceComplete'),bool)or manifest.get('gate')!=value['gate']or manifest.get('evidenceComplete')!=value['evidenceComplete']:raise LabError('INVALID_RESPONSE','Report identity, scope or evidence metadata did not match the requested export.',response.status)
                return RunReportDownload(id,*download_scope,'run-'+id+'.json','application/json',bytes(text),value['gate'],value['evidenceComplete'])
            return value
    def download_run_report(self,id):
        """Prepare one authorized JSON report in memory; never write a file."""
        return self._call('runs.report',id=id,query={'format':'json'},_download_report=True)
    def download_session_measurements(self,id:str,range:dict[str,str]|None=None)->SessionMeasurementDownload:
        return self.session_history.download_measurements(id,range)
    def pages(self,operation_id,**query):
        op=next((o for o in OPERATIONS if o['id']==operation_id),None)
        if not op or not op.get('paginated'):raise LabError('VALIDATION_FAILED','Operation is not paginated.')
        seen=set();query=dict(query)
        while True:
            page=self.call(operation_id,query=query);yield page
            cursor=page.get('nextCursor')
            if not cursor:return
            if cursor in seen:raise LabError('CURSOR_LOOP','Server repeated a cursor.')
            seen.add(cursor);query['cursor']=cursor
    def wait_run(self,id,*,timeout_seconds=120,cancel_event=None):
        if isinstance(timeout_seconds,bool) or not isinstance(timeout_seconds,(float,int)) or timeout_seconds<=0 or timeout_seconds>3600 or not math.isfinite(timeout_seconds):raise LabError('VALIDATION_FAILED','Use a bounded positive wait timeout.')
        if cancel_event is not None and not isinstance(cancel_event,threading.Event):raise LabError('VALIDATION_FAILED','Use a threading.Event for cooperative client wait cancellation.')
        if isinstance(self.request_timeout,bool) or not isinstance(self.request_timeout,(float,int)) or self.request_timeout<=0 or isinstance(self.request_timeout,float) and not math.isfinite(self.request_timeout):raise LabError('CLIENT_CONFIG','Use a finite positive request timeout.')
        deadline=time.monotonic()+timeout_seconds
        while True:
            _watch_check(deadline,cancel_event)
            try:run=self._call('runs.get',id=id,_watch_deadline=deadline,_cancel_event=cancel_event)
            except Exception:
                # An API/transport error before the watch frontier keeps its
                # original identity. A late result/error cannot revive a watch.
                _watch_check(deadline,cancel_event)
                raise
            _watch_check(deadline,cancel_event)
            if run['state'] not in ('Queued','Running'):return run
            pause=min(.25,max(0,deadline-time.monotonic()))
            if cancel_event is None:time.sleep(pause)
            else:cancel_event.wait(pause)

def _watch_check(deadline,cancel_event):
    if cancel_event is not None and cancel_event.is_set():raise LabError('ABORTED','Client wait stopped; the server run was not cancelled.')
    if deadline is not None:
        now=time.monotonic()
        if not math.isfinite(now) or now>=deadline:raise LabError('WATCH_TIMEOUT','Client wait expired; the server run was not cancelled.')

def require_complete_pass(run):
    if run.get('state')!='Passed' or run.get('gate')!='Passed' or run.get('cleanup') not in ('Complete','NotNeeded') or run.get('evidenceState')!='Available' or not run.get('checks') or any(not c.get('passed') or not c.get('frameSequence') for c in run['checks']):raise LabError('RUN_GATE_BLOCKED','Run did not satisfy execution, evidence and cleanup gates.')
