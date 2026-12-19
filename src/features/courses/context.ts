import { createContext, useContext, useMemo } from 'react'
import { usePane } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import type { ActivityServices } from './services'

// What the provider (./provider) gives the activities it draws in the notes (./accessories): the
// services they share, and the way a link of an activity's text leads to its note. Apart from the
// provider so that the activities' code, loaded on demand, does not carry the provider's.

export interface Activities {
  /** The services, with links for the focused pane (the palette's). */
  services: ActivityServices
  /**
   * The note a link between notes in an activity's text points to, from note `from`, given to
   * `found`; when there is none, the status line says so.
   */
  resolveLink: (target: string, from: VaultPath, found: (path: VaultPath) => void) => void
}

export const ActivitiesContext = createContext<Activities | null>(null)

function useActivities(): Activities {
  const activities = useContext(ActivitiesContext)
  if (activities === null) throw new Error('useActivityServices needs the CoursesProvider above it')
  return activities
}

/** The services as an activity drawn in a pane uses them: a link opens its note in that pane, or beside it. */
export function useActivityServices(): ActivityServices {
  const pane = usePane()
  const { services, resolveLink } = useActivities()
  return useMemo<ActivityServices>(
    () => ({
      ...services,
      openLink: (target, from, beside) => {
        resolveLink(target, from, (path) => {
          pane.go({ name: 'file', path }, { beside })
        })
      },
    }),
    [pane, resolveLink, services],
  )
}
