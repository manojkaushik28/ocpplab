/** Exact public transport budgets. These do not alter protocol/actor clocks. */
export const DEVICE_JOURNAL_OPERATION='deviceResults201.journal' as const;
export const DEVICE_JOURNAL_RESPONSE_BYTES=16777216;
const payloadOperations=['traceImports.validateCreate','traceImports.projection','traceImports.reviewProjection','traceImports.exportProjection'];
/** Preserve each caller's existing limit for every other operation. */
export function operationResponseBytes(operationId:string,existingLimit:number):number{
 return payloadOperations.includes(operationId)?33587200:operationId===DEVICE_JOURNAL_OPERATION?DEVICE_JOURNAL_RESPONSE_BYTES:operationId==='traceImports.get'?33570880:operationId==='traceImports.export'?16777216:existingLimit;
}

/** Original plan definitions already have a64KiB metadata bound; command
 * intents remain16KiB. This never raises any protocol wire limit. */
export function operationRequestBytes(operationId:string,existingLimit:number):number{return operationId==='traceImports.validateCreate'?33554944:operationId==='devicePlans201.create'?65536:operationId==='traceImports.create'?33554496:existingLimit;}
