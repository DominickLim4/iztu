import type { VaultPath } from '@/platform/types'
import type { CatalogEntry } from '@/vault'

// What the app knows of the vault's catalog (VaultIndex.catalog: the things found by name, each a
// kind of a module) while a vault is open, read again when the index changes. A module's place for
// a file of its folders may depend on what the index read of it (Cursos reads a lesson's note on
// its course's screen, in the course and at the target its outline gives it): its `ofPath` asks
// here. The app installs it; while none is installed (no vault open), nothing is an entry.

export interface CatalogLookup {
  /** The entry of kind `kind` the file at `path` is (compared as the vault compares names). */
  entry(path: VaultPath, kind: string): CatalogEntry | null
}

/** Installed lookups, latest last; the latest is the one in use. */
let installed: readonly { lookup: CatalogLookup }[] = []

/** Puts `lookup` in use until the returned function is called. */
export function installCatalog(lookup: CatalogLookup): () => void {
  const entry = { lookup }
  installed = [...installed, entry]
  return () => {
    installed = installed.filter((each) => each !== entry)
  }
}

/** The entry of kind `kind` at `path` in the app's catalog; null for none, or no open vault. */
export function catalogEntry(path: VaultPath, kind: string): CatalogEntry | null {
  return installed.at(-1)?.lookup.entry(path, kind) ?? null
}
