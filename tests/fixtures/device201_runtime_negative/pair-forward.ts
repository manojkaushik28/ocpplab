/** Actual pair and original installed runtime callback, with safe ephemeral observation counters only. */
import {openDevicePair as original,type OpenDevicePair} from '../../../apps/api/device201/owned-pair';
import type {Ocpp201WireObservation} from '../../../packages/contracts/ocpp201_runtime';
export const observations:{role:string;direction:string;stage:string;reason:string|null;type:number|null}[]=[];
export async function openDevicePair(input:OpenDevicePair){const forward=(hooks:OpenDevicePair['stationHooks'])=>({...hooks,observe:async(o:Ocpp201WireObservation)=>{observations.push({role:o.role,direction:o.direction,stage:o.stage,reason:o.reason,type:o.frame?.[0]??null});return hooks.observe!(o);}});return original({...input,stationHooks:forward(input.stationHooks),csmsHooks:forward(input.csmsHooks)});}
