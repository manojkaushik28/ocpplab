import {authorizationSelection,type AuthorizationSelection} from './authorization_catalog';
import {ciTrigger,type CiTrigger} from './triggers';
import type {WorkflowGraph} from './workflow';
import {CASE_CATALOG_REVISION,originalCase,type CatalogSelection} from './case_catalog';
import {normalizeSuite,resolveSuiteTemplate,assertionInput,suiteError,PRIMARY_ACTION,type TypedAssertion,type Parameters,type SuiteCase,type ParameterRef} from './suite_authoring';
import {REFERENCE_ERRORS} from './reference';
import { ControlError, requireObject } from './local';
import {referenceInput,type ReferenceProfile} from './reference';

export type Step = { kind: 'connect' | 'reconnect' | 'plug' | 'unplug' | 'heartbeat' | 'authorize' | 'local-start' | 'meter' | 'local-stop' | 'assert-energy' | 'wait' | 'assert' | 'test-cache-reset'; value?: number; expect?: string;expectError?:string;assertion?:TypedAssertion };
export type ResolvedSuite = { name: string; steps: Step[]; reference: ReferenceProfile;formatRevision?:string };
export type SuiteInput=Omit<ResolvedSuite,'steps'> & {steps:(Omit<Step,'value'|'assertion'> & {value?:number|ParameterRef;assertion?:any})[];formatRevision?:string;parameters?:Parameters;cases?:SuiteCase[];workflow?:WorkflowGraph;tags?:string[];templateId?:string};
export const suiteInput=(input:unknown):SuiteInput=>normalizeSuite(input,resolvedSuiteInput);
export const resolveSuite=(suite:SuiteInput,inputs?:unknown,caseId?:unknown)=>resolveSuiteTemplate(suite,inputs,caseId,resolvedSuiteInput);
export function resolvedSuiteInput(input: unknown): ResolvedSuite {
  const value = requireObject(input);
  if (Object.keys(value).some(key => !['name', 'steps', 'reference','formatRevision'].includes(key)) ||
      typeof value.name !== 'string' || value.name.trim().length < 1 || value.name.length > 100 ||
      !Array.isArray(value.steps) || value.steps.length < 1 || value.steps.length > 32) {
    throw new ControlError(400, 'VALIDATION_FAILED', 'Use a name and 1–32 bounded workflow steps.');
  }
  const v4=value.formatRevision==='local-suite@4';if(value.formatRevision!==undefined && !v4)throw new ControlError(400,'VALIDATION_FAILED','Use the selected resolved suite format.');
  const profile = value.reference === undefined ? {} : requireObject(value.reference);
  const normalized=referenceInput(profile);
  // Preserve canonical legacy request bodies for their original idempotency keys.
  const reference=Object.keys(profile).some(k=>['revision','clock','rules'].includes(k))?normalized:{bootStatus:normalized.bootStatus,authorizeStatus:normalized.authorizeStatus};
  const explicitPlug=value.steps.some((s:any)=>s && ['plug','unplug'].includes(s.kind));
  let plugged=false;
  let connected = false, authorized = false, charging = false, stopped = false;
  let registrationExpected = true;
  let workflowEnded = false;
  let meters = 0, metered = false;
  const steps: Step[] = [];
  for (const raw of value.steps) {
    const step = requireObject(raw);
    if (Object.keys(step).some(key => !['kind', 'value', 'expect','expectError','assertion'].includes(key)) || typeof step.kind !== 'string') {
      throw new ControlError(400, 'VALIDATION_FAILED', 'Unknown workflow step fields.');
    }
    const fail = () => suiteError('steps['+steps.length+']',`Invalid order/value at step ${steps.length+1}. Use the selected local action and a valid preceding state.`);
    const numeric = ['meter', 'assert-energy','wait'].includes(step.kind);
    const optionalStart=step.kind==='local-start' && step.value!==undefined;
    if (numeric || optionalStart ? !Number.isInteger(step.value) || Number(step.value) < 0 || Number(step.value) > 1000000 : step.value !== undefined) fail();
    if (step.expect !== undefined && (typeof step.expect !== 'string' ||
      !(['connect','reconnect'].includes(step.kind) ? ['Accepted', 'Pending', 'Rejected'] :
        step.kind === 'authorize' ? ['Accepted', 'Invalid', 'Blocked',...(v4?['Expired']:[])] : v4 && step.kind==='local-start'?['Accepted','Invalid','Blocked','Expired','ConcurrentTx']:[]).includes(step.expect))) fail();
    if (((connected && !registrationExpected) || workflowEnded) && step.kind!=='assert') fail();
    if(step.kind!=='assert' && step.assertion!==undefined)fail();
    if(step.expectError!==undefined && (!['heartbeat','authorize','plug','unplug','local-start','meter','local-stop'].includes(step.kind) || !REFERENCE_ERRORS.includes(String(step.expectError)) || step.expect!==undefined))fail();
    let assertion:TypedAssertion|undefined;
    switch (step.kind) {
      case 'connect': if (connected || steps.length) fail(); connected = true; registrationExpected = !step.expect || step.expect === 'Accepted'; break;
      case 'reconnect': if(!connected || authorized || charging || stopped)fail();registrationExpected=!step.expect || step.expect==='Accepted';break;
      case 'wait': if(!connected || Number(step.value)>30000) fail(); break;
      case 'plug': if(!connected || plugged || charging || stopped)fail();plugged=true;break;
      case 'unplug': if(!connected || !plugged || charging)fail();plugged=false;break;
      case 'heartbeat': if (!connected) fail(); break;
      case 'authorize': if (!connected || charging || authorized && !v4 || stopped) fail(); authorized = !step.expect || step.expect === 'Accepted'; break;
      case 'local-start': if (!authorized || stopped || explicitPlug && !plugged || charging && !(v4 && step.expect==='ConcurrentTx') || !charging && step.expect==='ConcurrentTx') fail(); if(!step.expect || step.expect==='Accepted'){charging=true;plugged=true;meters=step.value===undefined?0:Number(step.value);}break;
      case 'test-cache-reset': if(!v4 || !connected || charging || stopped || step.expect!==undefined || step.expectError!==undefined)fail();break;
      case 'meter': if (!charging || Number(step.value) < meters) fail(); meters = Number(step.value); metered = true; break;
      case 'local-stop': if (!charging || stopped) fail(); charging = false; stopped = true;if(!explicitPlug)plugged=false;break;
      case 'assert-energy': if (!connected || !metered) fail(); break;
      case 'assert': if(!connected || step.value!==undefined || step.expect!==undefined || step.expectError!==undefined)fail();assertion=assertionInput(step.assertion,steps,'steps['+steps.length+'].assertion');break;
      default: fail();
    }
    if(step.expectError!==undefined)workflowEnded=true;
    if ((['connect','reconnect','authorize'].includes(step.kind) || v4 && step.kind==='local-start') && step.expect && step.expect !== 'Accepted') workflowEnded = true;
    steps.push({kind:step.kind as Step['kind'],...(numeric || optionalStart?{value:Number(step.value)}:{}),...(step.expect?{expect:String(step.expect)}:{}),...(step.expectError?{expectError:String(step.expectError)}:{}),...(assertion?{assertion}:{})});
  }
  if(steps.filter(s=>s.kind==='wait').reduce((total,s)=>total+(s.value || 0),0)+normalized.rules.reduce((total,r)=>total+(r.delayMs || 0),0)>240000)throw new ControlError(400,'VALIDATION_FAILED','Total authored waits exceed the local run budget.');
  // Cleanup is mandatory even when an authored suite ends while charging.
  if (!connected) throw new ControlError(400, 'VALIDATION_FAILED', 'A suite must begin with connect.');
  return { name: value.name.trim(), steps, reference,...(v4?{formatRevision:'local-suite@4'}:{}) };
}

