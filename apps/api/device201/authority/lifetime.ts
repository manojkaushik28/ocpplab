import {copyFixedPreparedSelect} from '../prepared_select';
/** Shared actual private transaction lifecycle; extraction only, no default client/authority. */
import type {Client} from 'pg';
import {SourceFault} from '../source/types';
function fail(code:string):never{throw new SourceFault(code);}
export class TransactionLifetime {
 phase:'Body'|'Checking'|'Closed'='Body';private pending=new Set<Promise<unknown>>();private violation:string|null=null;private draining=false;
 violate(code:string):never{this.violation??=code;return fail(this.violation);}
 assert(write=false){if(this.phase==='Closed')fail('EXECUTION_SCOPE_CLOSED');if(this.draining)fail('EXECUTION_SCOPE_DRAINING');if(this.violation)fail(this.violation);if(write&&this.phase!=='Body')this.violate('EXECUTION_CHECK_ONLY');}
 run<T>(write:boolean,body:()=>Promise<T>):Promise<T>{
  this.assert(write);const task=Promise.resolve().then(()=>{this.assert(write);return body();});this.pending.add(task);
  task.then(()=>this.pending.delete(task),()=>this.pending.delete(task));return task;
 }
 async drain(){const pending=[...this.pending];if(pending.length){this.draining=true;await Promise.allSettled(pending);}return pending.length;}
 async requireSettled(){if(await this.drain())this.violate('EXECUTION_OPERATION_NOT_AWAITED');this.assert();}
 /** Private fixed SQL only. This is a lifecycle guard, never an untrusted SQL API. */
 client(actual:Client):Client{return Object.freeze({query:(...args:unknown[])=>{
  this.assert();const config=typeof args[0]==='string'?null:copyFixedPreparedSelect(args[0]);const text=config?.text??args[0],values=config?.values??args[1];if(typeof text!=='string'||args.length>2||config&&args.length!==1||!config&&typeof args[0]!=='string'||values!==undefined&&!Array.isArray(values))this.violate('EXECUTION_SQL_SHAPE_INVALID');
  if(this.phase==='Checking'&&(!/^\s*SELECT\b/i.test(text)||/;|--|\/\*|\b(INSERT|UPDATE|DELETE|ALTER|DROP|CREATE|TRUNCATE|CALL|COPY|EXECUTE|MERGE)\b/i.test(text)))this.violate('EXECUTION_CHECK_ONLY');
  return this.run(this.phase==='Body'&&!/^\s*SELECT\b/i.test(text),()=>config?actual.query(config):actual.query(text,values as unknown[]|undefined));
 }}) as unknown as Client;}
}
