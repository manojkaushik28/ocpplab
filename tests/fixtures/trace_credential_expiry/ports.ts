/** Controlled account/store ports. No current IAM, DB or authority proof. */
export const developmentAuth=false;
export async function verifyScope(_client:unknown,principal:string,workspaceId:string,environmentId:string,acr:string,authority:string){return{principal,workspaceId,environmentId,acr,authority,role:'Operator',membershipRevision:1};}
export async function assertServiceOwner(principal:string){if(principal!=='owner')throw Error('CONTROLLED_OWNER_MISMATCH');}
export async function checkAuthority(){throw Error('UNEXPECTED_HUMAN_AUTHORITY');}
export function currentHumanAuthorityProof(){return false;}
