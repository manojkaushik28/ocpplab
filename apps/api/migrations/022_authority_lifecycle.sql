BEGIN;
-- Monotonic policy versions prevent remove/restore and MFA-toggle ABA races.
ALTER TABLE evlab.users ADD COLUMN security_revision integer NOT NULL DEFAULT 1 CHECK(security_revision>0);
ALTER TABLE evlab.assistant_jobs ADD COLUMN membership_revision integer;
ALTER TABLE evlab.invitations ADD COLUMN membership_revision integer;
ALTER TABLE evlab.invitations ADD COLUMN member_identity text;
-- Old links did not capture the membership they could replace. Fail closed;
-- administrators can issue a fresh link. Accepted history remains unchanged.
UPDATE evlab.invitations SET revoked_at=now() WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE FUNCTION evlab.advance_member_authority() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role OR OLD.active IS DISTINCT FROM NEW.active THEN
    NEW.revision := greatest(NEW.revision,OLD.revision+1);
    WITH revoked AS (
      UPDATE evlab.developer_credentials SET revoked_at=now()
      WHERE owner_id=OLD.identity AND workspace_id=OLD.workspace_id AND revoked_at IS NULL
      RETURNING id,workspace_id,environment_id
    ) INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
      SELECT workspace_id,environment_id,OLD.identity,'credential.membership-revoked',id,'membership-policy' FROM revoked;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER member_authority BEFORE UPDATE ON evlab.members
  FOR EACH ROW EXECUTE FUNCTION evlab.advance_member_authority();

CREATE FUNCTION evlab.advance_account_authority() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.mfa_required IS DISTINCT FROM NEW.mfa_required THEN
    NEW.security_revision := OLD.security_revision+1;
    WITH revoked AS (
      UPDATE evlab.developer_credentials SET revoked_at=now()
      WHERE owner_id=OLD.id AND revoked_at IS NULL RETURNING id,workspace_id,environment_id
    ) INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
      SELECT workspace_id,environment_id,OLD.id,'credential.account-policy-revoked',id,'account-policy' FROM revoked;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER account_authority BEFORE UPDATE ON evlab.users
  FOR EACH ROW EXECUTE FUNCTION evlab.advance_account_authority();
COMMIT;
