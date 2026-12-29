import {LabError, requireCompletePass} from '@ev-lab/client';
import type {Client, Run} from '@ev-lab/client';

export interface CiSubmission {
  readonly stationId: string;
  readonly suiteRevisionId: string;
  readonly seed: number;
  readonly provider: string;
  readonly pipelineId: string;
  readonly executionId: string;
  readonly commitSha: string;
  readonly idempotencyKey: string;
}

export async function submitCi(lab: Client, request: CiSubmission): Promise<Run> {
  // Submit once. Preserve this exact request/key after an uncertain response.
  // Labels are caller supplied, never proof of a hosted code-host execution.
  const run = await lab.runs.create({
    stationId: request.stationId,
    suiteRevisionId: request.suiteRevisionId,
    seed: request.seed,
    trigger: {
      kind: 'ci', provider: request.provider, pipelineId: request.pipelineId,
      executionId: request.executionId, commitSha: request.commitSha,
    },
  }, request.idempotencyKey);
  if (!run || typeof run.id !== 'string' || !run.id) {
    throw new LabError('INVALID_RESPONSE', 'CI admission returned no original run ID. Inspect the original execution before replaying.');
  }
  return run;
}

export async function observeCi(
  lab: Client, originalRunId: string, options?: {timeoutMs?: number; signal?: AbortSignal}
): Promise<Run> {
  // Retain the admission receipt first. Observation never submits or cancels.
  const run = await lab.runs.wait(originalRunId, options);
  if (run.id !== originalRunId) {
    throw new LabError('INVALID_RESPONSE', 'The observed run did not match the original CI receipt.');
  }
  // Incomplete evidence, failed cleanup or failed execution is not a CI pass.
  requireCompletePass(run);
  return run;
}
