import type {Client, TraceImportList, TraceImportDetail, TraceImportRecord, TraceEnvelopeDownload} from '@ev-lab/client';

export function inspectTraceWindow(lab: Client, signal?: AbortSignal): Promise<TraceImportList> {
  // One current 200-record window. truncated=true is not a complete inventory.
  // There is no cursor continuation to invent or automatically repeat.
  return lab.traceImports.list(signal);
}

export function inspectTrace(lab: Client, originalId: string, signal?: AbortSignal): Promise<TraceImportDetail> {
  // Fresh traceImports.get read; bodies are omitted, never wire-schema validated.
  return lab.traceImports.get(originalId, signal);
}

export function exportSelectedTrace(
  lab: Client, selected: TraceImportRecord, signal?: AbortSignal
): Promise<TraceEnvelopeDownload> {
  // Separate traceImports.export grant + current entitlement; metadata grants nothing.
  // selectedRevision labels the selection, not a new revision/authorization receipt.
  return lab.traceImports.download(selected, signal);
}
