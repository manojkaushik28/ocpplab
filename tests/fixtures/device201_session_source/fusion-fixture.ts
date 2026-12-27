/** Explicit test-only fresh SQL row double. Never SQL lock/IAM/native proof. */
import {SourceFixture as BaseSourceFixture} from './fixture';
import {RUN_GUARD_SQL} from '../../../apps/api/device201/prepared_select';
export class SourceFixture extends BaseSourceFixture{
 fusedReads=0;creatorMissing=false;admissionMissing=false;presence=1;
 creatorChanges:Record<string,unknown>={};onFusedRead:((count:number)=>void)|null=null;
 constructor(){super();const original=this.client.query.bind(this.client);this.client.query=async(sql:string,args:any[]=[])=>{
  if(sql!==RUN_GUARD_SQL)return original(sql,args);
  this.queries.push(sql);this.fusedReads++;this.onFusedRead?.(this.fusedReads);
  const present=this.sourceMissing?0:this.presence;
  if(present!==1)return {rows:[{source_presence_count:present,admission_present:null,guard_creator_present:null}]};
  if(this.admissionMissing)return {rows:[{source_presence_count:1,admission_present:null,guard_creator_present:null}]};
  this.sourceReads++;if(this.final)this.finalSourceReads++;const a=this.row();this.onFinalSource?.(this.finalSourceReads);
  const c={created_by:'creator',authority:this.original.snapshot.authorityRef,acr:'1',membership_revision:'1',revision:1,role:'Operator',active:true,state:'Executing',fence:'fence-1',station_id:this.ticket.context.stationId,quality:'Observed',online_reserved_at:null,online_released_at:null,executing_count:1,online_count:0,...this.creatorChanges};
  return {rows:[{...a,source_presence_count:1,admission_present:true,guard_creator_present:this.creatorMissing?null:true,...Object.fromEntries(Object.entries(c).map(([k,v])=>['guard_'+k,v]))}]};
 };}
}
