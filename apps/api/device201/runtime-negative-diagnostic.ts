/** Pure negative classification. Ephemeral observation stays unchanged; no capture proof. */
import type {Ocpp201WireObservation} from '../../../packages/contracts/ocpp201_runtime';
import type {DiagnosticPort} from './runtime-ports';
export function negativeDiagnosticInput(o:Ocpp201WireObservation):Parameters<DiagnosticPort['record']>[1]|null{
 const roleRejected=o.reason==='ACTION_NOT_SELECTED_FOR_ROLE'&&(o.direction==='Inbound'&&o.stage==='Received'&&o.frame?.[0]===2||o.direction==='Outbound'&&o.stage==='Written'&&o.frame?.[0]===4);
 const schemaError=o.reason==='SCHEMA_REJECTED'&&o.direction==='Outbound'&&o.stage==='Written'&&o.frame?.[0]===4;
 if(o.stage!=='Rejected'&&o.stage!=='Ignored'&&!roleRejected&&!schemaError)return null;
 const ignored=o.stage==='Ignored';
 return {code:ignored?'TRANSPORT_IGNORED':'TRANSPORT_REJECTED',severity:ignored?'Info':'Blocking',wireEpoch:o.epoch,action:null,captureStage:ignored?'Ignored':'Rejected'};
}
