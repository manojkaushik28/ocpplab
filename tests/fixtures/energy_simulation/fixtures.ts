import {ENERGY_PLAN_REVISION,type EnergyPlan}from'../../../packages/contracts/energy_simulation';
export function vehicle(id='EV-1',connectorId='C-1'){return{id,connectorId,arrivalSeconds:0,arrivalSpreadSeconds:0,departureSeconds:60,capacityWh:100,initialWh:0,targetWh:100,maxPowerW:7000,curve:[{fromBasisPoints:0,limitW:7000}]};}
export function plan():any{return{format:ENERGY_PLAN_REVISION,flow:'ChargeOnly',seed:1,durationSeconds:60,stepSeconds:10,siteLimitW:10000,connectors:[{id:'C-1',limitW:7000},{id:'C-2',limitW:7000}],vehicles:[vehicle(),vehicle('EV-2','C-2')]};}
export const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
