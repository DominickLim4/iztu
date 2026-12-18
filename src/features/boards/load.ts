// The boards' code (screens, runtime), loaded on demand: the definition's screen and the provider's
// runtime come from this one import. Only the definition's side (./module, ./provider) imports
// this file, so the loader stays with the shell's code; ./bridge gets it from the provider.
export function loadBoards() {
  return import('./index')
}
