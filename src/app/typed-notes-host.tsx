import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useOpenVault, useSession } from '@/session'
import { forgetNoteEdits } from './note-edit'
import { createAppCatalog, type AppCatalog } from './typed-notes'

// The app's catalog for the whole app, while a vault is open (see ./typed-notes): which notes are
// typed and their titles, read from the index's catalog. The notes show their titles, the focus
// timer names its subject by them, and a module's places read what each file is (a lesson's note
// leads to its course). It sits outside every host that reads it.

const TypedNotesContext = createContext<AppCatalog | null>(null)

export function TypedNotesHostProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  const vaultId = useOpenVault().info.vaultId
  const catalog = useMemo(() => createAppCatalog(session), [session])
  useEffect(() => catalog.start(), [catalog])
  // A note asked for in the editor is asked for in this vault only.
  useEffect(() => forgetNoteEdits, [vaultId])
  return <TypedNotesContext value={catalog}>{children}</TypedNotesContext>
}

export function useTypedNotes(): AppCatalog {
  const catalog = useContext(TypedNotesContext)
  if (catalog === null) throw new Error('useTypedNotes needs a TypedNotesHostProvider above it')
  return catalog
}
