/** Original offline logical model. No protocol commands, sockets or measurements. */
export const ENERGY_PLAN_REVISION='local-ev-energy-plan@1';
export const ENERGY_ENGINE_REVISION='local-integer-energy@1';
export const ENERGY_BOUNDS=Object.freeze({inputBytes:65536,connectors:10,vehicles:10,curveSegments:8,logicalSeconds:86400,intervals:2048,powerW:1000000,capacityWh:1000000});
export type ChargingCurveSegment=Readonly<{fromBasisPoints:number;limitW:number}>;
export type EnergyConnector=Readonly<{id:string;limitW:number}>;
export type EnergyVehicle=Readonly<{id:string;connectorId:string;arrivalSeconds:number;arrivalSpreadSeconds:number;departureSeconds:number;capacityWh:number;initialWh:number;targetWh:number;maxPowerW:number;curve:readonly ChargingCurveSegment[]}>;
export type EnergyPlan=Readonly<{format:typeof ENERGY_PLAN_REVISION;flow:'ChargeOnly';seed:number;durationSeconds:number;stepSeconds:number;siteLimitW:number;connectors:readonly EnergyConnector[];vehicles:readonly EnergyVehicle[]}>;
export type VehiclePhase='Away'|'Waiting'|'Charging'|'PowerLimited'|'Complete'|'Departed';
export type EnergyVehicleSample=Readonly<{id:string;phase:VehiclePhase;requestedW:number;allocatedW:number;deliveredWs:number;endEnergyWs:number;endSoCBasisPoints:number}>;
export type EnergyInterval=Readonly<{startSeconds:number;endSeconds:number;requestedW:number;allocatedW:number;deliveredWs:number;unusedSiteCapacityWs:number;vehicles:readonly EnergyVehicleSample[]}>;
export type EnergyVehicleOutcome=Readonly<{id:string;connectorId:string;arrivalSeconds:number;departureSeconds:number;initialEnergyWs:number;endEnergyWs:number;deliveredWs:number;unmetWs:number;targetMet:boolean}>;
export type EnergySimulationResult=Readonly<{format:'local-ev-energy-result@1';engineRevision:typeof ENERGY_ENGINE_REVISION;clock:'LogicalSeconds';powerUnit:'W';energyUnit:'WattSeconds';source:'OfflineLogicalSimulation';measuredPowerW:null;protocolDispatch:false;status:'Empty'|'Simulated';seed:number;durationSeconds:number;siteLimitW:number;totalDeliveredWs:number;unmetWs:number;intervals:readonly EnergyInterval[];vehicles:readonly EnergyVehicleOutcome[]}>;
const messages={INPUT_INVALID:'Use the closed local energy-plan format.',INPUT_BOUND:'The plan exceeds the bounded local input or computation size.',UNIT_RANGE:'Use bounded whole numbers with the declared units.',REFERENCE_INVALID:'Choose an original connector and unique bounded identifiers.',CURVE_INVALID:'Use ascending curve thresholds starting at zero with exactly representable watt-second boundaries.',WINDOW_INVALID:'Arrival, spread and departure must fit the selected logical horizon.'};
export class EnergyPlanError extends Error{constructor(public readonly code:keyof typeof messages,public readonly field:string){super(messages[code]);}}
function fail(code:keyof typeof messages,field:string):never{throw new EnergyPlanError(code,field);}
function object(raw:unknown,keys:readonly string[],field:string):Record<string,unknown>{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![null,Object.prototype].includes(Object.getPrototypeOf(raw)))return fail('INPUT_INVALID',field);
 const descriptors=Object.getOwnPropertyDescriptors(raw),names=Reflect.ownKeys(descriptors);
 if(names.length!==keys.length||names.some(k=>typeof k!=='string'||!keys.includes(k)))return fail('INPUT_INVALID',field);
 const copy:Record<string,unknown>={};for(const k of keys){const d=descriptors[k];if(!d||!('value'in d)||!d.enumerable)return fail('INPUT_INVALID',field+'.'+k);copy[k]=d.value;}return copy;
}
function array(raw:unknown,max:number,field:string):unknown[]{
 if(!Array.isArray(raw)||raw.length>max)return fail('INPUT_BOUND',field);
 if(Reflect.ownKeys(raw).length!==raw.length+1)return fail('INPUT_INVALID',field);
 const out=[];for(let i=0;i<raw.length;i++){const d=Object.getOwnPropertyDescriptor(raw,String(i));if(!d||!('value'in d)||!d.enumerable)return fail('INPUT_INVALID',field);out.push(d.value);}return out;
}
function integer(raw:unknown,min:number,max:number,field:string):number{if(typeof raw!=='number'||!Number.isSafeInteger(raw)||raw<min||raw>max)return fail('UNIT_RANGE',field);return raw;}
function id(raw:unknown,field:string):string{if(typeof raw!=='string'||! /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(raw)||raw.endsWith('\n'))return fail('REFERENCE_INVALID',field);return raw;}
const order=(a:{id:string},b:{id:string})=>a.id<b.id?-1:a.id>b.id?1:0;
function parse(raw:unknown):EnergyPlan{
 const v=object(raw,['format','flow','seed','durationSeconds','stepSeconds','siteLimitW','connectors','vehicles'],'plan');
 if(v.format!==ENERGY_PLAN_REVISION||v.flow!=='ChargeOnly')return fail('INPUT_INVALID','plan.format');
 const seed=integer(v.seed,0,4294967295,'seed'),durationSeconds=integer(v.durationSeconds,1,ENERGY_BOUNDS.logicalSeconds,'durationSeconds'),stepSeconds=integer(v.stepSeconds,1,durationSeconds,'stepSeconds'),siteLimitW=integer(v.siteLimitW,1,ENERGY_BOUNDS.powerW,'siteLimitW');
 const connectors=array(v.connectors,ENERGY_BOUNDS.connectors,'connectors').map((raw,n)=>{const c=object(raw,['id','limitW'],'connectors['+n+']');return Object.freeze({id:id(c.id,'connectors['+n+'].id'),limitW:integer(c.limitW,1,ENERGY_BOUNDS.powerW,'connectors['+n+'].limitW')});}).sort(order);
 const connectorIds=new Set(connectors.map(c=>c.id));if(connectorIds.size!==connectors.length)return fail('REFERENCE_INVALID','connectors');
 const vehicles=array(v.vehicles,ENERGY_BOUNDS.vehicles,'vehicles').map((raw,n)=>{
  const field='vehicles['+n+']',e=object(raw,['id','connectorId','arrivalSeconds','arrivalSpreadSeconds','departureSeconds','capacityWh','initialWh','targetWh','maxPowerW','curve'],field);
  const vehicleId=id(e.id,field+'.id'),connectorId=id(e.connectorId,field+'.connectorId');if(!connectorIds.has(connectorId))return fail('REFERENCE_INVALID',field+'.connectorId');
  const arrivalSeconds=integer(e.arrivalSeconds,0,durationSeconds-1,field+'.arrivalSeconds'),arrivalSpreadSeconds=integer(e.arrivalSpreadSeconds,0,durationSeconds-1,field+'.arrivalSpreadSeconds'),departureSeconds=integer(e.departureSeconds,1,durationSeconds,field+'.departureSeconds');if(arrivalSeconds+arrivalSpreadSeconds>=departureSeconds)return fail('WINDOW_INVALID',field);
  const capacityWh=integer(e.capacityWh,1,ENERGY_BOUNDS.capacityWh,field+'.capacityWh'),initialWh=integer(e.initialWh,0,capacityWh,field+'.initialWh'),targetWh=integer(e.targetWh,initialWh,capacityWh,field+'.targetWh'),maxPowerW=integer(e.maxPowerW,1,ENERGY_BOUNDS.powerW,field+'.maxPowerW');
  const curve=array(e.curve,ENERGY_BOUNDS.curveSegments,field+'.curve').map((raw,j)=>{const c=object(raw,['fromBasisPoints','limitW'],field+'.curve['+j+']');const fromBasisPoints=integer(c.fromBasisPoints,0,9999,field+'.curve['+j+'].fromBasisPoints'),limitW=integer(c.limitW,1,ENERGY_BOUNDS.powerW,field+'.curve['+j+'].limitW');if(capacityWh*3600*fromBasisPoints%10000!==0)return fail('CURVE_INVALID',field+'.curve['+j+']');return Object.freeze({fromBasisPoints,limitW});});
  if(!curve.length||curve[0].fromBasisPoints!==0||curve.some((c,j)=>j>0&&c.fromBasisPoints<=curve[j-1].fromBasisPoints))return fail('CURVE_INVALID',field+'.curve');
  return Object.freeze({id:vehicleId,connectorId,arrivalSeconds,arrivalSpreadSeconds,departureSeconds,capacityWh,initialWh,targetWh,maxPowerW,curve:Object.freeze(curve)});
 }).sort(order);
 if(new Set(vehicles.map(e=>e.id)).size!==vehicles.length)return fail('REFERENCE_INVALID','vehicles');
 // Each vehicle has at most two integer-time cuts per curve/target boundary,
 // plus its arrival/departure. No result truncation is allowed.
 const bound=Math.ceil(durationSeconds/stepSeconds)+vehicles.reduce((n,e)=>n+2*(e.curve.length+1)+2,0);
 if(bound>ENERGY_BOUNDS.intervals)return fail('INPUT_BOUND','stepSeconds');
 return Object.freeze({format:ENERGY_PLAN_REVISION,flow:'ChargeOnly',seed,durationSeconds,stepSeconds,siteLimitW,connectors:Object.freeze(connectors),vehicles:Object.freeze(vehicles)});
}
export function parseEnergyPlan(raw:unknown):EnergyPlan{
 try{
  if(typeof raw==='string'){if(new TextEncoder().encode(raw).byteLength>ENERGY_BOUNDS.inputBytes)return fail('INPUT_BOUND','plan');raw=JSON.parse(raw);}
  const result=parse(raw);if(new TextEncoder().encode(JSON.stringify(result)).byteLength>ENERGY_BOUNDS.inputBytes)return fail('INPUT_BOUND','plan');return result;
 }catch(error){if(error instanceof EnergyPlanError)throw error;throw new EnergyPlanError('INPUT_INVALID','plan');}
}
function random(seed:number):()=>number{let state=seed>>>0;return()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state;};}
/** Integer max-min sharing; stable seeded tie order receives any one-watt remainder. */
function share(demand:readonly number[],limit:number):number[]{
 const out=demand.map(()=>0);let open=demand.map((_,i)=>i),left=limit;
 while(open.length&&left){const equal=Math.floor(left/open.length),capped=open.filter(i=>demand[i]<=equal);if(capped.length){for(const i of capped){out[i]=demand[i];left-=out[i];}open=open.filter(i=>!capped.includes(i));}else{for(const i of open)out[i]=equal;left-=equal*open.length;for(const i of open){if(!left)break;out[i]++;left--;}break;}}
 return out;
}
export function simulateEnergyPlan(raw:unknown):EnergySimulationResult{
 const plan=parseEnergyPlan(raw),draw=random(plan.seed),connectors=new Map(plan.connectors.map(c=>[c.id,c]));
 const state=plan.vehicles.map(e=>({e,arrival:e.arrivalSeconds+draw()%(e.arrivalSpreadSeconds+1),priority:draw(),energy:e.initialWh*3600,delivered:0}));
 const result=(intervals:readonly EnergyInterval[]):EnergySimulationResult=>Object.freeze({format:'local-ev-energy-result@1',engineRevision:ENERGY_ENGINE_REVISION,clock:'LogicalSeconds',powerUnit:'W',energyUnit:'WattSeconds',source:'OfflineLogicalSimulation',measuredPowerW:null,protocolDispatch:false,status:state.length?'Simulated':'Empty',seed:plan.seed,durationSeconds:plan.durationSeconds,siteLimitW:plan.siteLimitW,totalDeliveredWs:state.reduce((n,s)=>n+s.delivered,0),unmetWs:state.reduce((n,s)=>n+s.e.targetWh*3600-s.energy,0),intervals:Object.freeze(intervals),vehicles:Object.freeze(state.map(s=>Object.freeze({id:s.e.id,connectorId:s.e.connectorId,arrivalSeconds:s.arrival,departureSeconds:s.e.departureSeconds,initialEnergyWs:s.e.initialWh*3600,endEnergyWs:s.energy,deliveredWs:s.delivered,unmetWs:s.e.targetWh*3600-s.energy,targetMet:s.energy===s.e.targetWh*3600})))});
 if(!state.length)return result([]);
 const timeline:EnergyInterval[]=[];let time=0;
 while(time<plan.durationSeconds){
  if(timeline.length>=ENERGY_BOUNDS.intervals)throw new EnergyPlanError('INPUT_BOUND','timeline');
  const eligible=state.filter(s=>s.arrival<=time&&time<s.e.departureSeconds&&s.energy<s.e.targetWh*3600).sort((a,b)=>a.arrival-b.arrival||a.priority-b.priority||order(a.e,b.e)),active:typeof state=[];const occupied=new Set<string>();
  for(const s of eligible)if(!occupied.has(s.e.connectorId)){occupied.add(s.e.connectorId);active.push(s);}
  const requested=active.map(s=>{let curve=s.e.curve[0];for(const part of s.e.curve)if(s.energy*10000>=s.e.capacityWh*3600*part.fromBasisPoints)curve=part;return Math.min(s.e.maxPowerW,curve.limitW);});
  const allocated=share(requested.map((w,i)=>Math.min(w,connectors.get(active[i].e.connectorId)!.limitW)),plan.siteLimitW);
  let end=Math.min(plan.durationSeconds,(Math.floor(time/plan.stepSeconds)+1)*plan.stepSeconds);
  for(const s of state)for(const event of [s.arrival,s.e.departureSeconds])if(event>time)end=Math.min(end,event);
  const boundaries=active.map((s,i)=>{
   let boundary=s.e.targetWh*3600;for(const c of s.e.curve){const ws=s.e.capacityWh*3600*c.fromBasisPoints/10000;if(ws>s.energy)boundary=Math.min(boundary,ws);}
   if(allocated[i])end=Math.min(end,time+Math.max(1,Math.floor((boundary-s.energy)/allocated[i])));return boundary;
  });
  const duration=end-time;if(!Number.isSafeInteger(duration)||duration<1)throw new EnergyPlanError('UNIT_RANGE','clock');
  const vehicles=state.map(s=>{const i=active.indexOf(s),before=s.energy;let deliveredWs=0,phase:VehiclePhase;
   if(time<s.arrival)phase='Away';else if(time>=s.e.departureSeconds)phase='Departed';else if(s.energy>=s.e.targetWh*3600)phase='Complete';else if(i<0)phase='Waiting';else{phase=allocated[i]?'Charging':'PowerLimited';deliveredWs=Math.min(allocated[i]*duration,boundaries[i]-s.energy);s.energy+=deliveredWs;s.delivered+=deliveredWs;}
   if(s.energy<before||s.energy>s.e.targetWh*3600||!Number.isSafeInteger(s.energy))throw new EnergyPlanError('UNIT_RANGE','energy');
   return Object.freeze({id:s.e.id,phase,requestedW:i<0?0:requested[i],allocatedW:i<0?0:allocated[i],deliveredWs,endEnergyWs:s.energy,endSoCBasisPoints:Math.floor(s.energy*10000/(s.e.capacityWh*3600))});
  });
  const requestedW=requested.reduce((a,b)=>a+b,0),allocatedW=allocated.reduce((a,b)=>a+b,0),deliveredWs=vehicles.reduce((n,v)=>n+v.deliveredWs,0);
  timeline.push(Object.freeze({startSeconds:time,endSeconds:end,requestedW,allocatedW,deliveredWs,unusedSiteCapacityWs:plan.siteLimitW*duration-deliveredWs,vehicles:Object.freeze(vehicles)}));time=end;
 }
 return result(timeline);
}
