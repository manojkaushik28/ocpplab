/** Controlled clocks/SQL acquisition/closure callbacks only, never actor or PostgreSQL proof. */
import {QueueFixture} from '../device201_queue_maintenance/fixture';import {clone} from '../device201_source/fixture';
import {RENEW_OWNERSHIP_SQL,CLAIM_OWNERSHIP_SQL,PgOriginalWorkerLeases} from '../../../apps/api/device201/worker/lease-store';
import type {LeaseClock,SupervisorTimers,OriginalShutdownPort} from '../../../apps/api/device201/worker/lease-types';
export const flush=async()=>{for(let i=0;i<100;i++)await Promise.resolve();};
export class LeaseFixture extends QueueFixture{
 mono=100;startedExact='2026-12-26T00:00:00.000123Z';claims=0;renewals=0;acquisitions=0;blockAcquisition:Promise<void>|null=null;blockRenewal:Promise<void>|null=null;afterRenewal:(()=>void)|null=null;afterCommit:(()=>void)|null=null;originalStopCalls=0;emergencyCalls=0;stopWait:Promise<void>|null=null;stopError=false;renewParams:any[]=[];
 readonly leaseClock:LeaseClock={classification:'ControlledFixture',wallNowMs:()=>this.serverNow,monotonicNowMs:()=>this.mono};
 readonly leaseDatabase=async<T>(body:(client:any)=>Promise<T>)=>{this.acquisitions++;if(this.blockAcquisition)await this.blockAcquisition;return this.database(body);};
 readonly shutdown:OriginalShutdownPort={classification:'ControlledFixture',assertOriginal:()=>{},stopOriginal:async()=>{this.originalStopCalls++;if(this.stopWait)await this.stopWait;if(this.stopError)throw Object.assign(Error('CONTROLLED_STOP_UNAVAILABLE'),{code:'CONTROLLED_STOP_UNAVAILABLE'});},emergencyCloseOriginal:async()=>{this.emergencyCalls++;}};
 constructor(){super();this.serverNow=Date.parse('2026-12-26T00:00:01.000Z');this.now=this.serverNow;const rows=this.repository.rows;rows.state='Queued';rows.sharedPhase=null;rows.fence=null;rows.startedAt=null;rows.leaseUntil=null;
 const query=this.client.query.bind(this.client);this.client.query=async(sql:string,args:any[]=[])=>{if(sql===CLAIM_OWNERSHIP_SQL){this.queries.push('LEASE_ATOMIC_CLAIM');if(this.h.state!=='Queued'||this.h.cancel||this.h.termination_state!==null||this.serverNow>=Date.parse(this.h.created)+120000)return{rows:[]};const start=new Date(this.serverNow).toISOString();this.startedExact=start.slice(0,-1)+'123Z';this.h={...this.h,state:'Running',phase:'Executing',fence:args[3],started:start,lease:new Date(this.serverNow+30000).toISOString(),reservation_state:'Executing',reservation_fence:args[3],execution_started:start};const r=this.repository.rows;r.state='Running';r.sharedPhase='Executing';r.fence=args[3];r.startedAt=start;r.leaseUntil=this.h.lease;this.claims++;return{rows:[{fence:args[3]}]};}if(sql.startsWith('SELECT extract(epoch FROM clock_timestamp())*1000 AS observed_ms')){this.queries.push('LEASE_CLOCK');return{rows:[{observed_ms:this.serverNow,started_exact:this.startedExact}]};}if(sql===RENEW_OWNERSHIP_SQL){this.queries.push('LEASE_RENEW');this.renewParams=[...args];if(this.blockRenewal)await this.blockRenewal;this.renewals++;if(this.h.fence!==args[3]||this.startedExact!==args[4]||this.h.snapshot.device.sourceFingerprint!==args[5]||Date.parse(this.h.lease!)<=this.serverNow||this.serverNow>=Date.parse(this.h.started!)+300000||this.h.cancel||this.h.termination_state!==null)return{rows:[]};this.h={...this.h,lease:new Date(this.serverNow+30000).toISOString()};this.repository.rows.leaseUntil=this.h.lease;this.afterRenewal?.();return{rows:[{lease:this.h.lease}]};}const result=await query(sql,args);if(sql==='ROLLBACK'){this.repository.rows.fence=this.h.fence;this.repository.rows.startedAt=this.h.started;this.repository.rows.leaseUntil=this.h.lease;}if(sql==='COMMIT')this.afterCommit?.();return result;};
 }
 store(){return new PgOriginalWorkerLeases({database:this.leaseDatabase,catalog:this.queueCatalog,clock:this.leaseClock});}
 move(ms:number){this.mono+=ms;this.serverNow+=ms;this.now=this.serverNow;}
 execution(){this.repository.rows.execution={fence:this.h.fence!,startedAt:this.h.started!,sourceFingerprint:this.ticket.sourceFingerprint,recordedAt:new Date(this.serverNow).toISOString()};this.repository.rows.runtime={executionFence:this.h.fence!,phase:'Connecting',revision:1,recordedAt:new Date(this.serverNow).toISOString(),updatedAt:new Date(this.serverNow).toISOString()};}
}
export class VirtualTimers implements SupervisorTimers{
 readonly classification='ControlledFixture' as const;private tasks=new Map<number,{at:number;callback:()=>void}>();private next=1;
 constructor(readonly f:LeaseFixture){}
 set(callback:()=>void,delay:number){const id=this.next++;this.tasks.set(id,{at:this.f.mono+delay,callback});return id;}
 clear(id:unknown){this.tasks.delete(id as number);}
 size(){return this.tasks.size;}
 async advance(ms:number){const target=this.f.mono+ms;for(;;){const first=[...this.tasks].sort((a,b)=>a[1].at-b[1].at||a[0]-b[0])[0];if(!first||first[1].at>target)break;this.f.move(Math.max(0,first[1].at-this.f.mono));this.tasks.delete(first[0]);first[1].callback();await flush();}this.f.move(target-this.f.mono);await flush();}
}
