# Reference fixture editing and read-only inspection at 200% zoom

**Description** The suite editor preserves an empty required logical tick through tab draft recovery. Invalid reference-rule text stays editable, with its error linked to the field. A viewer can inspect admitted settings and retained counterpart state.

## Review the fixture

Open **Test suites** at `/w/{workspace}/e/{environment}/suites` and find **Internal reference fixture**. The logical tick accepts an integer from 0 to 60,000 milliseconds. Clearing it leaves a required field empty and stores `null` in the unpublished draft. A restored blank tick remains invalid until repaired. The explicit number zero remains a separate value.

The rules field expects a JSON array. A syntax error marks the input as invalid and links it to the repair message. Enter a valid array to clear the field error and update the draft. The server still checks action and rule limits when processing a publication.

A viewer sees read-only suite information. Open a retained run to inspect **Internal reference state**. The **Admitted reference fixture** disclosure shows its original suite revision, logical clock and rules. The counterpart phase, registration, connector, transaction and energy observations are separate from those settings.

## Browser verification

The isolated Chrome 159.0.8154.113 profile used the browser's default 200% zoom with reduced motion requested. The outer width was 1,280 pixels, the CSS viewport and document widths were 640 pixels, the device pixel ratio was 2 and the visual viewport scale was 1.

The mounted console passed 28 checks, including six layouts and eight visible keyboard focus checks. The workflow cleared the tick, restored it explicitly, repaired it to 750 ms and corrected a malformed rule. The controlled viewer then opened the admitted fixture with Enter and reached the JSON region with Tab. The browser made only scoped reads. The selected authorization value was applied with a change event.

## Repeat the isolated check

```sh
EVLAB_REFERENCE_ZOOM=root-slot-approved python3 -I -B tests/fixtures/reference_zoom/owner.py
node node_modules/typescript/bin/tsc --noEmit
```

Use an isolated checkout, installed Chrome on macOS and existing Node dependencies. The preview serves the actual suite and run shells with the console module and product styles. Controlled role and run responses exercise the presentation only. The source-bound report under `.local/qualification/dev016-zoom-*/report.json` records observations and cleanup. Both preview ports closed and the profile was removed.

Actual reference execution, native authorization, live publication, complete contrast and assistive technology remain separate verification.
