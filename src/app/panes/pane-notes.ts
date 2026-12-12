import { useMemo, useSyncExternalStore } from 'react'
import type { PaneNotes } from '@/kernel'
import { appPlaceOf, type Route } from '@/app/router'
import { companionOf, companionShown } from './layout'
import { usePaneActions } from './pane-actions'
import { usePaneLayout, usePanes } from './panes-host'

// "Notas ao lado" as a pane lends it to its screen (src/kernel/host.ts, `ModulePane.notes`): the
// panes' own pair of a course's screen and the notes area, over the layout, the panes' actions and
// this device's prefs (`notes-beside`). Only a screen that shows a course or a lesson has it.

/** The notes beside the pane `id`, which shows `route`; null unless it shows a course's place. */
export function usePaneNotes(id: string, route: Route): PaneNotes | null {
  const { capacity, beside } = usePanes()
  const layout = usePaneLayout()
  const actions = usePaneActions()
  const list = useSyncExternalStore(beside.subscribe, () => beside.getSnapshot().topics)
  const showsCourse = appPlaceOf(route) !== null
  const companion = companionOf(layout)
  const paired = companion !== null && companion.course.id === id
  const shown = paired && companionShown(layout, capacity)
  const side = paired ? companion.notesSide : 'right'
  return useMemo<PaneNotes | null>(
    () =>
      showsCourse
        ? {
            paired,
            shown,
            side,
            open: () => {
              void actions.openNotesBeside(id)
            },
            close: () => {
              void actions.closeNotesBeside()
            },
            swap: actions.swapNotesBeside,
            list,
            setList: (open) => {
              beside.set({ topics: open })
            },
          }
        : null,
    [actions, beside, id, list, paired, showsCourse, shown, side],
  )
}
