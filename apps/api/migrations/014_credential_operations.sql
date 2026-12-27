BEGIN;
ALTER TABLE evlab.developer_credentials ADD COLUMN allowed_operations jsonb NOT NULL DEFAULT '[]';
-- Existing grants retain only the original developer catalog; newer operations
-- require a newly issued explicit grant, rather than silently widening access.
UPDATE evlab.developer_credentials c SET allowed_operations=coalesce((SELECT jsonb_agg(op.id) FROM (VALUES
 ('environment.get','read'),('stations.list','read'),('stations.get','read'),('stations.create','write'),
 ('models.list','read'),('targets.list','read'),('suites.list','read'),('suites.create','write'),
 ('runs.list','read'),('runs.create','write'),('runs.get','read'),('runs.frames','read'),('runs.cancel','write'),
 ('runs.report','export'),('traces.list','read'),('health.get','read'),('retention.get','read'),('protocol.validate','read')
 ) AS op(id,capability) WHERE c.scopes ? op.capability),'[]'::jsonb);
COMMIT;
