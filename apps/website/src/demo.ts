// Perry owns the preview clock and transitions. The browser bridge only renders
// semantic HTML and passes numeric user actions across this documented FFI.
declare function labInitialStage(): number;
declare function labAction(): number;
declare function labRender(stage: number, playing: number, failure: number): void;

let stage = labInitialStage();
let playing = 0;
let failure = 0;
let lastStep = Date.now();
labRender(stage, playing, failure);

setInterval(() => {
  const action = labAction();
  let changed = false;
  if (action === 1) {
    if (stage === 5) stage = 0;
    playing = 1;
    lastStep = Date.now();
    changed = true;
  }
  if (action === 2) { playing = 0; changed = true; }
  if (action === 3) { stage = Math.min(5, stage + 1); playing = 0; changed = true; }
  if (action === 4) { stage = 0; playing = 0; failure = 0; changed = true; }
  if (action === 5) { failure = 1 - failure; playing = 0; stage = 5; changed = true; }
  if (action >= 10 && action <= 15) { stage = action - 10; playing = 0; changed = true; }
  if (playing === 1 && Date.now() - lastStep >= 1800) {
    stage = Math.min(5, stage + 1);
    lastStep = Date.now();
    if (stage === 5) playing = 0;
    changed = true;
  }
  if (changed) labRender(stage, playing, failure);
}, 100);
