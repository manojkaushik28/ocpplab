/** Ignored integration proposal; mandatory trusted ports, no route/default repository. */
import type {Client} from 'pg';
import type {Transaction,PrivateIdentityPort,ValidatorPort} from '../source/types';
import type {RuntimeTicket,CleanupPort,DrainRef} from '../runtime-ports';
import type {AsyncDeviceRuntime} from '../runtime';
import type {DrainSeal} from './drain-policy';
export type BeginDrain=Parameters<CleanupPort['begin']>[1];
export type CleanupSubject=Readonly<{stage:'Begin'|'Observe'|'Finish';request:BeginDrain|null;reference:DrainRef|null;original:DrainSeal|null}>;
export type CleanupTransaction=Readonly<{
 client:Client;source:Transaction;
 /** SAME transaction: original fence, persisted deadline, source/profile/reservation. False permits uncertainty-only metadata after source loss. */
 recheck:(requireOriginalSource:boolean,original:DrainSeal|null)=>Promise<void>;
 /** Only Begin normalcaps: independently resolve original Reset/Step, exact immutable resource/owner/generation, current grants after awaits. */
 assertOrigin:(request:BeginDrain)=>Promise<void>;
 /** Register synchronous owned snapshot assertion AFTER final asynchronous source/fence/authority checks, immediately before COMMIT. */
 beforeCommit:(check:{assertCurrent:()=>Promise<void>;checkFresh:()=>void})=>void;
}>;
export interface CleanupTransactions{
 readonly classification:'RetainedPort';
 /** Own BEGIN/COMMIT; workspace lock, original-fence cleanup lock before/after body. Mandatory subject-specific guards and registered final tails. */
 scoped<T>(ticket:RuntimeTicket,subject:CleanupSubject,body:(tx:CleanupTransaction)=>Promise<T>):Promise<T>;
}
export type OwnedCleanupSnapshot=ReturnType<AsyncDeviceRuntime['ownedSnapshot']>;
export interface OwnedCleanupProducer{
 readonly classification:'OwnedRuntime';
 /** Factory closure calls SAME Runtime.ownedSnapshot(EXACT original ticket OBJECT); no caller facts. */
 snapshot(ticket:RuntimeTicket):OwnedCleanupSnapshot;
}
export type CleanupDependencies=Readonly<{transactions:CleanupTransactions;producer:OwnedCleanupProducer;validator:ValidatorPort;identities:PrivateIdentityPort}>;
