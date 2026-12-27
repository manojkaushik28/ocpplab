BEGIN;
-- Cancellation immediately removes ordinary readiness while preserving the owned cleanup lease.
CREATE OR REPLACE FUNCTION evlab.station_current_connection(s evlab.stations) RETURNS text LANGUAGE sql VOLATILE AS $$
 SELECT CASE
  WHEN s.connection_state IN ('NeverConnected','Disconnected','Unknown') THEN s.connection_state
  WHEN s.connection_run_id IS NULL OR (s.connection_epoch IS NULL AND s.connection_state<>'Connecting') THEN 'Unknown'
  WHEN NOT EXISTS(SELECT 1 FROM evlab.runs r WHERE (r.workspace_id,r.environment_id,r.id)=(s.workspace_id,s.environment_id,s.connection_run_id)
    AND r.station_id=s.id AND r.state='Running' AND NOT r.cancel_requested AND r.lease_until>clock_timestamp() AND (s.connection_state<>'Ready' OR r.reference_state->>'phase'='Active')) THEN 'Unknown'
  WHEN s.connection_state='Ready' THEN CASE WHEN s.registration_status='Accepted' AND s.last_boot_at IS NOT NULL AND s.connection_fresh_until>clock_timestamp() THEN 'Ready' ELSE 'Unknown' END
  WHEN s.connection_state IN ('Connecting','BootPending','BootRejected') THEN s.connection_state
  ELSE 'Unknown' END;
$$;
COMMIT;
