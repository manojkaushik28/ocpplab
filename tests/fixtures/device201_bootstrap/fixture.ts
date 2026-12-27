/** Synthetic SQL transaction state only. Actual inherited first-execution implementation is exercised. */
import {SourceFixture} from '../device201_session_source/fixture';
import {clone} from '../device201_source/fixture';
import {claimOriginalDeviceExecution} from '../../../apps/api/device201/authority/bootstrap';
export class BootstrapFixture extends SourceFixture{
 executionWrites=0;runtimeWrites=0;failRuntimeInsert=false;beforeInsert:(()=>void)|null=null;headerAlter:((row:any)=>any)|null=null;
 constructor(){super();this.repository.rows.execution=null;this.repository.rows.runtime=null;const query=this.client.query.bind(this.client);let original:any=null;
  this.client.query=async(sql:string,args:any[]=[])=>{
   if(sql==='BEGIN')original=clone({execution:this.repository.rows.execution,runtime:this.repository.rows.runtime});
   if(sql.startsWith('INSERT INTO evlab.device201_execution_metadata')){this.queries.push(sql);this.beforeInsert?.();this.executionWrites++;this.repository.rows.execution={fence:this.ticket.executionFence,startedAt:this.repository.rows.startedAt!,sourceFingerprint:args[4],recordedAt:new Date(this.now).toISOString()};return {rows:[]};}
   if(sql.startsWith('INSERT INTO evlab.device201_runtime_state')){this.queries.push(sql);if(this.failRuntimeInsert)throw Error('controlled storage insert failure');this.runtimeWrites++;this.repository.rows.runtime={executionFence:this.ticket.executionFence,phase:'Connecting',revision:1,recordedAt:new Date(this.now).toISOString(),updatedAt:new Date(this.now).toISOString()};return {rows:[]};}
   const value=await query(sql,args);
   if(sql.startsWith('SELECT r.created_by'))value.rows=value.rows.map((row:any)=>this.headerAlter?this.headerAlter({...row,admitted_membership_revision:row.membership_revision}):{...row,admitted_membership_revision:row.membership_revision});
   if(sql==='ROLLBACK'&&original){this.repository.rows.execution=original.execution;this.repository.rows.runtime=original.runtime;}
   return value;
  };
 }
 async claim(){return claimOriginalDeviceExecution(this.database,this.ticket,this.epochs,this.catalog);}
 async claimDefault(){return claimOriginalDeviceExecution(this.database,this.ticket,this.epochs);}
}
