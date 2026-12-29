let listener: (() => void) | undefined;
export function onCurrentAuthUnavailable(callback: () => void) {
  listener = callback;
  return () => { listener = undefined; };
}
export function authLost() {
  listener?.();
}
