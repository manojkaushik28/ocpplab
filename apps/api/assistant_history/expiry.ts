import {performance} from 'node:perf_hooks';
import {ControlError} from '../../../packages/contracts/local';
export type ExpiryAnchor={wall:number;mono:number};
export function expiryAnchor():ExpiryAnchor{return{wall:Date.now(),mono:performance.now()};}
/** Private request-local receipt of actual DB remaining duration, never a grant. */
export function expiryCheck(raw:unknown,start:ExpiryAnchor):()=>void{
 const remaining=typeof raw==='string'&&/^[0-9]+$/.test(raw)?Number(raw):typeof raw==='number'?raw:NaN;
 let lastWall=start.wall,lastMono=start.mono,denied=false;
 return()=>{
  const now=expiryAnchor();
  if(denied||!Number.isSafeInteger(remaining)||remaining<=0||![start.wall,start.mono,now.wall,now.mono].every(v=>Number.isFinite(v)&&v>=0)||now.wall<lastWall||now.mono<lastMono||now.wall-start.wall>=remaining||now.mono-start.mono>=remaining)denied=true;
  lastWall=now.wall;lastMono=now.mono;
  if(denied)throw new ControlError(404,'NOT_FOUND','Conversation not found.');
 };
}
