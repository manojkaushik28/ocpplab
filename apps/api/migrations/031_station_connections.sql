BEGIN;
ALTER TABLE evlab.stations DROP CONSTRAINT stations_connection_state_check;
ALTER TABLE evlab.stations ADD CONSTRAINT stations_connection_state_check CHECK(connection_state IN ('NeverConnected','Connected','Connecting','BootPending','BootRejected','Ready','Disconnected','Unknown'));
ALTER TABLE evlab.stations ADD COLUMN connection_run_id text;
ALTER TABLE evlab.stations ADD COLUMN connection_epoch text;
ALTER TABLE evlab.stations ADD COLUMN registration_status text CHECK(registration_status IN ('Accepted','Pending','Rejected'));
ALTER TABLE evlab.stations ADD COLUMN last_boot_at timestamptz;
ALTER TABLE evlab.stations ADD COLUMN last_heartbeat_at timestamptz;
ALTER TABLE evlab.stations ADD COLUMN heartbeat_interval_seconds integer CHECK(heartbeat_interval_seconds>0);
ALTER TABLE evlab.stations ADD COLUMN connection_fresh_until timestamptz;
ALTER TABLE evlab.stations ADD FOREIGN KEY(workspace_id,environment_id,connection_run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE SET NULL(connection_run_id);
-- Preserve old observations. An old socket label without an original boot,
-- matching owner and freshness evidence cannot be upgraded to readiness.
CREATE FUNCTION evlab.station_current_connection(s evlab.stations) RETURNS text LANGUAGE sql VOLATILE AS $$
 SELECT CASE
  WHEN s.connection_state IN ('NeverConnected','Disconnected','Unknown') THEN s.connection_state
  WHEN s.connection_run_id IS NULL OR (s.connection_epoch IS NULL AND s.connection_state<>'Connecting') THEN 'Unknown'
  WHEN NOT EXISTS(SELECT 1 FROM evlab.runs r WHERE (r.workspace_id,r.environment_id,r.id)=(s.workspace_id,s.environment_id,s.connection_run_id)
    AND r.station_id=s.id AND r.state='Running' AND r.lease_until>clock_timestamp() AND (s.connection_state<>'Ready' OR r.reference_state->>'phase'='Active')) THEN 'Unknown'
  WHEN s.connection_state='Ready' THEN CASE WHEN s.registration_status='Accepted' AND s.last_boot_at IS NOT NULL AND s.connection_fresh_until>clock_timestamp() THEN 'Ready' ELSE 'Unknown' END
  WHEN s.connection_state IN ('Connecting','BootPending','BootRejected') THEN s.connection_state
  ELSE 'Unknown' END;
$$;
COMMIT;
