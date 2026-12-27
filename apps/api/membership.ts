import type { Client } from 'pg';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { ControlError, requireObject, type Role } from '../../packages/contracts/local';
import { administratorMfa, type Account } from './auth';
import { verifyScope, withDatabase, type Scope } from './store';

function admin(scope: Scope): void {
  if (scope.role !== 'Administrator') throw new ControlError(403, 'ACCESS_DENIED', 'Administrator access is required.');
  administratorMfa(scope.acr);
}
export async function team(client: Client, scope: Scope): Promise<unknown> {
  admin(scope);
  const members = (await client.query(`SELECT m.identity AS id,m.role,m.active,m.revision,
    u.display_name AS name,u.email FROM evlab.members m LEFT JOIN evlab.users u ON u.id=m.identity
    WHERE m.workspace_id=$1 ORDER BY m.identity`, [scope.workspaceId])).rows;
  const invitations = (await client.query(`SELECT id,email,role,expires_at AS "expiresAt",
    accepted_at AS "acceptedAt",revoked_at AS "revokedAt" FROM evlab.invitations
    WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 100`, [scope.workspaceId])).rows;
  return { members, invitations };
}
export async function invite(client: Client, scope: Scope, input: unknown, requestId: string): Promise<unknown> {
  admin(scope);
  if (!/^[0-9a-f-]{36}$/.test(scope.principal)) throw new ControlError(403,'REAL_ACCOUNT_REQUIRED','Invitations require a real account.');
  const value = requireObject(input);
  if (Object.keys(value).some(k => !['email','role'].includes(k)) || typeof value.email !== 'string' ||
      value.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email) ||
      !['Administrator','Operator','Viewer'].includes(String(value.role))) throw new ControlError(400,'VALIDATION_FAILED','Enter a valid email and workspace role.');
  const email = value.email.toLowerCase().trim();
  const token = randomBytes(32).toString('hex');
  await client.query('BEGIN');
  try {
    await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE', [scope.workspaceId]);
    admin(await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority));
    await client.query(`UPDATE evlab.invitations SET revoked_at=now() WHERE workspace_id=$1
      AND lower(email)=$2 AND accepted_at IS NULL AND revoked_at IS NULL`, [scope.workspaceId,email]);
    const existing = (await client.query(`SELECT m.identity,m.revision FROM evlab.members m
      JOIN evlab.users u ON u.id=m.identity WHERE m.workspace_id=$1 AND lower(u.email)=$2`,[scope.workspaceId,email])).rows;
    if(existing.length>1)throw new ControlError(409,'STATE_CONFLICT','Resolve duplicate account email before inviting this member.');
    const result = (await client.query(`INSERT INTO evlab.invitations(id,workspace_id,email,role,token_hash,created_by,member_identity,membership_revision)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,email,role,expires_at AS "expiresAt"`,
      [randomUUID(),scope.workspaceId,email,value.role,createHash('sha256').update(token).digest('hex'),scope.principal,existing[0]?.identity || null,existing[0]?.revision || 0])).rows[0];
    await audit(client,scope,'invitation.created',result.id,requestId);
    await client.query('COMMIT');
    return { ...result, token, delivery: 'link-only', message: 'Copy and share this private invitation link. No email has been sent. Creating another invitation for this email revokes the earlier link.' };
  } catch(error) { await client.query('ROLLBACK'); throw error; }
}
async function audit(client: Client, scope: Scope, action: string, id: string, requestId: string): Promise<void> {
  await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
    VALUES ($1,$2,$3,$4,$5,$6)`, [scope.workspaceId,scope.environmentId,scope.principal,action,id,requestId]);
}
export async function changeMember(client: Client, scope: Scope, id: string, input: unknown, requestId: string): Promise<unknown> {
  admin(scope);
  const value = requireObject(input);
  if (Object.keys(value).some(k=>!['role','active','revision'].includes(k)) ||
      !['Operator','Viewer','Administrator'].includes(String(value.role)) || typeof value.active !== 'boolean' ||
      !Number.isInteger(value.revision) || Number(value.revision) < 1) throw new ControlError(400,'VALIDATION_FAILED','Use role, active and current revision.');
  await client.query('BEGIN');
  try {
    await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[scope.workspaceId]);
    admin(await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority));
    const member = (await client.query('SELECT role,active,revision FROM evlab.members WHERE workspace_id=$1 AND identity=$2 FOR UPDATE',[scope.workspaceId,id])).rows[0];
    if (!member) throw new ControlError(404,'NOT_FOUND','Member not found.');
    if (member.revision !== value.revision) throw new ControlError(409,'STATE_CONFLICT','Membership changed. Refresh before editing.');
    if(member.role===value.role && member.active===value.active){
      await client.query('COMMIT');return {id,role:member.role,active:member.active,revision:member.revision};
    }
    if (value.role === 'Administrator' && value.active && (member.role !== 'Administrator' || !member.active)) {
      throw new ControlError(409,'ADMINISTRATOR_ACCEPTANCE_REQUIRED','Invite this member as Administrator so they can accept with verified MFA.');
    }
    if (member.role === 'Administrator' && member.active && (value.role !== 'Administrator' || !value.active)) {
      const count = (await client.query("SELECT count(*)::int AS count FROM evlab.members WHERE workspace_id=$1 AND active=true AND role='Administrator'",[scope.workspaceId])).rows[0].count;
      if (count <= 1) throw new ControlError(409,'LAST_ADMINISTRATOR','Keep at least one active Administrator.');
    }
    const result = (await client.query(`UPDATE evlab.members SET role=$3,active=$4,revision=revision+1
      WHERE workspace_id=$1 AND identity=$2 RETURNING identity AS id,role,active,revision`,[scope.workspaceId,id,value.role,value.active])).rows[0];
    await audit(client,scope,'membership.changed',id,requestId); await client.query('COMMIT'); return result;
  } catch(error) { await client.query('ROLLBACK'); throw error; }
}
export async function revokeInvite(client: Client, scope: Scope, id: string, requestId: string): Promise<unknown> {
  admin(scope);
  await client.query('BEGIN');
  try {
    await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[scope.workspaceId]);
    admin(await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority));
    const result = await client.query(`UPDATE evlab.invitations SET revoked_at=now() WHERE workspace_id=$1
      AND id=$2 AND accepted_at IS NULL AND revoked_at IS NULL RETURNING id`,[scope.workspaceId,id]);
    if (!result.rows.length) throw new ControlError(404,'NOT_FOUND','Active invitation not found.');
    await audit(client,scope,'invitation.revoked',id,requestId);
    await client.query('COMMIT'); return { revoked: true };
  } catch(error) { await client.query('ROLLBACK'); throw error; }

}
export async function acceptInvite(account: Account, input: unknown, requestId: string): Promise<unknown> {
  const value = requireObject(input);
  if (Object.keys(value).length !== 1 || typeof value.token !== 'string' || !/^[0-9a-f]{64}$/.test(value.token)) throw new ControlError(400,'VALIDATION_FAILED','Invalid invitation.');
  const digest = createHash('sha256').update(value.token).digest('hex');
  return withDatabase(async client=> {
    await client.query('BEGIN');
    try {
      const destination = (await client.query('SELECT workspace_id FROM evlab.invitations WHERE token_hash=$1',[digest])).rows[0];
      if (!destination) throw new ControlError(404,'NOT_FOUND','Invitation is unavailable for this account.');
      await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[destination.workspace_id]);
      const invitation = (await client.query(`SELECT * FROM evlab.invitations WHERE token_hash=$1
        AND lower(email)=lower($2) AND revoked_at IS NULL AND expires_at>now() FOR UPDATE`,[digest,account.email])).rows[0];
      if (!invitation || (invitation.accepted_by && invitation.accepted_by !== account.principal)) throw new ControlError(404,'NOT_FOUND','Invitation is unavailable for this account.');
      if (invitation.role === 'Administrator') administratorMfa(account.acr);
      const membership = (await client.query('SELECT identity,role,active,revision FROM evlab.members WHERE workspace_id=$1 AND identity=$2',[invitation.workspace_id,account.principal])).rows[0];
      if (invitation.accepted_by) {
        if (!membership?.active) throw new ControlError(404,'NOT_FOUND','Invitation has already been used.');
        await client.query('COMMIT'); return { workspaceId: invitation.workspace_id, environmentId: 'local' };
      }
      // Invitations can promote only with target-user MFA. Never silently demote
      // an existing Administrator or overwrite a concurrent role change.
      if(invitation.membership_revision!==(membership?.revision || 0) || invitation.member_identity!==(membership?.identity || null))
        throw new ControlError(409,'STATE_CONFLICT','Membership changed after this invitation was issued. Ask an Administrator for a new invitation.');
      if (membership?.active && membership.role === 'Administrator' && invitation.role !== 'Administrator') throw new ControlError(409,'STATE_CONFLICT','This account is already an Administrator.');
      await client.query(`INSERT INTO evlab.members(workspace_id,identity,role) VALUES ($1,$2,$3)
        ON CONFLICT(workspace_id,identity) DO UPDATE SET role=EXCLUDED.role,active=true,revision=evlab.members.revision+1`,
        [invitation.workspace_id,account.principal,invitation.role]);
      await client.query('UPDATE evlab.invitations SET accepted_by=$2,accepted_at=now() WHERE id=$1',[invitation.id,account.principal]);
      const scope: Scope = { workspaceId: invitation.workspace_id, environmentId: 'local', principal: account.principal, role: invitation.role as Role };
      await audit(client,scope,'invitation.accepted',invitation.id,requestId);
      await client.query('COMMIT'); return { workspaceId: invitation.workspace_id, environmentId: 'local' };
    } catch(error) { await client.query('ROLLBACK'); throw error; }
  });
}
