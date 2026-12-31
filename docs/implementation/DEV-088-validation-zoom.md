# Optional trace validation at 200% Chrome zoom

**Description** The signed-in trace workspace was exercised with a fresh 200% browser profile, reduced motion and controlled responses. The fixture covers local review, opt-in consent, submission, quarantine, saved-field inspection and explicit review.

## What the browser verified

Chrome 159.0.8154.113 ran at a native window size of 1,280 × 900. The fresh profile used the browser's default zoom level, calculated as `log(2) / log(1.2)`. The measured window width was 1,280 pixels, the layout width was 640 CSS pixels, the device pixel ratio was 2 and the visual viewport scale was 1. The fixture did not use CSS zoom, device-scale emulation or page scaling.

All five layout samples fit the viewport with no horizontal document overflow or visible enabled controls outside its width. The initial, optional form, quarantine, retained-field and reviewed states matched the reduced-motion preference. Tab reached the raw text area, consent checkbox, submission button and review action with a visible 3 px solid focus outline. Space activated the acknowledgments and Enter submitted the actions. The fixture set the selected baseline through the select control's change event.

The browser completed 24 checks. Local-only review cleared the raw draft without a raw request. The optional submission stayed disabled until explicit consent. Exactly one synthetic raw submission was intercepted on the authorized local validation path with the expected baseline, consent and original request key. The browser cleared the draft and consent, displayed a quarantined record, reopened the saved fields and confirmed the reviewed record. The export action became available.

The browser observed zero off-origin requests, raw escapes, script exceptions or console leaks. The synthetic marker was absent from rendered text, input drafts and observed browser storage after review. The test did not export a file or establish native validation, retention or real account authority.

## Repeat the scoped check

Run from an isolated local checkout with the repository's existing Node dependencies and installed Chrome on macOS. Use a new owned browser slot and at least 1 GiB of free space.

```sh
EVLAB_TRACE_ZOOM=root-slot-approved python3 -I -B tests/fixtures/validation_zoom/owner.py
```

The fixture bundles the actual console, loading watchdog and website bridge from source. It serves the generated console shell and product styles on a fresh loopback port. Chrome DevTools supplies controlled API responses in memory. The static server does not accept raw POSTs. The browser remains isolated from the normal site, profile, providers and native services.

Reports under `.local/qualification/dev088-zoom-*/` contain source pins, the site manifest, measured layout and focus samples, scoped request paths and process cleanup. The browser profile is removed after exit and port closure. No raw request body, header or key is included in the report. This check leaves complete assistive technology, contrast, browser download and native service verification separate.
