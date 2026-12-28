/** Controlled authorization/evidence boundary only; no real IAM/DB/model grant. */
export const events:string[]=[];
export async function verifyScope(_c:unknown,principal:string,workspaceId:string,environmentId:string,acr?:string,authority?:string){events.push('scope');return{principal,workspaceId,environmentId,acr,authority,role:'Operator',membershipRevision:1};}
export async function checkAuthority(){events.push('account');}
export async function audit(){events.push('audit');}
export function assistantStatus(){return{enabled:false};}
export async function selectAssistantEvidence(){return{evidence:[],presentation:{}};}
export async function getAssistantJob(){return{state:'Succeeded',evidenceAvailable:true,answer:{answer:'Controlled existing answer',citationIds:[],generated:true},presentation:null,citations:[],reason:null};}
