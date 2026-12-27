# Truthful enquiry configuration, delivery and receipt contract

**Description:** DEV-031 supplies public enquiry availability, strict server validation, bounded local delivery and an actual receiver receipt. It remains disabled by default. D11 still gates external destinations, sender/recipient routing and credentials; the user already deferred external SMTP. Qualification uses an owned local idempotent callback receiver and does not activate external delivery.

Status: Implemented and locally qualified with 161 affected tests and focused isolated browser review. Specification preceded implementation. This implements a local callback adapter, not a selected external mail/booking provider. No legal text, rates, commercial plan, analytics or delivery-time promise is invented.

## Public flow

`/contact`, `/request-demo` and `/plans` describe contact, demo or plan enquiries without prices or booking confirmation. Initial HTML explicitly says delivery is unconfigured by default and must be checked and offers the existing platform, public demo and documentation. A same-origin `GET /api/public/enquiries/config` may progressively enable a form only when a valid owner-protected configuration is enabled. No visitor token or workspace access is involved. A local callback is labeled local test delivery; it does not claim external email delivery or a calendar booking.

Collect only name, email, optional organization, message, enquiry kind and explicit permission to route that message to the configured receiver. Validate bounded strings, email, control characters, exact fields and JSON size on the server. Preserve safe inline field errors and focus. Never echo submitted content in errors, audits, access logs or a receipt. Do not persist the contact fields in PostgreSQL or browser storage.

## Configuration and transport

A private regular file owned by the current user, mode 0600 and at most 4096 bytes controls the adapter. Missing, disabled, invalid or unsafe configuration remains unavailable. The local adapter accepts only an explicit literal `127.0.0.1` HTTP receiver, a nonprivileged port and fixed `/evlab-enquiries` path, with a dedicated secret. Caller input cannot select a URL, recipient, headers or callback. External HTTP/HTTPS/SMTP destinations remain unimplemented until D11 routing/provider qualification. The disabled template never overwrites existing configuration.

The callback contract is versioned. It receives the canonical enquiry, opaque submission ID and original Idempotency-Key plus the configured shared authorization secret. It must durably deduplicate that key and body and return `202` with `{accepted:true, receiptId:UUID, idempotencyKey:originalKey}`. Redirects are refused. Bound response bytes and total request wall time to three seconds. A receipt means accepted by that configured receiver, not received by a person, email delivered or meeting booked. Provider text or arbitrary IDs never enter public output.

## Durable identity, concurrency and uncertainty

A new logical enquiry uses a random UUID idempotency key. Persist only opaque IDs, salted canonical input fingerprint, configuration binding, lease/attempt counters, timestamps, state and validated receipt ID. No name/email/organization/message is persisted. A different body under the same key conflicts. A confirmed receipt can be replayed after a valid receiver configuration rotates without dispatching again; an unconfirmed attempt remains bound to its original configuration. Concurrent retries share one short dispatch lease. At most three attempts are permitted with a cooldown; no background automatic resend occurs. A rejected, malformed, redirected, oversized, timed-out or interrupted response is unconfirmed, never success. Explicit retry reuses the original body/key so the receiver can return the same durable receipt after an uncertain acknowledgement.

Store seven days of minimal deduplication metadata, with bounded global local-engineering admission/attempt budgets to prevent an unlimited unauthenticated table or callback queue. These are implementation safety bounds, not commercial allowances. The idempotency guarantee is within that horizon. A process restart does not create a second logical submission; an expired lease allows explicit same-key retry. If persistence fails before dispatch, send nothing; if it fails after receiver acceptance, keep the outcome unconfirmed until same-key recovery establishes the persisted receipt.

In the browser, no automatic mutation/retry is performed. Disable duplicate submission and edits while pending so the visible draft stays identical to the submitted body. Restore the submit/retry control’s keyboard focus after an uncertain result without stealing focus from a different selected element. After an uncertain attempt, retain the original body/key in memory and freeze editable fields for explicit retry; a separately confirmed new enquiry creates a new key. Explain that closing the page loses its in-memory draft. Do not silently transform an uncertain request into a new message.

## Qualification and activation boundary

Exercise actual native Perry requests against an isolated database and owned callback: default/disabled/invalid config, validation and zero delivery, real receipt, duplicate/concurrent/restart/uncertain-ack retry, changed-body/config conflict, timeout/rejection/oversize/redirect, rate/attempt bounds and absence of submitted data in metadata/log/error output. Test actual rendered availability and form errors/retry in disposable origins. Existing tenant/protocol execution remains unchanged and must pass affected regressions after migration/build.

No external acceptance is enabled by these tests. External routing/credentials and approved publication/privacy terms remain activation decisions; the implemented local callback contract and disabled configuration are concrete reviewable artifacts. Continue automatically through unblocked work without reopening already deferred Google/GitHub/SMTP/AWS choices.

## Owner configuration and evidence

`python3 scripts/configure_enquiries.py` creates a disabled owner-only template and refuses to replace an existing file. The native adapter accepts only the explicitly configured local callback contract above; this command does not configure or activate SMTP, external routing or a booking provider. [Native qualification](planning/evidence/dev031-enquiry-delivery.json) and [rendered observations](planning/evidence/dev031-browser-review.json) identify the measured scope and remaining activation/accessibility checks.
