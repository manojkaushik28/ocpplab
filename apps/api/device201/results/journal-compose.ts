/** Deterministic PRIVATE-to-public projection only. The caller owns original
 * retained locks, current exact journal authority, actual evaluatedAt and tails.
 * No clock, IO, loader, permission callback or new private evidence shape. */
import type {NormalizedEvidence} from './normalized-evidence';
import {projectDeviceJournalFrames} from './journal-frames';
import {parseDevice201Result,DEVICE201_RESULT_PROFILE,DEVICE201_RESULT_BASELINE,type Device201FinishedResult} from '../../../../packages/contracts/ocpp201_device_results';
import {parseDevice201Journal,DEVICE201_JOURNAL_FORMAT,type Device201JournalResource} from '../../../../packages/contracts/ocpp201_device_journal';
export type Device201JournalComposition=Readonly<{kind:'ProjectedJournal';document:Device201JournalResource}>|Readonly<{kind:'Unavailable';reason:'JOURNAL_PROJECTION_UNAVAILABLE'|'JOURNAL_PROJECTION_LIMIT'}>;
const INVALID=Symbol('journal projection invalid'),LIMIT=Symbol('journal projection limit');
function fields(input:unknown,keys:readonly string[],privateSymbols=false):Record<string,any>{
 if(!input||typeof input!=='object'||Array.isArray(input))throw INVALID;const proto=Object.getPrototypeOf(input);if(proto!==Object.prototype&&proto!==null)throw INVALID;
 const own=Reflect.ownKeys(input),strings=own.filter(k=>typeof k==='string');if(strings.length!==keys.length||strings.some(k=>!keys.includes(k as string))||!privateSymbols&&own.length!==strings.length)throw INVALID;
 const out:Record<string,any>=Object.create(null);for(const k of keys){const d=Object.getOwnPropertyDescriptor(input,k);if(!d||!Object.hasOwn(d,'value')||!d.enumerable)throw INVALID;out[k]=d.value;}return out;
}
export function composeDevice201Journal(input:Readonly<{evaluatedAt:string;result:Device201FinishedResult;evidence:NormalizedEvidence}>):Device201JournalComposition{
 try{
  const args=fields(input,['evaluatedAt','result','evidence']);const e=fields(args.evidence,['kind','format','context','sourceFingerprint','inventoryFingerprint','inventoryCount','coverage','frames','diagnostics','cases','transactions','cleanup'],true);
  if(e.kind!=='VerifiedSubset'||e.format!=='private-device201-normalized-evidence@1')throw INVALID;
  const context=fields(e.context,['workspaceId','environmentId','runId','stationId']),t=fields(e.transactions,['coverage','provenStateCuts','cores','attempts','energyMeaning']);
  const result=parseDevice201Result(args.result);if(result.status!=='Finished')throw INVALID;
  const frames=projectDeviceJournalFrames(e.frames);if(frames.kind==='Unavailable'){if(frames.reason==='JOURNAL_FRAMES_LIMIT')throw LIMIT;throw INVALID;}
  const document=parseDevice201Journal({format:DEVICE201_JOURNAL_FORMAT,profile:DEVICE201_RESULT_PROFILE,baselineId:DEVICE201_RESULT_BASELINE,protocolQualification:'InternalNineActionDeviceSubset',scope:{workspaceId:context.workspaceId,environmentId:context.environmentId,runId:context.runId},evaluatedAt:args.evaluatedAt,proof:{kind:'TerminalWholeInventory',sourceFingerprint:e.sourceFingerprint,inventoryFingerprint:e.inventoryFingerprint,sourceCount:e.inventoryCount},coverage:e.coverage,result,frames,transactions:{...t,ordering:'OriginalCoreSequenceThenOrdinalAndGroupedPhasesNotWallChronology'},cases:e.cases,diagnostics:e.diagnostics,cleanup:e.cleanup});
  return Object.freeze({kind:'ProjectedJournal',document});
 }catch(error){return Object.freeze({kind:'Unavailable',reason:error===LIMIT?'JOURNAL_PROJECTION_LIMIT':'JOURNAL_PROJECTION_UNAVAILABLE'});}
}
