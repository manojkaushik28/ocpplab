/** Mandatory server-installed private namespace guard. No caller version/boolean substitutes. */
import type {Client} from 'pg';
import {SourceFault} from '../source/types';
export const QUEUED_RESULT_NAMESPACE='local-device201-result-namespace@1';
export const QUEUED_RESULT_NAMESPACE_BODY_SHA256='a426446bb4b4fb9958d8a03db84db12f1b3c3e7249df5d8cc3a3f98318b88306';
export const QUEUED_RESULT_NAMESPACE_SQL=`SELECT t.tgenabled,t.tgtype::integer AS trigger_type,t.tgnargs::integer AS trigger_args,
 t.tgattr::text AS trigger_columns,t.tgqual IS NULL AS unconditional,t.tgconstraint=0 AS nonconstraint,
 p.prorettype='pg_catalog.trigger'::regtype AS trigger_return,p.pronargs::integer AS function_args,
 p.provolatile,p.prosecdef,p.proisstrict,p.prokind,p.proconfig IS NULL AS no_config,l.lanname,
 encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') AS body_sha256,
 current_setting('session_replication_role') AS replication_role
 FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc p ON p.oid=t.tgfoid
 JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace JOIN pg_catalog.pg_language l ON l.oid=p.prolang
 WHERE t.tgrelid='evlab.run_checks'::regclass AND t.tgname='device201_result_no_legacy_checks_v1'
 AND NOT t.tgisinternal AND p.oid=to_regprocedure('evlab.device201_result_check_namespace_v1()') AND n.nspname='evlab'`;
export async function requireQueuedResultNamespace(client:Client,check:()=>void){
 if(check()!==undefined)throw new SourceFault('RESULT_QUEUED_GUARD_UNAVAILABLE');
 const rows=(await client.query(QUEUED_RESULT_NAMESPACE_SQL)).rows;
 if(check()!==undefined)throw new SourceFault('RESULT_QUEUED_GUARD_UNAVAILABLE');
 const r=rows[0];if(rows.length!==1||r.tgenabled!=='O'||r.trigger_type!==23||r.trigger_args!==0||r.trigger_columns!==''||r.unconditional!==true||r.nonconstraint!==true||r.trigger_return!==true||r.function_args!==0||r.provolatile!=='v'||r.prosecdef!==false||r.proisstrict!==false||r.prokind!=='f'||r.no_config!==true||r.lanname!=='plpgsql'||r.body_sha256!==QUEUED_RESULT_NAMESPACE_BODY_SHA256||r.replication_role!=='origin')throw new SourceFault('RESULT_QUEUED_GUARD_UNAVAILABLE');
}
