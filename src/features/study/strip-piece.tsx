import { useEffect } from 'react'
import { useModuleHost } from '@/kernel'
import { useOpenVault } from '@/session'
import { studySessionKey } from './labels'
import { ensureStudy, useLoaded } from './loaded'

// The session's strip over the panes (the shell's `strip`), drawn once. Empty until a session is
// kept on the device: a session stored by an earlier visit (a reload) brings the strip's code in,
// and so does the screen when it is shown. Light: nothing of the session comes before that.

export function StudyStripPiece() {
  const { local } = useModuleHost()
  const vaultId = useOpenVault().info.vaultId
  const loaded = useLoaded(vaultId)

  useEffect(() => {
    if (loaded !== null) return
    let alive = true
    void local
      .get<unknown>(studySessionKey(vaultId))
      .then((stored) => {
        if (alive && stored !== undefined) return ensureStudy(local, vaultId)
        return undefined
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [loaded, local, vaultId])

  if (loaded === null) return null
  const { StudyStripWiring } = loaded.code
  return <StudyStripWiring />
}
