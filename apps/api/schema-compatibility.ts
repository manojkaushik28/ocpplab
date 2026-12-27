// Interpreted draft-04 validator qualification against the approved local source artifact.
import { readFileSync } from 'node:fs';
import { Validator } from 'jsonschema';
const schema = JSON.parse(readFileSync('.local/standards/OCPP_1.6_documentation/schemas/json/BootNotification.json', 'utf8'));
const validator = new Validator();
const valid = validator.validate({ chargePointVendor: 'EV Charging Lab', chargePointModel: 'Generic AC' }, schema);
const missing = validator.validate({ chargePointVendor: 'EV Charging Lab' }, schema);
const extra = validator.validate({ chargePointVendor: 'EV Charging Lab', chargePointModel: 'Generic AC', unexpected: true }, schema);
if (valid.errors.length || !missing.errors.length || !extra.errors.length) {
  throw new Error('Native draft-04 validator did not preserve fixture validity.');
}
console.log(JSON.stringify({ valid: valid.valid, missingRequiredRejected: !missing.valid,
                             additionalPropertyRejected: !extra.valid }));
