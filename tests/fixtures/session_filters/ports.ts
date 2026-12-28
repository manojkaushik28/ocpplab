export const api='/v1/workspaces/owned/environments/local',base='/w/owned/e/local';
export const calls:{path:string;options:RequestInit}[]=[];
export let reply:(path:string,options:RequestInit)=>Promise<any>=async()=>({});
export function setReply(fn:typeof reply){reply=fn;calls.length=0;}
export const authRequest=(path:string,options:RequestInit={})=>{calls.push({path,options});return reply(path,options);};
export const guards:string[]=[];export let denyAt=0;
export function guardReset(n=0){guards.length=0;denyAt=n;}
export const verifyScope=async()=>{guards.push('scope');if(denyAt===guards.length)throw Object.assign(new Error('CONTROLLED_ACCESS_DENIED'),{status:403});};
export const assertCurrentOperation=async(_client:any,_scope:any,op:string)=>{guards.push(op);if(denyAt===guards.length)throw Object.assign(new Error('CONTROLLED_ACCESS_DENIED'),{status:403});};
export const mayExport=async()=>false;
export const audit=async()=>{throw Error('NO_EXPORT_IN_LIST_CONTROLS');};
export const sessionCostMarkup=()=>'';
export const bindSessionCost=()=>{throw Error('COST_CONTROLS_NOT_ENABLED');};
