/** Private retained execution transactions. No route, catalog expansion or actor default. */
import type {Client} from 'pg';
import {contextCopy,freeze,commandAuthorityBinding,type CommandAuthorityBinding} from '../types';
import {SourceFault,type Transaction} from '../source/types';
import {PgDeviceRepository,type DatabaseFactory} from '../source/postgres';
import {canonical} from '../source/policy';
import {TransactionLifetime} from './lifetime';
import {retainedSourceScope} from './source_scope';
import {OriginalAuthority,AuthorityFault,compiledCatalog,compiledSessionOperation} from './authority';
import {EstablishedAuthority} from './established_ports';
import {PgAuthorityTransaction,type CurrentEpochGuard} from './postgres';
import {captureExecutionBudget,assertExecutionBudget,type ExecutionBudget} from './session_source';
import {requireCompiledWrite} from './capture';
import type {CatalogPort,ResourceRef,Stage,Ticket} from './ports';
export type ExecutionSubject=Readonly<{kind:'Session';wireEpoch:number|null}|{kind:'Command';binding:CommandAuthorityBinding;wireEpoch:number}|{kind:'ManualStep';reference:ResourceRef;wireEpoch:number}>;
export type ExecutionChecks=Readonly<{afterFenceWait:()=>Promise<void>;checkFresh:()=>void}>;
export interface ExecutionEpochGuard extends CurrentEpochGuard {
 /** Actual private actor check after the last asynchronous source wait. */
 checkFresh(ticket:Ticket,wireEpoch:number|null,stage:Stage):void;
}
export interface ExecutionScope {
 readonly source:Transaction;readonly client:Client;readonly authority:PgAuthorityTransaction;
 /** Each distinct immutable origin retains an independent OriginalAuthority tail. */
 require(subject:ExecutionSubject,stage:Stage):Promise<()=>void>;
 recheck():Promise<void>;
 beforeCommit(checks:ExecutionChecks):void;
}
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
function subjectCopy(value:ExecutionSubject):ExecutionSubject{
 const v=JSON.parse(canonical(value));
 if(!['Session','Command','ManualStep'].includes(v.kind)||v.wireEpoch===null&&v.kind!=='Session'||v.wireEpoch!==null&&(!Number.isSafeInteger(v.wireEpoch)||v.wireEpoch<1||v.wireEpoch>999999))fail('EXECUTION_SUBJECT_INVALID');
 if(v.kind==='Session'){if(Object.keys(v).sort().join(',')!=='kind,wireEpoch')fail('EXECUTION_SUBJECT_INVALID');}
 else if(v.kind==='Command'){if(Object.keys(v).sort().join(',')!=='binding,kind,wireEpoch')fail('EXECUTION_SUBJECT_INVALID');commandAuthorityBinding(v.binding);}
 else if(Object.keys(v).sort().join(',')!=='kind,reference,wireEpoch'||!v.reference||Object.keys(v.reference).sort().join(',')!=='fingerprint,id'||typeof v.reference.id!=='string'||!/^[A-Za-z0-9_.:@-]{1,128}$/.test(v.reference.id)||typeof v.reference.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(v.reference.fingerprint))fail('EXECUTION_SUBJECT_INVALID');
 return freeze(v) as ExecutionSubject;
}
export class PgExecutionTransactions {
 readonly classification='RetainedPort' as const;
 private repository:PgDeviceRepository;
 constructor(database:DatabaseFactory,private catalog:CatalogPort=compiledCatalog){this.repository=new PgDeviceRepository(database);}
 async active<T>(input:Ticket,epochs:ExecutionEpochGuard,initial:ExecutionSubject,body:(scope:ExecutionScope)=>Promise<T>):Promise<T>{
  requireCompiledWrite(compiledSessionOperation(this.catalog),this.catalog);
  if(epochs?.classification!=='OwnedRuntime'||typeof epochs.assertCurrent!=='function'||typeof epochs.checkFresh!=='function'||typeof body!=='function')fail('OWNED_RUNTIME_EPOCH_REQUIRED');
  const ticket:Ticket=freeze({context:contextCopy(input.context),executionFence:input.executionFence,sourceFingerprint:input.sourceFingerprint}),first=subjectCopy(initial);
  const subjects=new Map<string,ExecutionSubject>(),checks:ExecutionChecks[]=[],guards:(()=>void)[]=[],life=new TransactionLifetime();
  let committing=false,actual:Transaction|null=null,scope:ExecutionScope|null=null,budget:ExecutionBudget|null=null,locked:ReturnType<typeof retainedSourceScope>|null=null,rejected:AuthorityFault|null=null;
  const add=(s:ExecutionSubject)=>{const copy=subjectCopy(s),key=canonical(copy);if(!subjects.has(key)){if(committing)life.violate('FINAL_ORIGIN_NOT_REGISTERED');if(subjects.size>=4)life.violate('EXECUTION_ORIGIN_LIMIT');subjects.set(key,copy);}return copy;};
  add({kind:'Session',wireEpoch:first.wireEpoch});add(first);
  const reject=(error:unknown):never=>{if(error instanceof AuthorityFault){rejected=error;throw new SourceFault('EXECUTION_AUTHORITY_REJECTED');}throw error;};
  const one=async(s:ExecutionSubject,stage:Stage):Promise<()=>void>=>{
   if(!scope)fail('SAME_TRANSACTION_REQUIRED');const guard=new OriginalAuthority(new EstablishedAuthority(scope.client),this.catalog);
   try{life.assert();if(s.kind==='Session')await guard.assertSession(scope.authority,ticket,stage,s.wireEpoch);else if(s.kind==='Command')await guard.assertCommand(scope.authority,ticket,s.binding,stage,s.wireEpoch);else await guard.assertStep(scope.authority,ticket,s.reference,stage,s.wireEpoch);
    const originalBudget=captureExecutionBudget(await scope.source.loadAdmission(),ticket,'Active');
    const tail=()=>{try{life.assert();noReturn(guard.checkFreshTail());assertExecutionBudget(originalBudget,ticket,Date.now());noReturn(epochs.checkFresh(ticket,s.wireEpoch,stage));}catch(error){return reject(error);}};tail();return tail;
   }catch(error){return reject(error);}
  };
  const current=async(stage:Stage)=>{
   life.assert();guards.length=0;
   // Each origin independently checks the original Session at this exact wire.
   // This is pass-local selection only: require() and all distinct origin tails
   // remain fresh; null or unmatched Session subjects still run independently.
   const pass=[...subjects.values()],originWires=new Set(pass.filter(s=>s.kind!=='Session').map(s=>s.wireEpoch));
   for(const s of pass){if(s.kind==='Session'&&s.wireEpoch!==null&&originWires.has(s.wireEpoch))continue;guards.push(await one(s,stage));}
   for(const tail of guards)noReturn(tail());
  };
  const fresh=()=>{life.assert();if(!budget)fail('AUTHORITY_TAIL_UNAVAILABLE');for(const tail of guards)noReturn(tail());assertExecutionBudget(budget,ticket,Date.now());for(const s of subjects.values())noReturn(epochs.checkFresh(ticket,s.wireEpoch,'BeforeCommit'));for(const check of checks)noReturn(check.checkFresh());};
  try{return await this.repository.atomic(ticket.context,ticket.executionFence,async sourceTx=>{
   actual=sourceTx;locked=retainedSourceScope(sourceTx,ticket,life);const tx=locked.source;if(tx.authority.kind!=='PostgreSQL')fail('SAME_TRANSACTION_REQUIRED');
   const authority=new PgAuthorityTransaction(tx.authority.client,ticket,tx,epochs);
   scope=Object.freeze({source:tx,client:tx.authority.client,authority,
    require:async(s:ExecutionSubject,stage:Stage)=>{life.assert();return one(add(s),stage);},
    recheck:async()=>{await current('AfterAwait');},beforeCommit:(hook:ExecutionChecks)=>{life.assert(true);if(committing||checks.length>=16||typeof hook?.afterFenceWait!=='function'||typeof hook.checkFresh!=='function')fail('EXECUTION_COMMIT_CHECK_INVALID');checks.push(Object.freeze({afterFenceWait:hook.afterFenceWait,checkFresh:hook.checkFresh}));}});
   await current('AfterAwait');let result:T;try{result=await body(scope);}catch(error){life.phase='Checking';await life.drain();throw error;}life.phase='Checking';await life.requireSettled();await current('AfterAwait');return result;
  },{assertCurrent:async()=>{committing=true;budget=null;try{
   if(!actual||!scope||!locked)fail('SAME_TRANSACTION_REQUIRED');await current('BeforeCommit');await locked.recheck();
   for(const check of checks){noReturn(await check.afterFenceWait());await life.requireSettled();}
   // No awaited operation follows this final source read. Every original
   // identity and observation tail is repeated after it and again before COMMIT.
   budget=captureExecutionBudget(await scope.source.loadAdmission(),ticket,'Active');fresh();
  }catch(error){reject(error);}},checkFresh:()=>{try{fresh();}catch(error){reject(error);}}});}
  catch(error){if(error instanceof SourceFault&&error.uncertain){try{await this.repository.markSourceFailed(ticket.context,ticket.executionFence,'EXECUTION_COMMIT_UNCONFIRMED');}catch{}throw error;}if(rejected&&error instanceof SourceFault&&error.code==='EXECUTION_AUTHORITY_REJECTED')throw rejected;throw error;}
  finally{life.phase='Closed';}
 }
}
