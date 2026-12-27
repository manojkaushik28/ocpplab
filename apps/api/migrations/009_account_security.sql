BEGIN;
-- Optional account-owner choice; Administrator assurance is always enforced separately.
ALTER TABLE evlab.users ADD COLUMN mfa_required boolean NOT NULL DEFAULT false;
COMMIT;
