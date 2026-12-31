export const api='/v1/workspaces/owned/environments/local',base='/w/owned/e/local';
export const calls:{path:string;options:RequestInit}[]=[];
export let reply:(path:string,options:RequestInit)=>Promise<any>=async()=>({items:[]});
export function setReply(fn:typeof reply){reply=fn;calls.length=0;}
export let account={identity:'owned-operator',role:'Operator',environmentId:'local'};
export function useAccount(changes:Partial<typeof account>={}){account={identity:'owned-operator',role:'Operator',environmentId:'local',...changes};}
export const authRequest=(path:string,options:RequestInit={})=>{
 calls.push({path,options});
 if(path==='/api/auth/session')return Promise.resolve({identity:account.identity});
 if(path===api)return Promise.resolve({workspaceId:'owned',environmentId:account.environmentId,role:account.role});
 return reply(path,options);
};
const listeners=new Set<()=>void>();
export const onCurrentAuthUnavailable=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export function authLost(){for(const f of [...listeners])f();}
