import {performance} from 'node:perf_hooks';
import type {Ocpp201Clock} from '../../packages/contracts/ocpp201_runtime';

/** Native monotonic observations never derive from mutable logical or host time. */
export class NativeOcpp201Clock implements Ocpp201Clock {
 private logical:number;
 private previous=0;
 constructor(epoch:string){
  const value=Date.parse(epoch);
  if(typeof epoch!=='string' || !Number.isSafeInteger(value) || new Date(value).toISOString()!==epoch)throw new Error('OCPP201_LOGICAL_EPOCH_INVALID');
  this.logical=value;this.monotonicNowMs();
 }
 wallNowMs():number{return Date.now();}
 monotonicNowMs():number{
  const value=performance.now();
  if(!Number.isFinite(value) || value<0 || value<this.previous)throw new Error('OCPP201_MONOTONIC_CLOCK_UNAVAILABLE');
  this.previous=value;return value;
 }
 logicalNowMs():number{return this.logical;}
 logicalNowIso():string{return new Date(this.logical).toISOString();}
 advanceLogicalMs(milliseconds:number):void{
  const next=this.logical+milliseconds;
  if(!Number.isSafeInteger(milliseconds) || milliseconds<0 || !Number.isSafeInteger(next) || next>8640000000000000)throw new Error('OCPP201_LOGICAL_ADVANCE_INVALID');
  this.logical=next;
 }
}
