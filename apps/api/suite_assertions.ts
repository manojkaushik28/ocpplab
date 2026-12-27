import type {Capture} from './ocpp16';
import {PRIMARY_ACTION,type TypedAssertion} from '../../packages/contracts/suite_authoring';
type Exchange={request?:Capture;requestSequence?:string;response?:Capture;responseSequence?:string};
const unavailable={unavailable:true};
// Only original captures that have committed successfully enter this index.
export class SuiteEvidence{
 private index=new Map<number,Exchange>();private step=0;private action:string|undefined;
 private stateFrame:string|null=null;
 begin(step:number,kind:string):void{this.step=step;this.action=PRIMARY_ACTION[kind];}
 accept(capture:Capture,sequence:string):void{
  if(this.step>0 && capture.direction==='in' && capture.schemaValid && capture.frame[0]===3)this.stateFrame=sequence;
  if(!this.step || capture.action!==this.action)return;
  if(capture.direction==='out' && capture.frame[0]===2){this.index.set(this.step,{request:capture,requestSequence:sequence});return;}
  const exchange=this.index.get(this.step);
  if(exchange?.request && capture.direction==='in' && [3,4].includes(capture.frame[0]) && capture.epoch===exchange.request.epoch && capture.frame[1]===exchange.request.frame[1]){
   if(exchange.response){this.index.delete(this.step);return;}
   exchange.response=capture;exchange.responseSequence=sequence;
  }
 }
 error(step:number,code:string):boolean{const x=this.index.get(step);return Boolean(x?.request?.schemaValid && x.response?.schemaValid && x.response.frame[0]===4 && x.response.frame[2]===code);}
 responseSequence(step:number):string|null{return this.index.get(step)?.responseSequence || null;}
 evaluate(assertion:TypedAssertion,state:any):{title:string;expected:any;actual:any;evidence:string|null;passed:boolean;available:boolean}{
  if(assertion.type==='state'){
   const actual=state && this.stateFrame?(assertion.field==='transactionActive'?state.transactionId!==null:state[assertion.field]):unavailable;
   return {title:'Counterpart state: '+assertion.field,expected:assertion.equals,actual,evidence:this.stateFrame,available:actual!==unavailable && Boolean(this.stateFrame),passed:JSON.stringify(assertion.equals)===JSON.stringify(actual)};
  }
  const x=this.index.get(assertion.step),response=x?.response,proof=Boolean(x?.request?.schemaValid && response?.schemaValid),evidence=x?.responseSequence || null;
  let expected:any,actual:any=unavailable,passed=false;
  if(assertion.type==='payload'){
   expected=assertion.equals;
   if(proof && response!.frame[0]===3){actual=response!.frame[2];for(const part of assertion.field.split('.')){if(actual!==null && typeof actual==='object' && Object.hasOwn(actual,part))actual=actual[part];else{actual=unavailable;break;}}}
   passed=proof && JSON.stringify(expected)===JSON.stringify(actual);
  }else if(assertion.type==='envelope'){
   expected=assertion.equals;if(proof)actual=response!.frame[0]===3?'CALLRESULT':'CALLERROR';passed=proof && expected===actual;
  }else if(assertion.type==='schema'){
   expected=true;if(proof)actual=response!.schemaValid;passed=proof && actual===true;
  }else{
   expected={maximumCaptureIntervalMs:assertion.maxMs};
   const elapsed=proof?Date.parse(response!.capturedAt)-Date.parse(x!.request!.capturedAt):NaN;
   if(Number.isFinite(elapsed) && elapsed>=0)actual={observedCaptureIntervalMs:elapsed};
   passed=proof && Number.isFinite(elapsed) && elapsed>=0 && elapsed<=assertion.maxMs;
  }
  return {title:'Typed '+assertion.type+' assertion · Step '+assertion.step,expected,actual,evidence,passed,available:proof && actual!==unavailable && Boolean(evidence)};
 }
}
