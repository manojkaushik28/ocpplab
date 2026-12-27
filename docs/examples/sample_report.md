# Sample charging validation report

**Description:** This document illustrates how a charging test report should present its configuration, checks, evidence and machine-readable result. Every value is invented for design review; the example is not a completed test, a support claim or certification.

**Invented data only. Not an executed test, coverage proof or certification.** No outbound connection occurred. Protocol schema/edition verification is pending STD-01. This report illustrates expected presentation, not a real artifact.

| Manifest field | Example |
| --- | --- |
| Workspace / environment | sample-workspace / reference-lab |
| Run / station / connection / transaction | sample-run-17 / simulated-ac-01 / sample-conn-1 / internal sample-tx-42; native OCPP 1.6 transactionId 42 |
| Suite / engine / fixture / target | charge-core rev1 / example-engine / meter-mismatch rev1 / internal-reference rev1 |
| Seed / clocks | 41; logical elapsed 120 s, wall elapsed illustrative 2 s |
| Source | Simulated; generated sample frames |
| Illustrative verdict / cleanup | Failed / Completed |
| Evidence completeness / redaction | Complete in this invented example; sensitive identifiers replaced |

## Assertion results

| Check | Expected | Actual | Sample result / evidence |
| --- | --- | --- | --- |
| Boot accepted | Accepted | Accepted | Passed; sample-frame-02 |
| Token outcome | Accepted | Accepted | Passed; sample-frame-04; token alias token-example-a |
| Start acknowledged | Transaction present | native transactionId 42 (internal sample-tx-42) | Passed; sample-frame-06 |
| Final meter | 1200 Wh | 1180 Wh | Failed; sample-frame-09 |
| Stop acknowledged | Response received | Received | Passed; sample-frame-10 |

Illustrative frame sample-frame-09 is the simulated station-to-CSMS StopTransaction CALL with native message ID sample-call-5 and `meterStop` 1180; its CALLRESULT sample-frame-10 uses the same ID within sample-conn-1. Source timestamp and capture timestamp are separate fields. The 20 Wh assertion difference is a fixture expectation mismatch, not an infrastructure failure or statement about a real charger.

A real report links authorized frame records, shows schema validator version/verdict and gap markers, records expected/actual source paths, and includes JSON/JUnit artifacts with the same outcome. Only real run evidence may populate the acceptance register. Shared links must expire and recheck access. Printable layout repeats scope, source labels, manifest and limitations.

## Example machine verdict mapping

For this invented Failed run, JSON outcome is `Failed`, cleanup is `Completed`, and completeness is `Complete`; a required gate exits nonzero. The meter assertion becomes a JUnit failure referencing sample-frame-09. Infrastructure Error/Timed Out/Cancelled become JUnit errors with their original JSON outcome; intentional Skipped becomes a JUnit skipped case. A required skipped case still blocks the gate. JUnit cannot represent every domain state natively, so preserve outcome/completeness/cleanup in properties and retain JSON as authoritative.
