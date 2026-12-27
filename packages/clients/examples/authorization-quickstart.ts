import {Client,requireCompletePass,type RunAdmission} from '@ev-charging-lab/client';

type Configuration=ConstructorParameters<typeof Client>[0];
type AuthorizationQuickstartInput={
 stationId:string;suiteRevisionId:string;seed:number;
 authorizationSelection:{catalogRevisionId:string;alias:string};
};

/** Original local example; caller supplies an explicitly scoped test credential. */
export async function runAuthorizationQuickstart(config:Configuration,input:AuthorizationQuickstartInput,key:string){
 const client=new Client(config);
 const admission:RunAdmission={
  stationId:input.stationId,suiteRevisionId:input.suiteRevisionId,seed:input.seed,
  authorizationSelection:{catalogRevisionId:input.authorizationSelection.catalogRevisionId,alias:input.authorizationSelection.alias},
 };
 const accepted=await client.runs.create(admission,key);
 const result=await client.waitRun(accepted.id,{timeoutMs:12000});
 requireCompletePass(result);
 return result;
}
