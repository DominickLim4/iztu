// "Novo problema" and "Importar problemas…", asked for from anywhere (the palette, "Novo", the
// list) and done by the provider mounted while a vault is open: it loads the dialogs' code, then
// shows the one asked for.

let maker: (() => void) | null = null

/** Shows the "Novo problema" guide, through the provider mounted now. */
export function newProblem(): void {
  maker?.()
}

/** The provider's way to show the guide, until the returned function is called. */
export function provideNewProblem(make: () => void): () => void {
  maker = make
  return () => {
    if (maker === make) maker = null
  }
}

let importer: (() => void) | null = null

/** Shows "Importar problemas…", through the provider mounted now. */
export function importProblems(): void {
  importer?.()
}

/** The provider's way to show the import, until the returned function is called. */
export function provideImportProblems(make: () => void): () => void {
  importer = make
  return () => {
    if (importer === make) importer = null
  }
}
