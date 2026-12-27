/** Original scoped allocation inventory, not authority or a traffic permit. No dynamic SQL/late identity. */
import type {Client} from 'pg';
import {freeze,type SourceRef} from '../types';
import type {HistoricalTicket as RuntimeTicket} from './historical-ports';
import {SourceFault,type StoredRow} from '../source/types';
import {canonical,source,hash} from '../source/policy';
import {drainMember,frontierDigest,type DrainWire} from '../effects/drain-members';
const fail=(code:string):never=>{throw new SourceFault(code);};
export type DrainFrontier=Readonly<{frontier:number;wireCount:number;frontierFingerprint:string;wires:readonly DrainWire[]}>;
export type DrainCommitment=Readonly<{frontier:number;wireCount:number;frontierFingerprint:string}>;
/** Both full metadata count and original private/source row inventory are required. A high ID alone is no proof. */
export async function historicalDrainFrontier(client:Pick<Client,'query'>,ticket:RuntimeTicket,epoch:number,fixed:DrainCommitment|null,checkFresh:()=>void):Promise<DrainFrontier>{
 if(!client||typeof client.query!=='function'||typeof checkFresh!=='function'||!Number.isSafeInteger(epoch)||epoch<1||epoch>999999||ticket.classification!=='RetainedPort')fail('DRAIN_FRONTIER_SOURCE_MISMATCH');
 if(fixed&&(!Number.isSafeInteger(fixed.frontier)||fixed.frontier<0||fixed.frontier>4096||!Number.isSafeInteger(fixed.wireCount)||fixed.wireCount<0||fixed.wireCount>fixed.frontier))fail('DRAIN_FRONTIER_SOURCE_MISMATCH');
 const check=()=>{if(checkFresh()!==undefined)fail('DRAIN_FRONTIER_ASYNC_TAIL');};check();const p=[ticket.context.workspaceId,ticket.context.environmentId,ticket.context.runId,fixed?.frontier??null];
 const header=(await client.query(`SELECT d.source_fingerprint,ex.execution_fence,ex.source_fingerprint AS execution_source_fingerprint,p.fingerprint AS payload_fingerprint FROM evlab.device201_run_metadata d JOIN evlab.device201_execution_metadata ex USING(workspace_id,environment_id,run_id) JOIN evlab.device201_run_payloads p USING(workspace_id,environment_id,run_id) WHERE(d.workspace_id,d.environment_id,d.run_id)=($1,$2,$3) AND d.source_fingerprint=$4 AND ex.source_fingerprint=$4 AND p.fingerprint=$4 AND ex.execution_fence=$5 FOR SHARE OF d,ex,p`,[...p.slice(0,3),ticket.sourceFingerprint,ticket.executionFence])).rows;check();
 if(header.length!==1||header[0].source_fingerprint!==ticket.sourceFingerprint||header[0].execution_source_fingerprint!==ticket.sourceFingerprint||header[0].payload_fingerprint!==ticket.sourceFingerprint||header[0].execution_fence!==ticket.executionFence)fail('DRAIN_ORIGINAL_SOURCE_MISMATCH');
 const allMetadata=(await client.query(`SELECT m.wire_hash,m.rpc_alias,m.action,m.epoch,m.sender,m.request_fingerprint,m.control_alias FROM evlab.device201_wire_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) ORDER BY substring(m.rpc_alias from 5)::integer LIMIT 4097 FOR SHARE OF m`,p.slice(0,3))).rows;check();
 if(allMetadata.length>4096)fail('DRAIN_FRONTIER_SOURCE_MISMATCH');
 // Independently prove the ALL-source bijection on every read, including later
 // allocations. Only after that proof select the original bounded cap membership.
 // Independent original source inventory: an INNER JOIN alone would hide an
 // orphan WireIdentity. Invalid aliases cannot disappear behind numeric bounds.
 const sources=(await client.query(`SELECT e.kind,e.id,e.epoch,e.fingerprint,e.semantics,e.byte_length FROM evlab.device201_entry_metadata e WHERE(e.workspace_id,e.environment_id,e.run_id)=($1,$2,$3) AND e.kind='WireIdentity' ORDER BY CASE WHEN e.id~'^rpc-[1-9][0-9]{0,3}$' THEN substring(e.id from 5)::integer ELSE 0 END,e.id LIMIT 4097 FOR SHARE OF e`,p.slice(0,3))).rows;check();
 if(sources.length!==allMetadata.length||sources.length>4096)fail('DRAIN_FRONTIER_SOURCE_MISMATCH');
 for(let i=0;i<sources.length;i++){const e=sources[i],m=allMetadata[i],ordinal=Number(String(m.rpc_alias).slice(4));if(!/^rpc-[1-9][0-9]{0,3}$/.test(m.rpc_alias)||ordinal!==i+1||e.kind!=='WireIdentity'||!/^rpc-[1-9][0-9]{0,3}$/.test(e.id)||e.id!==m.rpc_alias||e.epoch!==m.epoch||e.semantics!=='PrivateBinding')fail('DRAIN_FRONTIER_SOURCE_MISMATCH');}

 const metadata=fixed?allMetadata.filter(m=>Number(m.rpc_alias.slice(4))<=fixed.frontier):allMetadata;if(fixed&&metadata.length!==fixed.frontier)fail('DRAIN_FRONTIER_SOURCE_MISMATCH');
 const rows=(await client.query(`SELECT m.wire_hash,m.rpc_alias,m.action,m.epoch,m.sender,m.request_fingerprint,m.control_alias,p.raw_rpc_id,e.kind AS source_kind,e.id AS source_id,e.epoch AS source_epoch,e.fingerprint AS source_fingerprint,e.semantics AS source_semantics,e.byte_length AS source_bytes,q.payload AS source_payload FROM evlab.device201_wire_metadata m JOIN evlab.device201_wire_private p USING(workspace_id,environment_id,run_id,wire_hash) JOIN evlab.device201_entry_metadata e ON(e.workspace_id,e.environment_id,e.run_id,e.kind,e.id)=(m.workspace_id,m.environment_id,m.run_id,'WireIdentity',m.rpc_alias) JOIN evlab.device201_entry_payloads q ON(q.workspace_id,q.environment_id,q.run_id,q.kind,q.id)=(e.workspace_id,e.environment_id,e.run_id,e.kind,e.id) WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND($4::integer IS NULL OR substring(m.rpc_alias from 5)::integer<=$4) ORDER BY substring(m.rpc_alias from 5)::integer LIMIT 4097 FOR SHARE OF m,p,e,q`,p)).rows;check();
 if(rows.length!==metadata.length)fail('ORIGINAL_DRAIN_PRIVATE_RPC_MISSING');const wires:DrainWire[]=[];let previous=0;
 for(let i=0;i<metadata.length;i++){const m=metadata[i],r=rows[i],ordinal=Number(String(m.rpc_alias).slice(4));if(!/^rpc-[1-9][0-9]{0,3}$/.test(m.rpc_alias)||ordinal!==previous+1||m.epoch>epoch||canonical(m)!==canonical({wire_hash:r.wire_hash,rpc_alias:r.rpc_alias,action:r.action,epoch:r.epoch,sender:r.sender,request_fingerprint:r.request_fingerprint,control_alias:r.control_alias}))fail('DRAIN_FRONTIER_SOURCE_MISMATCH');previous=ordinal;
  if(typeof r.raw_rpc_id!=='string'||r.raw_rpc_id.length<1||r.raw_rpc_id.length>36||/[\x00-\x1f\x7f]/.test(r.raw_rpc_id)||hash(r.raw_rpc_id)!==m.wire_hash)fail('ORIGINAL_DRAIN_PRIVATE_RPC_MISSING');
  const row:StoredRow={kind:r.source_kind,id:r.source_id,epoch:r.source_epoch,fingerprint:r.source_fingerprint,semantics:r.source_semantics,byteLength:Number(r.source_bytes),payload:r.source_payload},ref=source(row,'RetainedPort'),body={action:m.action,epoch:m.epoch,sender:m.sender,requestFingerprint:m.request_fingerprint,controlAlias:m.control_alias};
  if(row.kind!=='WireIdentity'||row.id!==m.rpc_alias||row.epoch!==m.epoch||row.semantics!=='PrivateBinding'||hash(body)!==row.fingerprint||canonical(body)!==canonical(row.payload))fail('DRAIN_FRONTIER_SOURCE_MISMATCH');
  const member=drainMember({wireHash:m.wire_hash,rpcAlias:m.rpc_alias,...body,source:ref},m.epoch);if(m.epoch===epoch)wires.push(member);
 }
 const fingerprint=frontierDigest(wires,epoch);if(fixed&&(fixed.frontier!==previous||fixed.wireCount!==wires.length||fixed.frontierFingerprint!==fingerprint))fail('DRAIN_FRONTIER_FINGERPRINT_MISMATCH');check();return freeze({frontier:previous,wireCount:wires.length,frontierFingerprint:fingerprint,wires});
}
