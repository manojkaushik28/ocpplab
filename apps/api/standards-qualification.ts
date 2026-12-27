// Original synthetic payloads. Official schema bodies are loaded only locally.
import { readFileSync } from 'node:fs';
import { Schemas, LOCAL_ACTIONS, BASELINE, parseFrame } from './ocpp16';

const review = JSON.parse(readFileSync('docs/standards/ocpp16-local-review.json', 'utf8'));
const schemas = new Schemas();
const cases: { name: string; passed: boolean }[] = [];
function check(name: string, passed: boolean): void {
  cases.push({ name, passed });
  if (!passed) throw new Error('Baseline qualification failed: ' + name);
}
function payload(name: string, action: string, body: unknown, valid: boolean, response = false): void {
  check(name, (schemas.validate(action, body, response).length === 0) === valid);
}
const stamp = '2026-12-24T10:00:00Z';
const meter = (unit: string) => ({ connectorId: 1, meterValue: [{ timestamp: stamp,
  sampledValue: [{ value: '20', unit }] }] });
const stop = (unit?: string): Record<string, any> => ({ transactionId: 1, timestamp: stamp, meterStop: 100,
  ...(unit ? { transactionData: [{ timestamp: stamp, sampledValue: [{ value: '20', unit }] }] } : {}) });

check('approved-baseline-id-and-archive', BASELINE === review.baselineId && schemas.bundleSha256 === review.bundleSha256);
check('complete-schema-name-inventory', JSON.stringify(schemas.names()) === JSON.stringify(review.artifacts
  .filter((a: any) => a.kind === 'json-schema').map((a: any) => a.path.slice('schemas/json/'.length, -5)).sort()));
check('implemented-action-provenance', JSON.stringify([...LOCAL_ACTIONS].sort()) === JSON.stringify(review.actions
  .filter((a: any) => a.runtime === 'internal-lifecycle').map((a: any) => a.action).sort()));
for (const unit of ['Celsius', 'Celcius']) {
  payload('meter-accepts-' + unit, 'MeterValues', meter(unit), true);
  payload('stop-accepts-' + unit, 'StopTransaction', stop(unit), true);
}
payload('meter-rejects-invented-unit', 'MeterValues', meter('Centigrade'), false);
payload('stop-reason-optional', 'StopTransaction', stop(), true);
payload('stop-reason-unknown-rejected', 'StopTransaction', { ...stop(), reason: 'FixtureReason' }, false);
payload('boot-response-integer-interval', 'BootNotification', { currentTime: stamp, status: 'Accepted', interval: 60 }, true, true);
payload('boot-response-fractional-interval-rejected', 'BootNotification', { currentTime: stamp, status: 'Accepted', interval: 0.5 }, false, true);
payload('boot-response-invalid-time-rejected', 'BootNotification', { currentTime: 'invalid', status: 'Accepted', interval: 60 }, false, true);
payload('authorization-nested-extra-rejected', 'Authorize', { idTagInfo: { status: 'Accepted', extra: 1 } }, false, true);
payload('meter-nested-extra-rejected', 'MeterValues', { connectorId: 1, meterValue: [{ timestamp: stamp,
  sampledValue: [{ value: '20', extra: 1 }] }] }, false);
payload('local-list-correct-nesting', 'SendLocalList', { listVersion: 1, updateType: 'Full',
  localAuthorizationList: [{ idTag: 'fixture', idTagInfo: { status: 'Accepted', parentIdTag: 'parent', expiryDate: stamp } }] }, true);
payload('local-list-wrong-nesting-rejected', 'SendLocalList', { listVersion: 1, updateType: 'Full',
  localAuthorizationList: [{ idTag: 'fixture', idTagInfo: { status: 'Accepted' }, parentIdTag: 'parent' }] }, false);
const firmware = { location: 'https://invalid.example/fixture', retrieveDate: stamp, retries: 1, retryInterval: 5 };
payload('firmware-integer-retries', 'UpdateFirmware', firmware, true);
payload('firmware-fractional-retries-rejected', 'UpdateFirmware', { ...firmware, retries: 1.5 }, false);
payload('firmware-fractional-retry-interval-rejected', 'UpdateFirmware', { ...firmware, retryInterval: 1.5 }, false);
check('preserved-16-error-spellings', parseFrame(JSON.stringify([4, 'fixture', 'OccurenceConstraintViolation', '', {}]))[0] === 4 &&
  parseFrame(JSON.stringify([4, 'fixture', 'FormationViolation', '', {}]))[0] === 4);
let rejected = false;
try { parseFrame(JSON.stringify([4, 'fixture', 'OccurrenceConstraintViolation', '', {}])); } catch { rejected = true; }
check('no-unapproved-breaking-error-rename', rejected);
console.log(JSON.stringify({ task: 'DEV-004', runtime: 'native Perry', passed: true,
  baseline: BASELINE, archiveSha256: schemas.bundleSha256, schemaCount: schemas.names().length,
  cases, behavioralQualification: false }));
