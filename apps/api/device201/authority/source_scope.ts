/** Shared actual retained-source wrapper; extraction only, no transaction replacement. */
import type {Client} from 'pg';
import {SourceFault,type Transaction,type StoredRow} from '../source/types';
import {hash} from '../source/policy';
import {copyStoredRow,sameStoredRow} from '../source/entry_row';
import type {Ticket} from './ports';
import {TransactionLifetime} from './lifetime';
function fail(code:string):never{throw new SourceFault(code);}
/** Private source payload locks stay on the same actual client as the authorizer.
 * The wrapper never synthesizes a purged row from its metadata/fingerprint. */
export function retainedSourceScope(original:Transaction,ticket:Ticket,life:TransactionLifetime):Readonly<{source:Transaction;client:Client;recheck:()=>Promise<void>}> {
 if(original.classification!=='RetainedPort'||original.authority.kind!=='PostgreSQL')fail('SAME_TRANSACTION_REQUIRED');
 const client=original.authority.client,keys=[ticket.context.workspaceId,ticket.context.environmentId,ticket.context.runId],seen=new Map<string,StoredRow>();
 const tuple=(row:StoredRow)=>row.kind+':'+row.id;
 // Later reads must agree with the first verified row in this transaction.
 // Keep that witness even when the caller catches a conflicting read.
 const remember=(row:StoredRow)=>{
  const key=tuple(row),prior=seen.get(key);
  if(!prior)seen.set(key,row);
  else if(!sameStoredRow(prior,row))life.violate('ORIGINAL_SOURCE_CHANGED');
 };
 const lock=async(row:StoredRow)=>{
  const original=copyStoredRow(row);
  const rows=(await client.query(`SELECT m.kind,m.id,m.epoch,m.fingerprint,m.semantics,m.byte_length AS bytes,p.payload
   FROM evlab.device201_entry_metadata m JOIN evlab.device201_entry_payloads p USING(workspace_id,environment_id,run_id,kind,id)
   WHERE(m.workspace_id,m.environment_id,m.run_id,m.kind,m.id)=($1,$2,$3,$4,$5) FOR SHARE OF m,p`,[...keys,row.kind,row.id])).rows;
  if(rows.length!==1)fail('ORIGINAL_SOURCE_MISSING');const r=rows[0],current:StoredRow={kind:r.kind,id:r.id,epoch:r.epoch,fingerprint:r.fingerprint,semantics:r.semantics,byteLength:Number(r.bytes),payload:r.payload};
  const retained=copyStoredRow(current);if(!sameStoredRow(retained,original))fail('ORIGINAL_SOURCE_CHANGED');remember(retained);return retained;
 };
 const snapshot=(rows:StoredRow[])=>{
  if(rows.length>8193)fail('ORIGINAL_SOURCE_LIMIT');const expected=new Map<string,StoredRow>();
  for(const row of rows){const retained=copyStoredRow(row),key=tuple(retained);if(expected.has(key))fail('ORIGINAL_SOURCE_CHANGED');expected.set(key,retained);}
  return expected;
 };
 /** Internal SQL roster, NOT a wire frame or evidence-entry JSON body. Every
  * scalar is independently bounded by the existing metadata key schema. */
 const roster=(expected:Map<string,StoredRow>)=>{
  if(expected.size>8193)fail('ORIGINAL_SOURCE_LIMIT');const refs:{kind:string;id:string}[]=[];
  for(const row of expected.values()){
   if(typeof row.kind!=='string'||!/^[A-Za-z]{1,40}$/.test(row.kind)||typeof row.id!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(row.id))fail('ORIGINAL_SOURCE_KEY_INVALID');refs.push({kind:row.kind,id:row.id});
  }
  const text=JSON.stringify(refs);if(Buffer.byteLength(text)>2097152)fail('ORIGINAL_SOURCE_ROSTER_LIMIT');return text;
 };
 /** One SQL statement still locks metadata with missing payloads. Locking a nullable
  * outer-join side directly is forbidden by PostgreSQL, so each side owns its
  * actual row lock inside its subquery. No cross-transaction source cache. */
 const batch=async(expected:Map<string,StoredRow>,selection:{kind:string|null}|{seen:true})=>{
  const rows=(await client.query('kind' in selection?`SELECT m.kind,m.id,m.epoch,m.fingerprint,m.semantics,m.byte_length AS bytes,p.payload
   FROM (SELECT kind,id,epoch,fingerprint,semantics,byte_length,sequence FROM evlab.device201_entry_metadata
    WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND($4::text IS NULL OR kind=$4) ORDER BY sequence LIMIT 8193 FOR SHARE) m
   LEFT JOIN LATERAL (SELECT payload FROM evlab.device201_entry_payloads p
    WHERE(p.workspace_id,p.environment_id,p.run_id)=($1,$2,$3) AND p.kind=m.kind AND p.id=m.id FOR SHARE) p ON true ORDER BY m.sequence`:
   `SELECT m.kind,m.id,m.epoch,m.fingerprint,m.semantics,m.byte_length AS bytes,p.payload
   FROM (SELECT kind,id,epoch,fingerprint,semantics,byte_length,sequence FROM evlab.device201_entry_metadata m
    WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND EXISTS(SELECT 1 FROM jsonb_to_recordset($4::jsonb) AS wanted(kind text,id text)
     WHERE(wanted.kind,wanted.id)=(m.kind,m.id)) ORDER BY sequence LIMIT 8193 FOR SHARE) m
   LEFT JOIN LATERAL (SELECT payload FROM evlab.device201_entry_payloads p
    WHERE(p.workspace_id,p.environment_id,p.run_id)=($1,$2,$3) AND p.kind=m.kind AND p.id=m.id FOR SHARE) p ON true ORDER BY m.sequence`,
   [...keys,'kind' in selection?selection.kind:roster(expected)])).rows;
  if(rows.length!==expected.size)fail('ORIGINAL_SOURCE_MISSING');const current=new Map<string,StoredRow>();
  for(const raw of rows){const row:StoredRow={kind:raw.kind,id:raw.id,epoch:raw.epoch,fingerprint:raw.fingerprint,semantics:raw.semantics,byteLength:Number(raw.bytes),payload:raw.payload},key=tuple(row),original=expected.get(key);
   if(!original||current.has(key))fail('ORIGINAL_SOURCE_CHANGED');if(row.payload===null||row.payload===undefined)fail('ORIGINAL_SOURCE_MISSING');const retained=copyStoredRow(row);if(!sameStoredRow(retained,original))fail('ORIGINAL_SOURCE_CHANGED');current.set(key,retained);
  }
  // The final recheck already compares directly with a snapshot of seen.
  if('kind' in selection){
   for(const [key,prior] of seen){
    if((selection.kind===null||prior.kind===selection.kind)&&!current.has(key))life.violate('ORIGINAL_SOURCE_CHANGED');
   }
   for(const row of current.values())remember(row);
  }
  return [...expected.keys()].map(key=>current.get(key)!);
 };
 const wire:Transaction['wireIdentity']=async(rawId,epoch)=>{
  const expected=await original.wireIdentity(rawId,epoch);if(expected===null)return null;
  const rows=(await client.query(`SELECT m.rpc_alias,m.action,m.epoch,m.sender,m.request_fingerprint,m.control_alias,p.raw_rpc_id
   FROM evlab.device201_wire_metadata m JOIN evlab.device201_wire_private p USING(workspace_id,environment_id,run_id,wire_hash)
   WHERE(m.workspace_id,m.environment_id,m.run_id,m.wire_hash)=($1,$2,$3,$4) FOR SHARE OF m,p`,[...keys,hash(rawId)])).rows;
  if(rows.length!==1)fail('PRIVATE_RPC_PAYLOAD_MISSING');const r=rows[0],actual={rpcAlias:r.rpc_alias,action:r.action,epoch:r.epoch,sender:r.sender,requestFingerprint:r.request_fingerprint,controlAlias:r.control_alias};
  if(r.raw_rpc_id!==rawId||hash(actual)!==hash(expected))fail('PRIVATE_RPC_PAYLOAD_CHANGED');return expected;
 };
 const facade=life.client(client);
 const wrapped:Transaction=Object.freeze<Transaction>({classification:original.classification,authority:Object.freeze({kind:'PostgreSQL',client:facade}),loadAdmission:()=>life.run(false,()=>original.loadAdmission()),loadRunGuard:()=>life.run(false,()=>original.loadRunGuard()),
  get:(kind,id)=>life.run(false,async()=>{
   const row=await original.get(kind,id);
   if(row!==null)return lock(row);
   if(seen.has(kind+':'+id))life.violate('ORIGINAL_SOURCE_CHANGED');
   return null;
  }),list:kind=>life.run(false,async()=>{const expected=snapshot(await original.list(kind));return batch(expected,{kind:kind??null});}),
  insert:row=>life.run(true,async()=>{await original.insert(row);await lock(row);}),appendFrame:frame=>life.run(true,async()=>lock(await original.appendFrame(frame))),
  wireIdentity:(...a)=>life.run(false,()=>wire(...a)),putWireIdentity:(...a)=>life.run(true,()=>original.putWireIdentity(...a)),command:(...a)=>life.run(false,()=>original.command(...a)),
  privateRpc:(rawId,epoch)=>life.run(false,async()=>{const w=await wire(rawId,epoch);return w?.controlAlias?{rpcAlias:w.rpcAlias,controlAlias:w.controlAlias,action:w.action as any,epoch:w.epoch}:null;}),putPrivateRpc:(...a)=>life.run(true,()=>original.putPrivateRpc(...a))});
 return {source:wrapped,client:facade,recheck:()=>life.run(false,async()=>{const expected=snapshot([...seen.values()]);if(expected.size)await batch(expected,{seen:true});})};
}
