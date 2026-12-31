"""Closed failure-only log parser. Never returns raw lines or arbitrary values."""
import json
import os
import stat
from pathlib import Path

PREFIX = 'EVLAB_BOOT_COHORT '
PHASES = ['PeerAwait', 'PeerCompleted', 'ReplyGuardWait1', 'ReplyGuardResumed1',
          'ResponseSourceProof', 'ResponseSourceProven', 'ReplyGuardWait2', 'ReplyGuardResumed2', 'Completed']
FIELDS = {'format', 'selection', 'validity', 'terminal', 'failureLocation', 'peerCompleted', 'events',
          'ignoredCalls', 'ignoredBootCalls', 'maximumEvents', 'maximumCohorts', 'elapsed'}
LOCATIONS = {'BeforePeerCompletion', 'AfterPeerCompletionAwaitingReplyGuard', 'AfterPeerCompletionOther', 'NotEstablished'}


def snapshot(value):
    if type(value) is not dict or set(value) != FIELDS:
        return None
    if value['format'] != 'local-device-boot-peer-guard-observation@1' or value['selection'] not in ['NeverSelected', 'FirstBootPeerAwait']:
        return None
    if value['validity'] not in ['Valid', 'Unavailable'] or value['terminal'] not in ['NotRun', 'Incomplete', 'UnwindObserved', 'Completed']:
        return None
    if type(value['failureLocation']) is not str or value['failureLocation'] not in LOCATIONS or type(value['peerCompleted']) is not bool:
        return None
    for name in ['ignoredCalls', 'ignoredBootCalls']:
        if type(value[name]) is not int or not 0 <= value[name] <= 65535:
            return None
    if value['ignoredBootCalls'] > value['ignoredCalls'] or type(value['maximumEvents']) is not int or value['maximumEvents'] != 16 or type(value['maximumCohorts']) is not int or value['maximumCohorts'] != 1:
        return None
    events = value['events']
    if type(events) is not list or len(events) > 16 or events != PHASES[:len(events)] or value['peerCompleted'] != ('PeerCompleted' in events):
        return None
    if value['elapsed'] != {'kind': 'Unavailable', 'reason': 'NoPairedExistingClockSamples'}:
        return None
    location, terminal = value['failureLocation'], value['terminal']
    if value['selection'] == 'NeverSelected':
        if events or terminal != 'NotRun' or location != 'NotEstablished':
            return None
    elif not events or terminal == 'NotRun':
        return None
    if terminal == 'Completed' and (events != PHASES or location != 'NotEstablished'):
        return None
    if (terminal == 'Incomplete' or value['validity'] == 'Unavailable') and location != 'NotEstablished':
        return None
    if terminal == 'UnwindObserved' and value['validity'] == 'Valid':
        expected = 'BeforePeerCompletion' if events[-1] == 'PeerAwait' else 'AfterPeerCompletionAwaitingReplyGuard' if events[-1] in ['ReplyGuardWait1', 'ReplyGuardWait2'] else 'AfterPeerCompletionOther'
        if events[-1] == 'Completed' or location != expected:
            return None
    return {**value, 'events': list(events), 'elapsed': dict(value['elapsed'])}


def extract(text):
    if type(text) is not str or len(text.encode('utf8')) > 1048576:
        return {'kind': 'Unavailable', 'code': 'BOOT_LOG_BOUND', 'records': []}
    records, invalid = [], 0
    for line in text.splitlines():
        if not line.startswith(PREFIX):
            continue
        if len(line.encode('utf8')) > 4096 or not line.isascii():
            invalid += 1
            continue
        try:
            value = json.loads(line[len(PREFIX):])
            closed = (type(value) is dict and set(value) == {'format', 'trigger', 'correlation', 'observation'}
                      and value['format'] == 'local-device-boot-failure-export@1'
                      and value['trigger'] == 'OriginalRuntimeBootTimeout'
                      and value['correlation'] == 'OneOwnedWorkflowRequired')
            observation = snapshot(value['observation']) if closed else None
        except (ValueError, TypeError, KeyError):
            observation = None
        if observation is None:
            invalid += 1
        else:
            records.append({'format': 'local-device-boot-failure-export@1', 'trigger': 'OriginalRuntimeBootTimeout',
                            'correlation': 'OneOwnedWorkflowRequired', 'observation': observation})
        if len(records) > 1 or invalid > 64:
            return {'kind': 'Unavailable', 'code': 'BOOT_MARKER_CARDINALITY', 'records': [], 'invalidMarkers': invalid}
    return {'kind': 'ClosedBootObservation' if records and invalid == 0 else 'NoObservation' if not records and invalid == 0 else 'Unavailable',
            'records': records, 'invalidMarkers': invalid, 'rawLinesExcluded': True}


def read_owned(path, round_dir):
    path, round_dir = Path(path).absolute(), Path(round_dir).absolute()
    try:
        if (path != round_dir / 'main-private.log' or round_dir.parent.name != 'native-integrated-read-boot-v8'
                or not round_dir.name.startswith('round-') or round_dir.resolve() != round_dir
                or round_dir.is_symlink() or path.resolve() != path or path.is_symlink()):
            return {'kind': 'Unavailable', 'code': 'OWN_BOOT_LOG_REQUIRED', 'records': []}
        metadata = path.stat()
        if (not stat.S_ISREG(metadata.st_mode) or metadata.st_uid != os.getuid() or metadata.st_nlink != 1
                or stat.S_IMODE(metadata.st_mode) != 0o600 or metadata.st_size > 1048576):
            return {'kind': 'Unavailable', 'code': 'PRIVATE_BOOT_LOG_REQUIRED', 'records': []}
        return extract(path.read_text(encoding='utf8'))
    except (OSError, UnicodeError):
        return {'kind': 'Unavailable', 'code': 'BOOT_LOG_UNREADABLE', 'records': []}


def classify(export, startup, admissions):
    result = {'classification': 'NotEstablished', 'functionalOutcomeIndependent': True, 'elapsed': 'Unavailable'}
    if (type(admissions) is not int or admissions != 1 or type(export) is not dict
            or export.get('kind') != 'ClosedBootObservation' or export.get('invalidMarkers') != 0
            or len(export.get('records', [])) != 1 or type(startup) is not dict
            or startup.get('kind') != 'ClosedMarkers' or startup.get('invalidMarkers') != 0
            or startup.get('markers') != [{'phase': 'RuntimeBoot', 'fault': 'RuntimeMessageTimeout'}]):
        return result
    observation = snapshot(export['records'][0]['observation'])
    if (observation is None or observation['selection'] != 'FirstBootPeerAwait' or observation['validity'] != 'Valid'
            or observation['terminal'] != 'UnwindObserved' or observation['ignoredBootCalls'] != 0):
        return result
    return {**result, 'classification': 'Timeout' + observation['failureLocation'], 'cohortPhase': observation['events'][-1],
            'oneOwnedWorkflowAdmission': True, 'oneOriginalBootTimeoutMarker': True, 'zeroUnselectedBootCalls': True}
