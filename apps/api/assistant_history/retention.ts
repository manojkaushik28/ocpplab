import type {Client} from 'pg';
/** Called only inside the existing scoped retention transaction. No provider work. */
export async function purgeConversationHistory(c:Client,workspaceId:string,environmentId:string){
 const rows=(await c.query(`SELECT owner_id,id FROM evlab.assistant_conversations WHERE workspace_id=$1 AND environment_id=$2 AND expires_at<=clock_timestamp() AND deleted_at IS NULL ORDER BY expires_at,id FOR UPDATE SKIP LOCKED LIMIT 100`,[workspaceId,environmentId])).rows;
 for(const r of rows){
  const p=[workspaceId,environmentId,r.owner_id,r.id];
  await c.query(`UPDATE evlab.assistant_jobs SET state=CASE WHEN state IN ('Queued','Running') THEN 'Cancelled' ELSE state END,reason=coalesce(reason,'HISTORY_EXPIRED'),finished_at=coalesce(finished_at,clock_timestamp()),question='',answer=NULL,evidence='[]',presentation='{}',authority='' WHERE workspace_id=$1 AND environment_id=$2 AND created_by=$3 AND id IN(SELECT job_id FROM evlab.assistant_conversation_turns WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4)`,p);
  await c.query("UPDATE evlab.assistant_conversation_turns SET question='',state=CASE WHEN state IN ('Draft','Queued','Running') THEN 'Cancelled' ELSE state END,reason=coalesce(reason,'HISTORY_EXPIRED') WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4",p);
  await c.query('UPDATE evlab.assistant_conversations SET deleted_at=clock_timestamp(),revision=revision+1 WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND id=$4',p);
 }
 return rows.length;
}
