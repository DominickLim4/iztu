import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useOpenVault, useSession } from '@/session'
import { forgetNoteEdits } from './note-edit'
import { createCourseCatalog, type CourseCatalog } from './typed-notes'

// The typed notes for the whole app, while a vault is open: which notes are lessons, courses,
// problems and roadmaps, and their titles, read from the index. The notes show their titles, the
// focus timer names its subject by them, and a lesson's note leads to its course by them. It sits
// outside every host that reads it.

const TypedNotesContext = createContext<CourseCatalog | null>(null)

export function TypedNotesHostProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  const vaultId = useOpenVault().info.vaultId
  const catalog = useMemo(() => createCourseCatalog(session), [session])
  useEffect(() => catalog.start(), [catalog])
  // A note asked for in the editor is asked for in this vault only.
  useEffect(() => forgetNoteEdits, [vaultId])
  return <TypedNotesContext value={catalog}>{children}</TypedNotesContext>
}

export function useTypedNotes(): CourseCatalog {
  const catalog = useContext(TypedNotesContext)
  if (catalog === null) throw new Error('useTypedNotes needs a TypedNotesHostProvider above it')
  return catalog
}
