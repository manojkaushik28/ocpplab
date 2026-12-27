/** Trusted composition seams, not public request fields or permission flags. */
import type {Client} from 'pg';import type {FamilyRows,TerminalHeader,Plan,DeviceResult} from './types';
export type ResultTicket=Readonly<{context:TerminalHeader['context'];executionFence:string;sourceFingerprint:string}>;
export type ResultFreshTail=Readonly<{checkFresh:()=>void}>;
export interface ResultAuthorityPort{assertCurrent(client:Client,ticket:ResultTicket,stage:'Before'|'AfterRead'|'BeforeCommit'):Promise<ResultFreshTail>;}
export type LoadedResultSource=Readonly<{header:TerminalHeader;families:readonly FamilyRows[];plan:Plan|null}>;
export interface ResultSourceLoader{load(client:Client,ticket:ResultTicket):Promise<LoadedResultSource>;evaluate(client:Client,ticket:ResultTicket,loaded:LoadedResultSource):Promise<DeviceResult>;assertUnchanged(client:Client,ticket:ResultTicket,loaded:LoadedResultSource):Promise<ResultFreshTail>;}
export interface ResultCatalog{readonly classification:'CompiledCatalog'|'ControlledFixture';find(id:string):Readonly<{id:string;method:string;path:string;capability:string}>|null;}
export type ResultDatabase=<T>(body:(client:Client)=>Promise<T>)=>Promise<T>;
export type ResultReceipt=Readonly<{format:'local-device201-result-receipt@1';fingerprint:string;inventoryFingerprint:string|null;gate:DeviceResult['gate'];comparisonCount:number;commonState?:'Passed'|'Failed'|'Cancelled'|'TimedOut'|'InfrastructureError'}>;
