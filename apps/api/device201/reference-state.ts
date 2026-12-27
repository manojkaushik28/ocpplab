import {Reference201State} from '../reference_csms201';
import type {Ocpp201InternalAction,Ocpp201Object,Ocpp201ReplyPlan} from '../../../packages/contracts/ocpp201_runtime';
export class DeviceConnectionReference extends Reference201State{
 async handle(action:Ocpp201InternalAction,payload:Ocpp201Object):Promise<Ocpp201ReplyPlan>{if(action==='TransactionEvent'){const p=payload as any;const valid=p.eventType==='Started'&&p.triggerReason==='Authorized'&&!p.transactionInfo?.stoppedReason||p.eventType==='Updated'&&p.triggerReason==='MeterValuePeriodic'&&!p.transactionInfo?.stoppedReason||p.eventType==='Ended'&&(p.triggerReason==='StopAuthorized'&&p.transactionInfo?.stoppedReason==='Local'||p.triggerReason==='ResetCommand'&&p.transactionInfo?.stoppedReason==='ImmediateReset'||p.triggerReason==='EVDeparted'&&p.transactionInfo?.stoppedReason==='EVDisconnected');if(!valid)return {kind:'Error',code:'PropertyConstraintViolation'};}return super.handle(action,payload);}
}
