# Recover offline playground field errors at 200% zoom

**Description** The offline playground now opens collapsed optional fields when a user follows an error link. It preserves the JSON draft when nested field types are incompatible.

## Using the playground

Open **Offline playground** at `/w/{workspace}/e/{environment}/playground`. Choose a request action and edit its generated fields. **Update JSON from fields** applies the current values to the envelope. An invalid value leaves the existing JSON intact.

- If an included optional field is empty, the error summary links to it. Press Enter on the link to expand the disclosure, focus the field and associate the error with that control. Editing clears the diagnostic.
- Nested arrays require arrays. Object fields require a non-null object. An incompatible value stays in its field for correction.
- **Validate JSON offline** checks the selected envelope. If the service is unavailable, the draft stays in place for explicit retry. Editing invalidates the previous verdict. An empty-payload action displays its no-fields state.

## Controlled browser check

Chrome 159.0.8154.113 used a fresh profile with default 200% zoom and reduced motion. The window measured 1,280 pixels wide. The CSS viewport and document width were both 640 pixels, device pixel ratio was 2 and visual viewport scale was 1.

The mounted console passed 32 checks, including five layouts and ten keyboard focus checks. The preview exercised the collapsed optional-field error, explicit retry, wrong array shape, nested diagnostic and empty action. The controlled catalog offered BootNotification, MeterValues and Heartbeat. The fixture selected actions through the select control's change event. Tab, Space and Enter operated the fields, disclosures and diagnostic links.

The browser intercepted exactly three validation requests. It supplied an unavailable response, a controlled success and a nested field error. The preview sent no protocol messages and made no external requests. These are presentation checks with controlled responses. They do not establish schema validity or real service authorization.

## Repeat the check

```sh
EVLAB_PLAYGROUND_ZOOM=root-slot-approved python3 -I -B tests/fixtures/playground_zoom/owner.py
```

Use an isolated checkout, installed Chrome on macOS and existing Node dependencies. The fixture bundles the actual console and serves its playground shell and styles from an owned loopback origin. It records measured states, source digests and cleanup under `.local/qualification/dev027-zoom-*/report.json`. The browser profile was removed and both ports closed.

Native validation, full catalog coverage, real account authorization, download and import, full accessibility and release acceptance remain separate.
