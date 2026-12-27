import {escapeHtml as e} from '../website/src/bridge.js';
export function validationLabel(frame:any):string{
 const kind=frame.validationReference?.kind;
 if(kind==='unsupported-action')return 'No action schema';
 const scope=kind==='payload-schema'?'Payload':kind==='rpc-error-envelope'?'Error envelope':'Recorded verdict';
 return scope+' '+(frame.schemaValid?'valid':'invalid');
}
export function provenanceDetails(frame:any):string{
 const reference=frame.validationReference;
 if(!reference || !frame.captureOrdinal)return '<p class="muted">Legacy capture: connection-local order and exact validation reference were not recorded.</p>';
 const description=reference.kind==='payload-schema'?'Original payload validated against the pinned schema.':reference.kind==='rpc-error-envelope'?'RPC error envelope validation; no action-response payload schema was applied.':'No pinned schema exists for this action.';
 return `<p class="muted">Capture attempt ${e(frame.captureOrdinal)} within this connection. This orders capture attempts; an outbound capture is intent, not proof of delivery. ${e(description)}</p>`+
 `<dl><div class="kv"><dt>Validation revision</dt><dd class="mono" style="overflow-wrap:anywhere">${e(reference.revision)}</dd></div><div class="kv"><dt>Baseline</dt><dd class="mono" style="overflow-wrap:anywhere">${e(reference.baseline)}</dd></div>${reference.schemaId?`<div class="kv"><dt>Schema ID</dt><dd class="mono" style="overflow-wrap:anywhere">${e(reference.schemaId)}</dd></div><div class="kv"><dt>Artifact SHA-256</dt><dd class="mono" style="overflow-wrap:anywhere">${e(reference.schemaSha256)}</dd></div>`:''}${frame.schemaFaultCode?`<div class="kv"><dt>Original payload fault</dt><dd>${e(frame.schemaFaultCode)}</dd></div>`:''}</dl>`;
}
