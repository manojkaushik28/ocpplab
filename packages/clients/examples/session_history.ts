import type {Client, SessionHistoryDetail, RunReportDownload} from '@ev-lab/client';

export async function* inspectSessions(
  lab: Client, runId: string, range: {from?: string; to?: string} = {}, signal?: AbortSignal
): AsyncGenerator<SessionHistoryDetail> {
  const selectedRange = {...range};
  for await (const page of lab.sessionHistory.pages({
    runId, runState: 'Passed', transactionState: 'Stop acknowledged', limit: 25
  }, signal)) {
    for (const attempt of page.items) {
      // A null point value is unknown, not zero. Do not rewrite the DTO.
      yield await lab.sessionHistory.get(attempt.id, selectedRange, signal);
    }
  }
}

export async function inspectRun(lab: Client, runId: string): Promise<RunReportDownload | null> {
  // Optional separate export: requires runs.report, not just session reads.
  for await (const page of lab.sessionHistory.pages({
    runId, runState: 'Passed', transactionState: 'Stop acknowledged', limit: 25
  })) {
    if (page.items.length) return lab.runs.downloadReport(runId);
  }
  return null;
}
