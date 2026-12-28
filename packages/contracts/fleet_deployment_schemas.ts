const text = {type: 'string'};
const count = {type: 'integer', minimum: 1, maximum: 10};
const revision = {type: 'integer', minimum: 1, maximum: 2147483646};
const state = {enum: ['Queued', 'Running', 'Paused', 'Stopped', 'Complete', 'Partial']};
const nullable = {type: ['string', 'null']};
const object = (properties: Record<string, unknown>) => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false
});
const items = (item: unknown) => ({type: 'array', minItems: 1, maxItems: 10, items: item});
const station = {modelRevisionId: text, targetRevisionId: text};
export const deploymentPlanBody = object({
  prefix: {type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9_.-]{0,60}$'},
  count, siteId: text, siteRevision: revision, ...station
});
const fingerprint = {type: 'string', pattern: '^[a-f0-9]{64}$'};
export const deploymentCreateBody = object({plan: deploymentPlanBody, fingerprint});
export const deploymentChangeBody = object({revision});
const receipt = {id: text, state, revision};
const update = object(receipt);
export const DEPLOYMENT_RESPONSES = {
  'fleetDeployments.preview': object({
    plan: deploymentPlanBody, fingerprint, ready: {type: 'boolean'},
    createsConnections: {const: false}, onlineSlotsAvailable: {type: 'integer', minimum: 0, maximum: 10},
    items: items(object({ordinal: count, identity: text, ...station, available: {type: 'boolean'}}))
  }),
  'fleetDeployments.create': object({...receipt, count}),
  'fleetDeployments.get': object({
    ...receipt, plan: deploymentPlanBody, createdAt: text, updatedAt: text,
    items: items(object({ordinal: count, identity: text, state: {enum: ['Queued', 'Created', 'Failed', 'Stopped']},
      stationId: nullable, errorCode: nullable}))
  }),
  'fleetDeployments.pause': update, 'fleetDeployments.resume': update,
  'fleetDeployments.stop': update, 'fleetDeployments.retry': update
};
