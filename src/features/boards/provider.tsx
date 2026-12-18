import { useEffect, type ReactNode } from 'react'
import { useModuleHost } from '@/kernel'
import { useOpenVault, useSession } from '@/session'
import { attachBoards, ensureBoards } from './bridge'
import { loadBoards } from './load'

// Quadros around the shell: it hands the open vault to the boards (./bridge), whose code loads on
// first use (a board shown in a pane, "Novo quadro", or a board change left by a page that closed).
// Light: nothing of the boards' code is imported here.

/** A page that just reloaded may hold its changes a moment longer: they are looked for again. */
const RECOVERY_TRIES_MS = [0, 300, 1500, 5000]
const DRAFT_PREFIX = 'board:'

export function BoardsProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  const vault = useOpenVault()
  const { announce } = useModuleHost()

  useEffect(() => {
    const recovery = session.recovery()
    const detach = attachBoards(
      {
        fs: vault.fs,
        recovery,
        registerPendingWrite: session.registerPendingWrite,
        announce,
      },
      loadBoards,
    )
    // Board changes left by a page that closed are taken up when the vault opens.
    const check = async () => {
      if (recovery === null) return
      await recovery.adoptOrphans().catch(() => [])
      if (recovery.keys().some((key) => key.startsWith(DRAFT_PREFIX))) {
        await (await ensureBoards()).recover()
      }
    }
    const timers = RECOVERY_TRIES_MS.map((ms) =>
      setTimeout(() => {
        check().catch(() => undefined)
      }, ms),
    )
    return () => {
      for (const timer of timers) clearTimeout(timer)
      detach()
    }
  }, [announce, session, vault])

  return children
}
