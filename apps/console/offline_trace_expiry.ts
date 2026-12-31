/** Clear-only display budget. Never grants read/export authority. */
export type TraceDisplayClock=Readonly<{wall:number;monotonic:number}>;
export type TraceDisplayBudget=Readonly<{expiresAt:number;remaining(now:TraceDisplayClock):number}>;
export function traceDisplayBudget(expiresAt:string,observed:TraceDisplayClock):TraceDisplayBudget{
 const deadline=Date.parse(expiresAt),wall=observed.wall,monotonic=observed.monotonic,budget=deadline-wall;
 return Object.freeze({expiresAt:deadline,remaining(now:TraceDisplayClock){
  if(![deadline,wall,monotonic,budget,now.wall,now.monotonic].every(Number.isFinite)||now.monotonic<monotonic)return 0;
  return Math.max(0,Math.min(deadline-now.wall,budget-Math.max(0,now.wall-wall,now.monotonic-monotonic)));
 }});
}