export type RunInput = { stationId: string; suiteRevisionId: string; seed: number;inputs?:Record<string,number>;caseId?:string;caseSelection?:'none';trigger?:CiTrigger;catalogCase?:CatalogSelection;authorizationSelection?:AuthorizationSelection };
export function runInput(input: unknown): RunInput {
  const value = requireObject(input);
  if (Object.keys(value).some(key => !['stationId', 'suiteRevisionId', 'seed','inputs','caseId','caseSelection','trigger','catalogCase','authorizationSelection'].includes(key)) ||
      typeof value.stationId !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(value.stationId) ||
      typeof value.suiteRevisionId !== 'string' || !/^[A-Za-z0-9@_.-]{1,128}$/.test(value.suiteRevisionId) ||
      !Number.isInteger(value.seed) || Number(value.seed) < 0 || Number(value.seed) > 2147483647) {
    throw new ControlError(400, 'VALIDATION_FAILED', 'Select a saved station, suite revision and integer seed.');
  }
  if(value.caseSelection!==undefined && (value.caseSelection!=='none' || value.caseId!==undefined || value.inputs!==undefined))suiteError('caseSelection','Use explicit none without a case ID or input overrides.');
  if(value.caseId!==undefined && (typeof value.caseId!=='string' || !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(value.caseId)))suiteError('caseId','Use one declared bounded case ID.');
  if(value.inputs!==undefined){const inputs=requireObject(value.inputs);if(Object.keys(inputs).length>8 || Object.entries(inputs).some(([k,v])=>!/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(k) || !Number.isInteger(v) || Number(v)<0 || Number(v)>1000000))suiteError('inputs','Use at most eight bounded named integer inputs.');}
  let catalogCase:CatalogSelection|undefined;
  if(value.catalogCase!==undefined){const selected=requireObject(value.catalogCase);if(Object.keys(selected).length!==2 || selected.catalogRevision!==CASE_CATALOG_REVISION || typeof selected.caseId!=='string' || !originalCase(selected.caseId))suiteError('catalogCase','Select an exact available original catalog revision and case ID.');catalogCase={catalogRevision:CASE_CATALOG_REVISION,caseId:String(selected.caseId)};}
  return { stationId: value.stationId, suiteRevisionId: value.suiteRevisionId, seed: Number(value.seed),...(value.inputs===undefined?{}:{inputs:Object.fromEntries(Object.keys(value.inputs as Record<string,number>).sort().map(k=>[k,Number((value.inputs as Record<string,number>)[k])]))}),...(value.caseId===undefined?{}:{caseId:String(value.caseId)}),...(value.caseSelection===undefined?{}:{caseSelection:'none' as const}),...(value.trigger===undefined?{}:{trigger:ciTrigger(value.trigger)}),...(catalogCase?{catalogCase}:{}),...(value.authorizationSelection===undefined?{}:{authorizationSelection:authorizationSelection(value.authorizationSelection)}) };
}
