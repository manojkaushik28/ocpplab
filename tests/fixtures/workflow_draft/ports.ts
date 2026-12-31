export let base='/w/owned/e/local';
export const api='/v1/workspaces/owned/environments/local';
export const workspace=(value:string)=>{base=value;};
export const authorizedFetch=async()=>{throw Error('NO_SERVICE_ALLOWED');};
const unavailableListeners=new Set<()=>void>();
export function onCurrentAuthUnavailable(listener:()=>void):()=>void{
 unavailableListeners.add(listener);
 return ()=>{unavailableListeners.delete(listener);};
}
