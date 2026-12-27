export interface SampleFrame {
  id: string;
  stage: number;
  time: string;
  direction: string;
  action: string;
  summary: string;
  wire: unknown[];
}

// Original illustrative fixtures. No copied test pack, live transport, schema
// verdict or interoperability claim. Tokens are deliberately synthetic.
export const sampleFrames: SampleFrame[] = [
  { id: 'boot-request', stage: 0, time: '00:00', direction: 'Station → CSMS', action: 'BootNotification', summary: 'LAB-AC-001 · generic AC station', wire: [2, 'sample-boot', 'BootNotification', { chargePointVendor: 'Lab', chargePointModel: 'Generic AC' }] },
  { id: 'boot-result', stage: 0, time: '00:00', direction: 'CSMS → Station', action: 'BootNotification', summary: 'Accepted · heartbeat every 60 s', wire: [3, 'sample-boot', { status: 'Accepted', currentTime: '2026-12-22T09:00:00Z', interval: 60 }] },
  { id: 'available', stage: 0, time: '00:01', direction: 'Station → CSMS', action: 'StatusNotification', summary: 'Connector 1 · Available', wire: [2, 'sample-available', 'StatusNotification', { connectorId: 1, errorCode: 'NoError', status: 'Available' }] },
  { id: 'authorize-request', stage: 1, time: '00:02', direction: 'Station → CSMS', action: 'Authorize', summary: 'Synthetic test token', wire: [2, 'sample-auth', 'Authorize', { idTag: 'DEMO-TOKEN' }] },
  { id: 'authorize-result', stage: 1, time: '00:02', direction: 'CSMS → Station', action: 'Authorize', summary: 'Accepted', wire: [3, 'sample-auth', { idTagInfo: { status: 'Accepted' } }] },
  { id: 'start-request', stage: 2, time: '00:03', direction: 'Station → CSMS', action: 'StartTransaction', summary: 'Connector 1 · meter 0 Wh', wire: [2, 'sample-start', 'StartTransaction', { connectorId: 1, idTag: 'DEMO-TOKEN', meterStart: 0, timestamp: '2026-12-22T09:00:03Z' }] },
  { id: 'start-result', stage: 2, time: '00:03', direction: 'CSMS → Station', action: 'StartTransaction', summary: 'Transaction 41 · Accepted', wire: [3, 'sample-start', { transactionId: 41, idTagInfo: { status: 'Accepted' } }] },
  { id: 'charging', stage: 2, time: '00:03', direction: 'Station → CSMS', action: 'StatusNotification', summary: 'Connector 1 · Charging', wire: [2, 'sample-charging', 'StatusNotification', { connectorId: 1, errorCode: 'NoError', status: 'Charging' }] },
  { id: 'meter', stage: 3, time: '01:03', direction: 'Station → CSMS', action: 'MeterValues', summary: '7.4 kW · 123 Wh', wire: [2, 'sample-meter', 'MeterValues', { connectorId: 1, transactionId: 41, meterValue: [{ timestamp: '2026-12-22T09:01:03Z', sampledValue: [{ value: '123', measurand: 'Energy.Active.Import.Register', unit: 'Wh' }, { value: '7400', measurand: 'Power.Active.Import', unit: 'W' }] }] }] },
  { id: 'stop-request', stage: 4, time: '01:04', direction: 'Station → CSMS', action: 'StopTransaction', summary: 'Transaction 41 · meter 123 Wh', wire: [2, 'sample-stop', 'StopTransaction', { transactionId: 41, meterStop: 123, timestamp: '2026-12-22T09:01:04Z', reason: 'Local' }] },
  { id: 'stop-result', stage: 4, time: '01:04', direction: 'CSMS → Station', action: 'StopTransaction', summary: 'Acknowledged', wire: [3, 'sample-stop', {}] },
  { id: 'final-available', stage: 4, time: '01:04', direction: 'Station → CSMS', action: 'StatusNotification', summary: 'Connector 1 · Available', wire: [2, 'sample-final', 'StatusNotification', { connectorId: 1, errorCode: 'NoError', status: 'Available' }] }
];

export const sampleStages = [
  { name: 'Connect', detail: 'The virtual station boots. The reference CSMS accepts it and connector 1 becomes available.', status: 'Available', power: '0', energy: '0', session: 'No active session', time: '00:01', count: 3 },
  { name: 'Authorize', detail: 'The reference CSMS accepts a synthetic test token. No real credential is used.', status: 'Available', power: '0', energy: '0', session: 'Authorization accepted', time: '00:02', count: 5 },
  { name: 'Start', detail: 'Transaction 41 begins. The connector changes to Charging and the session becomes active.', status: 'Charging', power: '0', energy: '0', session: 'Transaction 41 · Active', time: '00:03', count: 8 },
  { name: 'Meter', detail: 'A meter message updates the session and station together: 7.4 kW and 123 Wh.', status: 'Charging', power: '7.4', energy: '123', session: 'Transaction 41 · Active', time: '01:03', count: 9 },
  { name: 'Stop', detail: 'The station stops transaction 41 at 123 Wh. The connector returns to Available.', status: 'Available', power: '0', energy: '123', session: 'Transaction 41 · Completed', time: '01:04', count: 12 },
  { name: 'Inspect', detail: 'Inspect the sample assertions and the exact messages behind them. This is illustrative evidence.', status: 'Available', power: '0', energy: '123', session: 'Transaction 41 · Completed', time: '01:04', count: 12 }
];
