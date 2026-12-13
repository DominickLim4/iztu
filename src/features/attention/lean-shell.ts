import type { LeanFold, ShellLayoutChange, ShellPort } from '@/kernel'
import { adoptBacklinks, enterLean, leaveLean, type LeanLayout } from './lean'
import type { LayoutMemory, StoredLayout } from './layout-memory'

// Tela enxuta over the window the shell lends (`host.shell`) and the side lists the modules give
// (`leanFoldSlot`), as the mode's provider asks once its code is there. Each side arranges the
// window and the side lists, and writes the remembered layout, which ends the transition.

export interface LeanShell {
  shell: ShellPort
  folds: ReadonlyMap<string, LeanFold>
  memory: LayoutMemory
}

/**
 * Follows the preferences: entered once (remembering the layout), left once (putting back what the
 * person did not change meanwhile, T1).
 */
export function followLean(
  { shell, folds, memory }: LeanShell,
  lean: boolean,
  stored: StoredLayout | null,
): void {
  const now = shell.read()
  const current: LeanLayout = {
    sidebarCollapsed: now.sidebarCollapsed,
    backlinksOpen: now.backlinksOpen,
    maximized: now.maximized,
    menuBarShown: stored === null || stored.menuBarShown,
    folds: Object.fromEntries([...folds].map(([key, fold]) => [key, fold.folded()])),
  }
  if (lean && stored === null) {
    const entered = enterLean(current, {
      focused: now.focused,
      panes: now.room > 1 ? now.panes.length : 1,
    })
    const { applied } = entered
    void memory.set({ memory: entered, menuBarShown: applied.menuBarShown }).then(() => {
      void shell.arrange({
        sidebarCollapsed: applied.sidebarCollapsed,
        ...(applied.backlinksOpen === null ? {} : { backlinksOpen: applied.backlinksOpen }),
        ...(applied.maximized === null ? {} : { maximized: applied.maximized }),
      })
      for (const [key, folded] of Object.entries(applied.folds)) {
        if (folded !== null) folds.get(key)?.fold(folded)
      }
    })
  } else if (!lean && stored !== null) {
    const back = leaveLean(stored.memory, current, { focused: now.focused, paneIds: now.panes })
    const change: ShellLayoutChange = {}
    if (back.sidebarCollapsed !== current.sidebarCollapsed) {
      change.sidebarCollapsed = back.sidebarCollapsed
    }
    if (back.backlinksOpen !== null && back.backlinksOpen !== current.backlinksOpen) {
      change.backlinksOpen = back.backlinksOpen
    }
    if (back.maximized !== current.maximized) change.maximized = back.maximized
    void shell.arrange(change)
    for (const [key, folded] of Object.entries(back.folds)) {
      if (folded !== null && folded !== current.folds[key]) folds.get(key)?.fold(folded)
    }
    void memory.set(null)
  }
}

/** The notes area loaded while the mode was on: its backlinks panel joins in, put away. */
export function adoptLeanBacklinks({ shell, memory }: LeanShell, stored: StoredLayout): void {
  if (stored.memory.before.backlinksOpen !== null) return
  const open = shell.read().backlinksOpen
  if (open === null) return
  const adopted = adoptBacklinks(stored.memory, open)
  void shell.arrange({ backlinksOpen: false })
  void memory.set({ ...stored, memory: adopted })
}
