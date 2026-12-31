/** Controlled UI notifications only; no HTTP, current IAM or source proof. */
const listeners=new Set<()=>void>();
export function onCurrentAuthUnavailable(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
export function loseAccess(){for(const fn of listeners)fn();}
export async function requestDeviceJournal():Promise<never>{throw Error('NO_AUTOMATIC_JOURNAL_IO');}
