/** Test-only live-policy doubles, never OAuth or established account proof. */
import {EstablishedAuthority as Base,authFixture} from '../device201_session_source/auth_fixture';
export const policy=new Map<string,{membershipRevision?:number;role?:'Viewer'|'Operator';acr?:string;security?:number}>();
export class EstablishedAuthority extends Base{
 async scope(s:any){const v=await super.scope(s),p=policy.get(s.principal);return {...v,...(p?.membershipRevision!==undefined?{membershipRevision:p.membershipRevision}:{}),...(p?.role?{role:p.role}:{}),...(p?.acr?{acr:p.acr}:{})} as any;}
 humanProof(s:any){const v=super.humanProof(s),p=policy.get(s.principal);return v?{...v,...(p?.security!==undefined?{securityRevision:p.security}:{})}:null;}
}
export {authFixture};
