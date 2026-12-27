/** Concrete retained Step composition; the actor's exact active branch remains
 * open until original Step outcome AND named case boundary are retained. */
import type {DatabaseFactory} from '../source/postgres';import type {OwnedRuntimeBinding} from '../owned-runtime';import type {PrivateIdentityEvidencePort} from '../identity-owned';import {RetainedStepAdmission} from '../runtime-authority';import {PgStepOutcomes} from '../steps/postgres';import type {StepAdmissionPort,RuntimeTicket,OriginalStepRef,AdmittedStep} from '../runtime-ports';import type {CatalogPort} from '../authority/ports';import {compiledCatalog} from '../authority/authority';import {StepCaseBoundaryWriter} from './step-case-writer';import {PlannedResourceGate} from './case-gate';
export class AssessedStepPort implements StepAdmissionPort{
 private admissions:RetainedStepAdmission;private outcomes:PgStepOutcomes;private boundary:StepCaseBoundaryWriter;private planned:PlannedResourceGate;
 constructor(database:DatabaseFactory,owned:OwnedRuntimeBinding,identity:PrivateIdentityEvidencePort,catalog:CatalogPort=compiledCatalog){this.admissions=new RetainedStepAdmission(database,owned,catalog);this.outcomes=new PgStepOutcomes(database,owned,identity,catalog);this.boundary=new StepCaseBoundaryWriter(database,owned,catalog);this.planned=new PlannedResourceGate(database,owned,catalog);}
 async claim(t:RuntimeTicket,r:OriginalStepRef,epoch:number){await this.planned.require(t,'ManualStep',r);return this.admissions.claim(t,r,epoch);}
 original(t:RuntimeTicket,r:OriginalStepRef){return this.admissions.original(t,r);}
 enter(t:RuntimeTicket,a:AdmittedStep){return this.outcomes.enter(t,a);}
 async finish(t:RuntimeTicket,a:AdmittedStep,result:Parameters<StepAdmissionPort['finish']>[2]){const source=await this.outcomes.finish(t,a,result);await this.boundary.afterStep(t,a,source);return source;}
}
