/** Original command authorization for the private runtime core. No request-supplied authority. */
import {OwnedResourceScope} from './runtime-authority';
import type {OwnedRuntimeBinding} from './owned-runtime';
import type {DatabaseFactory} from './source/postgres';
import {SourceFault} from './source/types';
import {sameContext,commandAuthorityBinding,OPERATIONS,type AuthorityPort,type GuardStage,type Context,type CommandAuthorityBinding} from './types';
import {requireCompiledWrite} from './authority/capture';
import {compiledCatalog} from './authority/authority';
import type {CatalogPort,Operation} from './authority/ports';
export class RetainedRuntimeAuthority implements AuthorityPort {
 private readonly resources:OwnedResourceScope;
 constructor(database:DatabaseFactory,private readonly owned:OwnedRuntimeBinding,private readonly catalog:CatalogPort=compiledCatalog){
  if(typeof owned?.original!=='function')throw new SourceFault('MANDATORY_ORIGINAL_RUNTIME_PORT');this.resources=new OwnedResourceScope(database,owned,catalog);
 }
 async assert(operation:string,capability:'write',stage:GuardStage,context:Context,input:CommandAuthorityBinding){
  if(capability!=='write'||!Object.values(OPERATIONS).includes(operation as any)||!['Admit','Prewrite','Receive','ReplyWritten','Effect','Deferred'].includes(stage))throw new SourceFault('RUNTIME_AUTHORITY_SUBJECT_INVALID');
  requireCompiledWrite(operation as Operation,this.catalog);
  const ticket=this.owned.original(),binding=commandAuthorityBinding(input);if(!sameContext(context,ticket.context))throw new SourceFault('ORIGINAL_RUNTIME_CONTEXT_REQUIRED');
  const current=this.resources.scope(ticket);
  const original={context:ticket.context,executionFence:ticket.executionFence,sourceFingerprint:ticket.sourceFingerprint};
  await current.repository.active(original,'Command',binding,stage,current.wireEpoch,async(_client,source)=>{
   const command=await source.command(binding.coreId);
   if(!command||command.epoch!==binding.epoch||command.sourceFingerprint!==ticket.sourceFingerprint||command.operation!==operation||OPERATIONS[command.action]!==operation)throw new SourceFault('ORIGINAL_RUNTIME_OPERATION_MISMATCH');
  });
 }
}
