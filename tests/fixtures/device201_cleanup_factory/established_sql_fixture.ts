/** TEST ONLY controlled classification; delegates fixed SQL to actual EstablishedAuthority with explicit controlled registry dependency. */
import {EstablishedAuthority as ActualEstablishedAuthority} from '../../../apps/api/device201/authority/established_ports';
import type {AuthoritySnapshot,LiveAuthorityPort} from '../../../apps/api/device201/authority/ports';
export class EstablishedAuthority implements LiveAuthorityPort{
 readonly classification='ControlledFixture' as const;private actual:ActualEstablishedAuthority;
 constructor(client:any){this.actual=new ActualEstablishedAuthority(client);}
 scope(original:AuthoritySnapshot){return this.actual.scope(original);}
 checkHuman(original:AuthoritySnapshot,admin:boolean){return this.actual.checkHuman(original,admin);}
 humanProof(original:AuthoritySnapshot){return this.actual.humanProof(original);}
 credential(original:AuthoritySnapshot){return this.actual.credential(original);}
 serviceOwner(principal:string){return this.actual.serviceOwner(principal);}
 nowMs(){return this.actual.nowMs();}
}
