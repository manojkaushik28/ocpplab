# Review interrupted run results at 200% browser zoom

**Description** Inspect a failed energy comparison and interrupted cleanup, open the exact retained frame and see when that frame becomes unavailable.

## Result review

Open **Test runs** and select a run. The comparison table links each retained frame by its recorded sequence. When a frame is absent from the latest evidence, the comparison keeps its historical verdict and displays the frame number as unavailable. Refreshing an existing frame link restores focus to its disclosure when present. An unavailable deep link focuses the explanation in the run status.

The isolated browser used one controlled run with a failed energy assertion, an unrecorded stop and uncertain cleanup. The planned and recorded comparison projections came from the existing assertion helpers. The displayed values were fixture inputs. No protocol exchange, cleanup or real execution occurred.

## Chrome verification

Chrome 159.0.8154.113 used a fresh profile with default zoom set to 200%. The 1,280-pixel window had a 640 CSS pixel viewport, device pixel ratio 2 and visual viewport scale 1. All four tested layouts fit the document width, with reduced motion requested.

- The page displayed Failed execution, Uncertain cleanup and a Blocked evidence gate. The first recorded cause and shared cleanup deadline remained separate. The planned stop was NotRun, without an invented observation.
- Tab reached the named planned and recorded assertion tables, then the original meter evidence link. Enter opened frame 6 and focused its summary. The expected 1,020 Wh and observed 1,010 Wh remained distinct.
- Refresh preserved the selected frame while it remained available. A subsequent controlled response omitted that frame. The status received focus and the recorded comparison displayed **Frame 6 unavailable** without a dead link.

The fixture passed 19 checks, including five visible keyboard focus checks. It issued only controlled reads and reported no off-origin requests or runtime exceptions.

## Reproduce

```sh
EVLAB_RESULT_ZOOM=root-slot-approved python3 -I -B tests/fixtures/result_zoom/owner.py
node node_modules/typescript/bin/tsc --noEmit
```

Use an isolated checkout, installed Chrome on macOS and existing Node dependencies. The preview bundles the actual console entry point and serves the standard run shell and styles through its own loopback port. The fixture records source hashes, browser observations and cleanup under `.local/qualification/dev021-zoom-*/report.json`. The original run closed both ports and removed the disposable profile.

This scope covers the mounted display and recovery behavior. Native execution, actual cancellation and cleanup, real account access, complete accessibility and release acceptance remain separate.
