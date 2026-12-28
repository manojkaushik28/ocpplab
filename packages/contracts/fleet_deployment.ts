import {ControlError, stationInput, type StationInput} from './local';

export const MAX_DEPLOYMENT_ITEMS = 10;
export type DeploymentPlan = Readonly<{
  prefix: string;
  count: number;
  siteId: string;
  siteRevision: number;
  modelRevisionId: string;
  targetRevisionId: string;
}>;

export type DeploymentItem = Readonly<StationInput & { ordinal: number }>;
export type DeploymentState = 'Queued' | 'Running' | 'Paused' | 'Stopped' | 'Complete' | 'Partial';
export type DeploymentItemState = 'Queued' | 'Created' | 'Failed' | 'Stopped';

function invalidPlan(): never {
  throw new ControlError(400, 'VALIDATION_FAILED', 'Choose an active site, saved model, internal target and 1–10 station identities.');
}

export function deploymentPlan(value: unknown): DeploymentPlan {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalidPlan();
  const fields = ['prefix', 'count', 'siteId', 'siteRevision', 'modelRevisionId', 'targetRevisionId'];
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== fields.length || !fields.every(field => Object.hasOwn(input, field))) {
    return invalidPlan();
  }
  const {prefix, count, siteId, siteRevision} = input;
  if (typeof prefix !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,60}$/.test(prefix)) return invalidPlan();
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > MAX_DEPLOYMENT_ITEMS) return invalidPlan();
  if (typeof siteId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(siteId)) return invalidPlan();
  if (typeof siteRevision !== 'number' || !Number.isSafeInteger(siteRevision) || siteRevision < 1 || siteRevision > 2147483646) {
    return invalidPlan();
  }
  const {modelRevisionId, targetRevisionId} = stationInput({
    identity: prefix + '-01',
    modelRevisionId: input.modelRevisionId,
    targetRevisionId: input.targetRevisionId
  });
  return Object.freeze({prefix, count, siteId, siteRevision, modelRevisionId, targetRevisionId});
}

export function deploymentItems(plan: DeploymentPlan): readonly DeploymentItem[] {
  const {prefix, count, modelRevisionId, targetRevisionId} = deploymentPlan(plan);
  return Object.freeze(Array.from({length: count}, (_, index) => {
    const ordinal = index + 1;
    const identity = prefix + '-' + String(ordinal).padStart(2, '0');
    return Object.freeze({ordinal, ...stationInput({identity, modelRevisionId, targetRevisionId})});
  }));
}
