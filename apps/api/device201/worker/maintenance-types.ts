/** Original queue lifecycle only. No actor/fence/authority is accepted from a request DTO. */
import type {Client} from 'pg';
import type {Scope} from '../../store';
import type {DatabaseFactory} from '../source/postgres';
import {OPERATIONS} from '../../../../packages/contracts/catalog';
import {SourceFault} from '../source/types';
import {freeze} from '../types';
export type QueueKey=Readonly<{workspaceId:string;environmentId:string;runId:string}>;
export type QueueOperation='deviceRuns201.cancel';
export interface QueueCatalog{readonly classification:'CompiledCatalog'|'ControlledFixture';find(operation:'deviceRuns201.cancel'|'deviceRuns201.create'|'deviceTests201.create'):Readonly<{id:string;method:string;path:string;capability:string}>|null;}
export const queueCompiledCatalog:QueueCatalog=Object.freeze({classification:'CompiledCatalog',find:(operation:'deviceRuns201.cancel'|'deviceRuns201.create'|'deviceTests201.create')=>OPERATIONS.find(o=>o.id===operation)??null});
export function queueReleased(catalog:QueueCatalog,operation?:QueueOperation){if(!catalog||!['CompiledCatalog','ControlledFixture'].includes(catalog.classification)||typeof catalog.find!=='function')throw new SourceFault('QUEUE_CATALOG_AUTHORITY_INVALID');if(catalog.classification==='CompiledCatalog'&&catalog!==queueCompiledCatalog)throw new SourceFault('QUEUE_CATALOG_AUTHORITY_INVALID');const valid=(op:string)=>{const row=catalog.find(op as any);return !!row&&row.id===op&&row.method==='POST'&&row.capability==='write'&&row.path.startsWith('ocpp201-device/');};if(operation?!valid(operation):!valid('deviceRuns201.create')&&!valid('deviceTests201.create'))throw new SourceFault('DEVICE_OPERATION_NOT_RELEASED');}
/** Mandatory actual same-client server gate. It checks account/member/current exact grant,
 * holds policy/grant rows through COMMIT and returns a synchronous clock/registry tail.
 * It must not decide run state; the adapter owns that state transition. */
export interface QueueCancelGate{readonly classification:'ServerCurrentGate'|'ControlledFixture';assertCurrent(client:Client,server:Scope,key:QueueKey,operation:QueueOperation):Promise<Readonly<{checkFresh:()=>void}>>;}
export type QueueOptions=Readonly<{database:DatabaseFactory;catalog?:QueueCatalog;cancelGate?:QueueCancelGate}>;
export type QueueReceipt=Readonly<{format:'local-device201-queue-terminal@1';id:string;profile:'local-ocpp201-device-controls@1';state:'Failed'|'TimedOut'|'Cancelled'|'InfrastructureError';gate:'Blocked';cleanup:'Pending';execution:'NotExecuted';comparisons:'NotEvaluated';finishedAt:string}>;
export function queueKey(input:unknown):QueueKey{if(!input||typeof input!=='object'||Array.isArray(input)||(Object.getPrototypeOf(input)!==Object.prototype&&Object.getPrototypeOf(input)!==null)||Reflect.ownKeys(input).length!==3||Reflect.ownKeys(input).some(k=>typeof k!=='string'||!['workspaceId','environmentId','runId'].includes(k)||!('value'in Object.getOwnPropertyDescriptor(input,k)!)))throw new SourceFault('QUEUE_KEY_INVALID');const v=input as Record<string,unknown>;for(const k of ['workspaceId','environmentId','runId'])if(typeof v[k]!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(v[k] as string))throw new SourceFault('QUEUE_KEY_INVALID');return freeze({workspaceId:v.workspaceId,environmentId:v.environmentId,runId:v.runId}) as QueueKey;}
export function queueRequestId(value:unknown):asserts value is string{if(typeof value!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(value))throw new SourceFault('QUEUE_SERVER_REQUEST_ID_REQUIRED');}
export function noReturn(value:unknown){if(value!==undefined)throw new SourceFault('QUEUE_CURRENT_TAIL_NOT_SYNCHRONOUS');}
