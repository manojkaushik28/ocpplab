import type {Client} from 'pg';
import type {Scope} from '../store';
import type {HistoryPolicy} from '../../../packages/contracts/assistant_history';
import {ControlError} from '../../../packages/contracts/local';
const params=(s:Scope)=>[s.workspaceId,s.environmentId,s.principal];
/** Charges admitted jobs, never claims token/USD/provider invocation accounting. */
export async function chargeAssistantJobQuota(c:Client,s:Scope,p:Readonly<HistoryPolicy>){
 await c.query(`INSERT INTO evlab.assistant_call_budgets(workspace_id,environment_id,owner_id,policy_revision,period_start,period_end,call_limit) SELECT $1,$2,$3,$4,$5::timestamptz,$6::timestamptz,$7 WHERE NOT EXISTS(SELECT 1 FROM evlab.assistant_call_budgets prior WHERE prior.workspace_id=$1 AND prior.environment_id=$2 AND prior.owner_id=$3 AND tstzrange(prior.period_start,prior.period_end,'[)') && tstzrange($5::timestamptz,$6::timestamptz,'[)') AND(prior.period_start<>$5::timestamptz OR prior.period_end<>$6::timestamptz)) ON CONFLICT DO NOTHING`,[...params(s),p.revision,p.periodStart,p.periodEnd,p.callLimit]);
 const q=(await c.query(`UPDATE evlab.assistant_call_budgets SET spent=spent+1 WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND policy_revision=$4 AND period_start=$5::timestamptz AND period_end=$6::timestamptz AND call_limit=$7 AND clock_timestamp()>=period_start AND clock_timestamp()<period_end AND reserved+spent<call_limit RETURNING spent::text AS spent,call_limit::text AS limit`,[...params(s),p.revision,p.periodStart,p.periodEnd,p.callLimit])).rows[0];if(!q)throw new ControlError(429,'AI_BUDGET_EXHAUSTED','The configured admitted-job budget is unavailable or exhausted. Your draft is preserved.');return q;
}
