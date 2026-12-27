// Explicit local R0 contracts. These do not enable hosted identities or protocol execution.
export type Role = 'Administrator' | 'Operator' | 'Viewer';
// Principals are application user IDs; seed names are accepted only by localIdentity.
export type Identity = string;
export type StationInput = { identity: string; modelRevisionId: string; targetRevisionId: string };

export class ControlError extends Error {
  constructor(public status: number, public code: string, message: string,
              public fieldErrors: Record<string, string> = {}) { super(message); }
}

export function requireObject(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ControlError(400, 'VALIDATION_FAILED', 'Expected a JSON object.');
  }
  return input as Record<string, unknown>;
}

export function localIdentity(input: unknown): Identity {
  const value = requireObject(input);
  if (Object.keys(value).length !== 1 || typeof value.identity !== 'string' ||
      !['admin', 'engineer', 'viewer'].includes(value.identity)) {
    throw new ControlError(400, 'VALIDATION_FAILED', 'Select a seeded local identity.',
                           { identity: 'Use admin, engineer or viewer.' });
  }
  return value.identity as Identity;
}

export function stationInput(input: unknown): StationInput {
  const value = requireObject(input);
  const fields = ['identity', 'modelRevisionId', 'targetRevisionId'];
  if (Object.keys(value).some(key => !fields.includes(key))) {
    throw new ControlError(400, 'VALIDATION_FAILED', 'Unknown station fields.');
  }
  const errors: Record<string, string> = {};
  if (typeof value.identity !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(value.identity)) {
    errors.identity = 'Use 1–64 letters, digits, underscores, dots or hyphens.';
  }
  for (const field of ['modelRevisionId', 'targetRevisionId']) {
    if (typeof value[field] !== 'string' || (value[field] as string).length < 1 ||
        (value[field] as string).length > 128) errors[field] = 'A saved revision is required.';
  }
  if (Object.keys(errors).length) throw new ControlError(400, 'VALIDATION_FAILED', 'Invalid station.', errors);
  return { identity: value.identity as string, modelRevisionId: value.modelRevisionId as string,
           targetRevisionId: value.targetRevisionId as string };
}

export function idempotencyKey(value: string | undefined): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_.:-]{1,128}$/.test(value)) {
    throw new ControlError(400, 'VALIDATION_FAILED', 'A valid Idempotency-Key is required.');
  }
  return value;
}

export function mayWrite(role: Role): boolean {
  return role === 'Administrator' || role === 'Operator';
}

export function stationCanonicalBody(input: StationInput): string {
  return JSON.stringify({ identity: input.identity, modelRevisionId: input.modelRevisionId,
                         targetRevisionId: input.targetRevisionId });
}
