"""Explicit human-account fleet configuration steps; never connect or run stations."""
from dataclasses import dataclass
import json
import re
from typing import Any
from evcharginglab import Client, LabError

_PLAN_KEYS=('prefix','count','siteId','siteRevision','modelRevisionId','targetRevisionId')
_STATES=('Queued','Running','Paused','Stopped','Complete','Partial')

def _require(condition, message='The deployment observation did not match the original request.'):
    if not condition:raise LabError('INVALID_RESPONSE',message)

def _id(value):
    return isinstance(value,str)and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}',value)is not None

def _plan(value):
    _require(isinstance(value,dict)and set(value)==set(_PLAN_KEYS))
    _require(isinstance(value['prefix'],str)and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,60}',value['prefix'])is not None)
    _require(type(value['count'])is int and 1<=value['count']<=10)
    _require(isinstance(value['siteId'],str)and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,127}',value['siteId'])is not None)
    _require(type(value['siteRevision'])is int and 1<=value['siteRevision']<=2147483646)
    _require(all(isinstance(value[key],str)and 1<=len(value[key])<=128 for key in('modelRevisionId','targetRevisionId')))
    return {key:value[key]for key in _PLAN_KEYS}

def _preview(value):
    _require(isinstance(value,dict));plan=_plan(value.get('plan'))
    _require(isinstance(value.get('fingerprint'),str)and re.fullmatch(r'[a-f0-9]{64}',value['fingerprint'])is not None)
    _require(type(value.get('ready'))is bool and value.get('createsConnections')is False)
    _require(type(value.get('onlineSlotsAvailable'))is int and 0<=value['onlineSlotsAvailable']<=10)
    _require(isinstance(value.get('items'),list)and len(value['items'])==plan['count'])
    for index,item in enumerate(value['items'],1):
        _require(isinstance(item,dict)and type(item.get('ordinal'))is int and item['ordinal']==index)
        _require(item.get('identity')==plan['prefix']+'-'+str(index).zfill(2))
        _require(all(item.get(key)==plan[key]for key in('modelRevisionId','targetRevisionId'))and type(item.get('available'))is bool)
    _require(value['ready']==all(item['available']for item in value['items']))
    return plan

@dataclass(frozen=True)
class OriginalCreation:
    body_json:str
    request_key:str
    count:int

@dataclass(frozen=True)
class FailedRetry:
    deployment_id:str
    revision:int
    failed_identities:tuple[str,...]
    created_station_ids:tuple[str,...]


def preview_deployment(lab:Client,plan:dict[str,Any])->dict[str,Any]:
    try:selected=_plan(plan)
    except LabError:raise LabError('VALIDATION_FAILED','Choose an exact active site/revision, saved model/target and 1–10 identities.')from None
    value=lab.call('fleetDeployments.preview',body=selected)
    _require(_preview(value)==selected)
    return value  # Advisory only. ready is neither authority nor a live connection.


def prepare_creation(preview:dict[str,Any],original_key:str)->OriginalCreation:
    plan=_preview(preview)
    if not preview['ready']:raise LabError('VALIDATION_FAILED','Inspect unavailable identities before preparing a separate submission.')
    if not isinstance(original_key,str)or not re.fullmatch(r'[A-Za-z0-9_.:-]{1,128}',original_key):raise LabError('VALIDATION_FAILED','Supply the original explicit request key.')
    return OriginalCreation(json.dumps({'plan':plan,'fingerprint':preview['fingerprint']},separators=(',',':')),original_key,plan['count'])


def submit_creation(lab:Client,original:OriginalCreation)->dict[str,Any]:
    # One explicit write. On uncertainty, retain this exact body/key; do not re-preview automatically.
    receipt=lab.call('fleetDeployments.create',body=json.loads(original.body_json),idempotency_key=original.request_key)
    _require(isinstance(receipt,dict)and _id(receipt.get('id'))and receipt.get('state')=='Queued'
             and type(receipt.get('revision'))is int and receipt['revision']==1
             and type(receipt.get('count'))is int and receipt['count']==original.count,
             'Creation receipt is unconfirmed; preserve the original body/key.')
    return receipt  # Retain ID/revision BEFORE a separate detail read can fail.


def _job(value):
    _require(isinstance(value,dict)and _id(value.get('id'))and value.get('state')in _STATES)
    _require(type(value.get('revision'))is int and 1<=value['revision']<=2147483647)
    plan=_plan(value.get('plan'));_require(isinstance(value.get('items'),list)and len(value['items'])==plan['count'])
    created=set()
    for index,item in enumerate(value['items'],1):
        _require(isinstance(item,dict)and type(item.get('ordinal'))is int and item['ordinal']==index
                 and item.get('identity')==plan['prefix']+'-'+str(index).zfill(2))
        state=item.get('state')
        if state=='Created':
            _require(_id(item.get('stationId'))and item.get('errorCode')is None and item['stationId']not in created);created.add(item['stationId'])
        elif state=='Failed':_require(item.get('stationId')is None and _id(item.get('errorCode')))
        else:_require(state in('Queued','Stopped')and item.get('stationId')is None and item.get('errorCode')is None)
    return value


def inspect_deployment(lab:Client,original_id:str,*,minimum_revision:int=1)->dict[str,Any]:
    if not _id(original_id)or type(minimum_revision)is not int or not 1<=minimum_revision<=2147483647:raise LabError('VALIDATION_FAILED','Use the original ID and acknowledged revision floor.')
    value=_job(lab.call('fleetDeployments.get',id=original_id))
    _require(value['id']==original_id and value['revision']>=minimum_revision)
    return value  # One current read, no polling. This floor only denies older observations.


def review_failed_retry(observed:dict[str,Any])->FailedRetry:
    job=_job(observed)
    if job['state']!='Partial'or job['revision']>2147483646:raise LabError('VALIDATION_FAILED','Read the current Partial deployment before reviewing failed items.')
    _require(all(item['state']in('Created','Failed')for item in job['items']))
    failed=tuple(item['identity']for item in job['items']if item['state']=='Failed')
    if not failed:raise LabError('VALIDATION_FAILED','There are no failed items to retry.')
    return FailedRetry(job['id'],job['revision'],failed,tuple(item['stationId']for item in job['items']if item['state']=='Created'))


def retry_failed(lab:Client,selected:FailedRetry)->dict[str,Any]:
    # Explicit one-shot invocation, NOT an automatic retry loop or a new deployment.
    # After any uncertain response, inspect the original ID before another action.
    receipt=lab.call('fleetDeployments.retry',id=selected.deployment_id,body={'revision':selected.revision})
    _require(isinstance(receipt,dict)and receipt.get('id')==selected.deployment_id and receipt.get('state')=='Queued'
             and type(receipt.get('revision'))is int and receipt['revision']==selected.revision+1,
             'Retry receipt is unconfirmed; refresh the original deployment before acting.')
    return receipt  # No invented idempotency key: the API precondition is the original revision.
