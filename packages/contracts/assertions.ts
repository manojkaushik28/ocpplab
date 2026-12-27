import type {ResolvedSuite,Step} from './runs';
export const ASSERTION_POLICY='local-assertion-policy@1';
export type PlannedCheck={id:string;stepIndex:number;title:string;expected:any;required:true;evidenceStep:number};
export function assertionManifest(suite:ResolvedSuite,selected=true):{revision:string;selected:boolean;checks:PlannedCheck[]}{
 const checks:PlannedCheck[]=[];let priorStateProof=0,energyProof=0;
 suite.steps.forEach((step:Step,index:number)=>{
  const position=index+1;let title:string|undefined,expected:any,proof=position;
  if(step.expectError){title='Expected protocol error';expected=step.expectError;}
  else if(['connect','reconnect'].includes(step.kind)){title='Boot registration outcome';expected=step.expect || 'Accepted';}
  else if(step.kind==='plug'){title='Virtual plug acknowledged';expected='Preparing';}
  else if(step.kind==='unplug'){title='Virtual unplug acknowledged';expected='Available';}
  else if(step.kind==='heartbeat'){title='Heartbeat provides a valid clock';expected=true;}
  else if(step.kind==='authorize'){title='Authorization outcome';expected=step.expect || 'Accepted';}
  else if(step.kind==='local-start'){title='Transaction accepted';expected=step.expect || 'Accepted';}
  else if(step.kind==='local-stop'){title='Transaction stopped';expected=null;}
  else if(step.kind==='assert-energy'){title='Observed energy register (Wh)';expected=step.value;proof=energyProof;}
  else if(step.kind==='assert'){
   const a=step.assertion!;
   if(a.type==='state'){title='Counterpart state: '+a.field;expected=a.equals;proof=priorStateProof;}
   else{title='Typed '+a.type+' assertion · Step '+a.step;expected=a.type==='latency'?{maximumCaptureIntervalMs:a.maxMs}:a.equals;proof=a.step;}
  }
  if(title)checks.push({id:'step-'+position,stepIndex:position,title,expected,required:true,evidenceStep:proof});
  if(step.kind==='meter' && !step.expectError)energyProof=position;
  if(['connect','reconnect','plug','unplug','heartbeat','authorize','local-start','meter','local-stop'].includes(step.kind) && !step.expectError)priorStateProof=position;
 });
 return {revision:ASSERTION_POLICY,selected,checks};
}
