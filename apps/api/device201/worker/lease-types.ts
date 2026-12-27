/** Ownership is not bootstrap, traffic or cleanup proof. Handles have no serializable fields. */
import {performance} from 'node:perf_hooks';
import type {Context} from '../types';
import type {DatabaseFactory} from '../source/postgres';
import type {QueueCatalog,QueueKey} from './maintenance-types';
export type OwnershipHandle=Readonly<Record<never,never>>;
export interface LeaseClock{readonly classification:'HostClock'|'ControlledFixture';wallNowMs():number;monotonicNowMs():number;}
export const HOST_LEASE_CLOCK:LeaseClock=Object.freeze({classification:'HostClock',wallNowMs:()=>Date.now(),monotonicNowMs:()=>performance.now()});
export type OriginalLeaseIdentity=Readonly<{context:Context;executionFence:string;sourceFingerprint:string;startedAt:string;startedAtExact:string}>;
export type StopIntent=Readonly<{cause:'Failed'|'Cancelled'|'TimedOut'|'InfrastructureError';reason:string}>;
export type LeaseObservation=Readonly<{kind:'Renewed'|'Stop';leaseUntilMs:number;runDeadlineWallMs:number;observedWallMs:number;executionObserved:boolean;stop:StopIntent|null}>;
export type LeaseOptions=Readonly<{database:DatabaseFactory;catalog?:QueueCatalog;clock?:LeaseClock}>;
export type LeaseBounds=Readonly<{runDeadlineWallMs:number;deadlineMonotonicMs:number;issuedMonotonicMs:number}>;
export const OWNERSHIP_LIMITS=Object.freeze({pollMs:5000,leaseMs:30000,runMs:300000,lockMs:750,statementMs:1500,transactionMs:3000,emergencyWatchMs:250,emergencyCloseMs:2500});
export interface SupervisorTimers{readonly classification:'HostTimers'|'ControlledFixture';set(callback:()=>void,delayMs:number):unknown;clear(timer:unknown):void;}
export const HOST_SUPERVISOR_TIMERS:SupervisorTimers=Object.freeze({classification:'HostTimers',set:(callback:()=>void,delay:number)=>setTimeout(callback,delay),clear:(timer:unknown)=>clearTimeout(timer as ReturnType<typeof setTimeout>)});
/** Actual factory binding remains unimplemented/unaccepted until its issuer is reviewed.
 * Controlled callbacks cannot produce retained cleanup/result proof. */
export interface OriginalShutdownPort{readonly classification:'ControlledFixture'|'OriginalFactoryBinding';assertOriginal(handle:OwnershipHandle,identity:OriginalLeaseIdentity):void;stopOriginal(handle:OwnershipHandle,requested:StopIntent):Promise<void>;emergencyCloseOriginal(handle:OwnershipHandle,budget:Readonly<{startedMonotonicMs:number;deadlineMonotonicMs:number}>):Promise<void>;}
export type SupervisorView=Readonly<{format:'local-device201-ownership-supervisor@1';phase:'Idle'|'Watching'|'Stopping'|'Stopped';reason:string|null;pollInFlight:boolean;polls:number;requested:StopIntent|null;cleanup:'NotEvaluated'|'Uncertain';proof:'ControlledLifetimePolicy'}>;
export type LeaseRunKey=QueueKey;
