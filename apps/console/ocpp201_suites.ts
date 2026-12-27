import {SUITE201_FORMAT,suite201Input} from '../../packages/contracts/ocpp201_resources.js';
import type {Suite201Input} from '../../packages/contracts/ocpp201_resources.js';
import {OCPP201_INTERNAL_PROTOCOL as protocol,OCPP201_INTERNAL_BASELINE as baselineId,OCPP201_INTERNAL_PROFILE as profile} from '../../packages/contracts/ocpp201_runtime.js';
import {originalResourceScreen201,bindOriginalResource201,escapeOriginal201Html as e} from './ocpp201_models.js';
import type {Ocpp201AuthoringContext,Ocpp201AuthoringRequest,Ocpp201AuthoringBinding,OriginalResourceEditor201} from './ocpp201_models.js';

/** Original control example: aliases only, no normative bodies or wire identities. */
export function originalSuite201Example():Suite201Input{
 return {format:SUITE201_FORMAT,protocol,baselineId,profile,name:'Original local event workflow',description:'Owned virtual cable-first control flow with explicit registration, authorization, event and end assertions.',
  fixture:{format:'local-ocpp201-reference@1',profile,logicalEpoch:'2026-01-01T00:00:00.000Z',meterUnit:'Wh',initialEnergyWh:0,bootResponses:[{status:'Accepted',intervalSeconds:60}],identities:[{alias:'LAB_DRIVER',decision:'Accepted',validUntil:null,cacheExpiry:null,evseIds:[1]}]},
  steps:[
   {id:'connect',title:'Connect the owned peer',description:'Open the owned local connection; registration is observed separately.',kind:'connect'},
   {id:'boot',title:'Observe one boot result',description:'Perform the explicit registration exchange before ordinary station actions.',kind:'boot'},
   {id:'plug',title:'Connect the virtual EV',description:'Record the owned connector occupancy.',kind:'plug'},
   {id:'authorize',title:'Authorize the synthetic alias',description:'Use the authored LAB_DRIVER eligibility fixture.',kind:'authorize',alias:'LAB_DRIVER'},
   {id:'charging',title:'Begin simulated charging',description:'Observe the explicit charging transition after start conditions.',kind:'begin-charging'},
   {id:'advance',title:'Advance the logical schedule',description:'Advance five seconds of fixture time; wall deadlines are separate.',kind:'advance',value:5000},
   {id:'meter',title:'Record an absolute register',description:'Set the bounded whole-Wh virtual register to 123.',kind:'meter',value:123},
   {id:'stop',title:'Stop with the original alias',description:'End authorization through the original synthetic identity.',kind:'stop',alias:'LAB_DRIVER'}
  ],
  assertions:[
   {id:'registered',title:'Registration accepted',description:'Require actual Accepted registration after connection.',afterStep:1,subject:'registration',expected:'Accepted',required:true},
   {id:'charging-active',title:'Transaction is active',description:'Check local active transaction state independently of delivery.',afterStep:4,subject:'transaction-active',expected:true,required:true},
   {id:'register',title:'Register is 123 Wh',description:'Check the exact authored absolute register, not measured power.',afterStep:6,subject:'energy-wh',expected:123,required:true},
   {id:'ended',title:'Local transaction ended',description:'This local state check does not substitute for acknowledgment or cleanup evidence.',afterStep:7,subject:'transaction-active',expected:false,required:true},
   {id:'queue-empty',title:'No events remain queued',description:'Require the selected profile event delivery queue to be empty.',afterStep:7,subject:'queued-count',expected:0,required:true}
  ]};
}
const suiteEditor:OriginalResourceEditor201<Suite201Input>={
 kind:'suites',title:'OCPP 2.0.1 test suites',description:'Review and author separate immutable local control definitions with stable titled steps and required assertions.',resourceFormat:'local-ocpp201-suite-resource@1',listFormat:'local-ocpp201-suite-list@1',validate:true,
 initialDraft:()=>JSON.stringify(originalSuite201Example(),null,2),normalize:suite201Input,
 fields(ns){return `<div class="field"><label for="${ns}-definition">Original suite JSON · Title, description, fixture, steps and assertions</label><textarea id="${ns}-definition" data-suite-definition spellcheck="false" aria-describedby="${ns}-definition-hint" style="min-height:360px" required></textarea><p class="hint" id="${ns}-definition-hint">Use ${e(SUITE201_FORMAT)} with explicit selected protocol/baseline/profile. Editor limit 16 KiB to check/save (the API body limit is 64 KiB), 32 steps and 32 required stable assertions; each step/assertion has its own title and description. Assertion afterStep is a zero-based step index (0 is the first step). Fixture bound: 64 synthetic aliases, 256 generated events, whole registers 0–1,000,000,000 Wh and total logical advance at most 1,000,000 ms. Local semantic/lifecycle admission checks still apply.</p></div><details><summary>Original format example and scope</summary><p>Connect → boot → plug → authorize → begin charging → advance logical time → meter → stop. This is an original control example, not an executed result. It is not a translated 1.6 graph. Aliases identify synthetic fixtures; never enter wire tokens, account identifiers or private reconstruction material.</p><pre tabindex="0" role="region" aria-label="Original local 2.0.1 suite control example">${e(JSON.stringify(originalSuite201Example(),null,2))}</pre></details><p class="hint">The local typed definition check makes no server request, saves nothing and dispatches no protocol action. Server source, authority and lifecycle admission checks remain separate. Logical scheduling differs from monotonic transport deadlines. Offline authorization, local cache/list operations, physical/external targets and arbitrary scripts are unavailable.</p>`;},
 readDraft(host){return host.querySelector<HTMLTextAreaElement>('[data-suite-definition]')!.value;},
 fillDraft(host,draft){host.querySelector<HTMLTextAreaElement>('[data-suite-definition]')!.value=draft;},
 parseDraft(draft){if(new TextEncoder().encode(draft).byteLength>16384)throw new Error('Keep the original suite JSON within 16 KiB.');return suite201Input(JSON.parse(draft));},
 focusDraft(host){host.querySelector<HTMLTextAreaElement>('[data-suite-definition]')?.focus();}
};
export const ocpp201SuitesScreen=(context:Ocpp201AuthoringContext):string=>originalResourceScreen201(context,suiteEditor);
export const bindOcpp201Suites=(root:HTMLElement,context:Ocpp201AuthoringContext,request:Ocpp201AuthoringRequest):Ocpp201AuthoringBinding=>bindOriginalResource201(root,context,request,suiteEditor);
