# Dedicated transient reader — controlled stream checks

The actual `apps/api/offline_trace/validated_reader.ts` is exercised over controlled
IncomingMessage-shaped EventEmitter inputs. Its exact four-file source closure has
no service/auth/catalog/private-schema substitute or runtime HTTP import. No socket
or actual server is started. Module/global transport and timer tripwires remain on.

The local gate requires the caller's literal `localDeployment === true` and actual
socket peer exactly 127.0.0.1, ::1 or ::ffff:127.0.0.1. Host, Forwarded and
X-Forwarded headers are never local-connection evidence. The test proves spoofed
headers cannot upgrade remote peers or a false/non-boolean deployment flag; it
does not claim HTTP origin/CSRF/authentication or safe reverse-proxy deployment.
The caller still authenticates and authorizes the exact scoped operation first.

The transport cap remains `2 * 16 MiB + 512` bytes, distinct from the later 16 MiB
raw NDJSON/projection limits. Content-Length must be a whole decimal declaration
within that cap, with exact streamed-byte agreement. Stream overflow rejects even
without a declaration. This reader never calls an arbitrary header/chunk.toString.

Buffer UTF8 decoding is validated after full chunk assembly, preserving split
multibyte sequences and rejecting replacement-decoded invalid encodings. String
chunks are accepted only when their UTF8 round trip preserves the string; a
caller that already replacement-decoded bytes cannot use this reader to prove
what the original bytes were. The production caller must keep the original
IncomingMessage byte stream. No content-encoding decompression is implemented.

Malformed JSON, aborted/error/premature-close and already-ended/destroyed streams
fail with static ControlError metadata. Raw body, header values, supplied errors
and their descriptions/prototypes never enter error messages. Completed success
is not overridden by later end/close/error events. The returned value is still
unknown raw JSON for transient ownership by validation; body DTO validation,
selected schema checks, source proof and privacy of downstream persistence are
outside this reader. No physical-memory erasure claim is made.

Run `python3 tests/trace_validated_reader_test.py` for strict TypeScript, the exact
closed bundle and controlled local-gate/framing/UTF8/interrupt/privacy checks.
