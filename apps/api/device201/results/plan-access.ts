/** Plan-specific typed facade over the same closed current resource policy. */
import type {Client} from 'pg';import type {Scope} from '../../store';
import {compiledDeviceResourceCatalog,requireDeviceResourceOperation,requireCurrentDeviceResourceAccess,type DeviceResourceCatalog,type DeviceResourceAccess} from './resource-access';
export type PlanOperation='devicePlans201.create'|'devicePlans201.list'|'devicePlans201.get';
export type PlanCatalog=DeviceResourceCatalog<PlanOperation>;
export type PlanAccess=DeviceResourceAccess;
export const compiledPlanCatalog:PlanCatalog=compiledDeviceResourceCatalog;
export function requirePlanOperation(operation:PlanOperation,catalog:PlanCatalog=compiledPlanCatalog){return requireDeviceResourceOperation(operation,catalog);}
export function requireCurrentPlanAccess(client:Client,scope:Scope,operation:PlanOperation,catalog:PlanCatalog=compiledPlanCatalog):Promise<PlanAccess>{return requireCurrentDeviceResourceAccess(client,scope,operation,catalog);}
