/** Controlled original-source/SQL rows only; actual retainedSourceScope+TransactionLifetime. No PG or authority proof. */
import {retainedSourceScope} from '../../../apps/api/device201/authority/source_scope';
import {TransactionLifetime} from '../../../apps/api/device201/authority/lifetime';
import {hash,canonical} from '../../../apps/api/device201/source/policy';
import type {StoredRow} from '../../../apps/api/device201/source/types';
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
export class Fixture{
 readonly classification='ControlledFixture';storage=new Map<string,StoredRow>();originalReads=0;singleLocks=0;batchQueries=0;calls:{sql:string;values:any[]}[]=[];reverse=false;payloadMissing=false;beforeOriginalReturn:(()=>void)|null=null;beforeBatch:(()=>void)|null=null;batchTransform:((rows:any[])=>any[])|null=null;originalOverride:StoredRow[]|null=null;beforeBatchResolve:(()=>Promise<void>)|null=null;life=new TransactionLifetime();
 readonly ticket={context:{workspaceId:'workspace-1',environmentId:'environment-1',runId:'run-1',stationId:'station-1'},executionFence:'fence-1',sourceFingerprint:'a'.repeat(64)};
 readonly client:any={query:async(sql:string,values:any[]=[])=>{this.calls.push({sql,values:clone(values)});if(sql.includes('LEFT JOIN LATERAL')){this.batchQueries++;this.beforeBatch?.();if(this.beforeBatchResolve)await this.beforeBatchResolve();const selected=sql.includes('jsonb_to_recordset')?new Set(JSON.parse(values[3]).map((s:any)=>s.kind+':'+s.id)):null;let rows=[...this.storage.values()].filter(r=>selected?selected.has(r.kind+':'+r.id):values[3]===null||r.kind===values[3]).map(r=>({...clone(r),bytes:r.byteLength,payload:this.payloadMissing?null:clone(r.payload)}));if(this.reverse)rows.reverse();if(this.batchTransform)rows=this.batchTransform(rows);return {rows};}this.singleLocks++;const row=this.storage.get(values[3]+':'+values[4]);return {rows:row?[{...clone(row),bytes:row.byteLength}]:[]};}};
 readonly original:any={classification:'RetainedPort',authority:{kind:'PostgreSQL',client:this.client},list:async(kind?:string)=>{this.originalReads++;const rows=clone(this.originalOverride??[...this.storage.values()].filter(r=>!kind||r.kind===kind));this.beforeOriginalReturn?.();return rows;},get:async(k:string,id:string)=>clone(this.storage.get(k+':'+id)??null),insert:async(row:StoredRow)=>{this.storage.set(row.kind+':'+row.id,clone(row));}};
 readonly scoped=retainedSourceScope(this.original,this.ticket,this.life);
 row(id:string,kind='ModelCommit',epoch:number|null=null){const payload={original:id},row:StoredRow={kind,id,epoch,fingerprint:hash(payload),payload,semantics:'Intent',byteLength:Buffer.byteLength(canonical(payload))};this.storage.set(kind+':'+id,row);return clone(row);}
}
