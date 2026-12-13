import { createContext, useContext } from 'react'
import type { ShellLayout, ShellLayoutChange, ShellPort, ShellQuiet, TypedNotes } from '@/kernel'
import type { NotesPanels } from '@/features/notes/workspace/runtime'
import type { NavModeState } from './shell/nav-mode'
import type { SidebarState } from './shell/sidebar-state'
import type { PaneStore } from './panes/store'
import { focusInto } from './panes/focus'
import { paneTitle } from './panes/Workspace'
import { parseHash, routeHref } from './router'

// The shell's side of `host.shell` (src/kernel/host.ts): the window's arrangement a module may
// change for a while and give back, read from the shell's own stores when asked and arranged
// through them, and the quiet modules ask of the frame, which the shell shows (no numbers, no menu
// bar row) and the status line keeps (news held until a break). The module host lends it
// (./module-host.tsx) and feeds it what lives below the session: the panes, the notes' panels once
// the notes area is there, the navigation and the typed notes' titles.

/** What the shell's parts are, as the module host has them now. */
export interface ShellSources {
  panes: PaneStore
  /** How many panes fit side by side in the window. */
  room: number
  /** The notes' side panels; null until the notes area's code is there. */
  panels: NotesPanels | null
  navMode: NavModeState
  types: TypedNotes
}

/** How quiet the frame is now: each way while any module asks it. */
export interface QuietNow {
  counts: boolean
  menuBar: boolean
  news: boolean
}

export const NOT_QUIET: Readonly<QuietNow> = { counts: false, menuBar: false, news: false }

const QUIET_WAYS = ['counts', 'menuBar', 'news'] as const

export interface ShellPortHandle {
  port: ShellPort
  /**
   * Hands the port the parts it reads and arranges, following each for `subscribe`, until the
   * returned function is called.
   */
  feed: (sources: ShellSources) => () => void
  /** The quiet asked now: the same object until it changes. */
  quietNow: () => QuietNow
  subscribeQuiet: (listener: () => void) => () => void
}

function listeners(): { add: (listener: () => void) => () => void; emit: () => void } {
  const set = new Set<() => void>()
  return {
    add: (listener) => {
      set.add(listener)
      return () => {
        set.delete(listener)
      }
    },
    emit: () => {
      for (const listener of [...set]) listener()
    },
  }
}

export function createShellPort(sidebar: SidebarState): ShellPortHandle {
  let sources: ShellSources | null = null
  const changes = listeners()
  const quietChanges = listeners()
  const claims = new Set<ShellQuiet>()
  let quiet: QuietNow = NOT_QUIET

  const settle = () => {
    const next = { ...NOT_QUIET }
    for (const claim of claims) {
      for (const way of QUIET_WAYS) if (claim[way] === true) next[way] = true
    }
    if (QUIET_WAYS.every((way) => next[way] === quiet[way])) return
    quiet = QUIET_WAYS.some((way) => next[way]) ? next : NOT_QUIET
    quietChanges.emit()
  }

  const read = (): ShellLayout => {
    const layout = sources?.panes.getSnapshot() ?? null
    const route = parseHash(location.hash)
    return {
      sidebarCollapsed: sidebar.getSnapshot(),
      backlinksOpen: sources?.panels?.getSnapshot().backlinksOpen ?? null,
      maximized: layout?.maximized ?? null,
      focused: layout?.focused ?? '',
      panes: layout?.panes.map((pane) => pane.id) ?? [],
      room: sources?.room ?? 1,
      navigation: sources?.navMode.getSnapshot() ?? 'sidebar',
      page: { key: routeHref(route), title: paneTitle(route, sources?.types ?? null) },
    }
  }

  const arrange = async (change: ShellLayoutChange): Promise<void> => {
    // The sidebar first: its choice is saved on the device before it shows.
    const saving =
      change.sidebarCollapsed === undefined ? null : sidebar.setCollapsed(change.sidebarCollapsed)
    const now = sources
    if (now !== null) {
      if (change.backlinksOpen !== undefined) now.panels?.setBacklinksOpen(change.backlinksOpen)
      const { maximized } = change
      if (maximized !== undefined) {
        now.panes.update((layout) => {
          if (maximized === null) {
            return layout.maximized === null ? layout : { ...layout, maximized: null }
          }
          // As the panes keep it: the focused pane, among two or more.
          if (maximized !== layout.focused || layout.panes.length < 2) return layout
          return layout.maximized === maximized ? layout : { ...layout, maximized }
        })
      }
    }
    await saving
  }

  const port: ShellPort = {
    read,
    subscribe: changes.add,
    arrange,
    quiet(request) {
      // A claim of its own, even for an equal request: letting go of one leaves the other.
      const claim: ShellQuiet = { ...request }
      claims.add(claim)
      settle()
      let held = true
      return () => {
        if (!held) return
        held = false
        claims.delete(claim)
        settle()
      }
    },
    focusPane() {
      const layout = sources?.panes.getSnapshot()
      if (layout !== undefined) focusInto(layout.focused)
    },
  }

  return {
    port,
    feed(next) {
      sources = next
      // The page in focus is the address's (the focused pane's): a change of it is a change of route.
      window.addEventListener('hashchange', changes.emit)
      const stops = [
        () => {
          window.removeEventListener('hashchange', changes.emit)
        },
        sidebar.subscribe(changes.emit),
        next.panes.subscribe(changes.emit),
        next.navMode.subscribe(changes.emit),
        next.types.subscribe(() => {
          changes.emit()
        }),
        ...(next.panels === null ? [] : [next.panels.subscribe(changes.emit)]),
      ]
      changes.emit()
      return () => {
        for (const stop of stops) stop()
        if (sources === next) sources = null
      }
    },
    quietNow: () => quiet,
    subscribeQuiet: quietChanges.add,
  }
}

/** Lent around the screens by the module host. */
export const ShellQuietProvider = createContext<QuietNow>(NOT_QUIET)

/** How quiet the frame is now (the shell's numbers and menu bar row); not quiet outside the host. */
export function useShellQuiet(): QuietNow {
  return useContext(ShellQuietProvider)
}
