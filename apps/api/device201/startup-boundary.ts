/** Error-only weak diagnostic metadata. Never authority, source, time or state. */
export const STARTUP_BOUNDARIES=Object.freeze([
 'OriginalSupervisorStartCall','OriginalSupervisorStartAwait',
 'RuntimeStartCall','RuntimeStartTrackedWork','RuntimeStartWork',
 'RuntimeFirstExecution','RuntimeIdentityBind','RuntimeIdentityCurrent',
 'RuntimeInitialPair','RuntimeBoot','RuntimeBootRetryWait','RuntimeBootRetryCurrent',
 'RuntimeInitialStatus','RuntimeCreateActors','RuntimeReadyTransition',
 'RuntimeFailureBlock','RuntimeFailureTranslation',
] as const);
export type StartupBoundary=typeof STARTUP_BOUNDARIES[number];
const recorded=new WeakMap<object,StartupBoundary>();
function key(value:unknown):value is object{return value!==null&&(typeof value==='object'||typeof value==='function');}
/** No reflection/property access/coercion on the thrown value. Noexcept. */
export function recordStartupBoundary(error:unknown,phase:unknown):void{
 try{if(key(error)&&typeof phase==='string'&&(STARTUP_BOUNDARIES as readonly string[]).includes(phase)&&!recorded.has(error))recorded.set(error,phase as StartupBoundary);}catch{/* Diagnostics cannot replace any failure. */}
}
export function startupBoundary(error:unknown):StartupBoundary|'Unavailable'{
 try{return key(error)?recorded.get(error)??'Unavailable':'Unavailable';}catch{return'Unavailable';}
}
/** Existing fault conversion stays intact. Copy only our closed weak enum,
 * never properties, code, body, stack or message from either thrown value. */
export function forwardStartupBoundary(original:unknown,forwarded:unknown):void{
 try{const phase=startupBoundary(original);if(phase!=='Unavailable')recordStartupBoundary(forwarded,phase);}catch{/* Noexcept even under hostile prototype changes. */}
}
