import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { focusedPlace, getModules, go, registerModuleCommands, useModuleHost } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { useOpenVault, useSession } from '@/session'
import { createCoursesCatalog } from './catalog'
import { ActivitiesContext, type Activities } from './context'
import { COURSES_ID, coursesLabels as text } from './labels'
import type { ActivityServices } from './services'

// The provider of the activities written in notes, mounted around the shell while a vault is open.
// The activities' code (the blocks, their form) loads on first use: it reads YAML, which stays out
// of the first load. What must work without it lives here: the services the blocks share (the
// log's records, the status line, where a link of an activity's text leads) and "Concluir aula" in
// the palette, on a lesson's note of courses/ (the person's courses open as notes). Light: the
// first load carries it.

export type ActivitiesCode = typeof import('./index')

let loadingCode: Promise<ActivitiesCode> | null = null

/** The activities' code, kept once it arrived; a failed load is forgotten, so the next try loads. */
export function loadActivitiesCode(): Promise<ActivitiesCode> {
  loadingCode ??= import('./index').catch((error: unknown) => {
    loadingCode = null
    throw error
  })
  return loadingCode
}

export function CoursesProvider({ children }: { children: ReactNode }) {
  const host = useModuleHost()
  const { local, apple } = host
  const session = useSession()
  const vaultId = useOpenVault().info.vaultId

  // Read when a record is made, so a new host never makes new services for the parts on screen.
  const latest = useRef(host)
  useLayoutEffect(() => {
    latest.current = host
  })

  const catalog = useMemo(() => createCoursesCatalog(session), [session])
  useEffect(() => catalog.start(), [catalog])

  const resolveLink = useCallback<Activities['resolveLink']>(
    (target, from, found) => {
      const index = session.index()
      const resolved = index === null ? Promise.resolve(null) : index.resolveLink(target, from)
      resolved.then(
        (path: VaultPath | null) => {
          if (path === null) latest.current.announce(text.linkMissing(target), 'negative')
          else found(path)
        },
        () => {
          latest.current.announce(text.linkMissing(target), 'negative')
        },
      )
    },
    [session],
  )

  const services = useMemo<ActivityServices>(
    () => ({
      vaultId,
      local,
      recordActivity: (input) =>
        latest.current.record((log, device) => log.newActivityEvent(input, device)),
      recordLessonDone: (input) =>
        latest.current.record((log, device) => log.newLessonDoneEvent(input, device)),
      announce: (message, tone = 'positive') => {
        latest.current.announce(message, tone)
      },
      // Here, without a pane, a link opens in the focused pane (./context: in a part's own pane).
      openLink: (target, from) => {
        resolveLink(target, from, (path) => {
          go({ name: 'file', path })
        })
      },
      runShortcut: apple
        ? { label: '⌘Enter', aria: 'Meta+Enter' }
        : { label: 'Ctrl+Enter', aria: 'Control+Enter' },
    }),
    [apple, local, resolveLink, vaultId],
  )

  // "Concluir aula": on a lesson's note of courses/ the focused pane shows, not done yet.
  useEffect(() => {
    const definition = getModules().byId(COURSES_ID)
    if (definition === undefined) return undefined
    const focusedLesson = () => {
      const place = focusedPlace()
      return place?.name === 'note' ? catalog.lessonAt(place.path) : null
    }
    return registerModuleCommands(definition, [
      {
        id: 'courses.conclude',
        title: text.concludeLesson,
        keywords: text.keywords['courses.conclude'],
        run: async () => {
          const found = focusedLesson()
          const lesson = found?.lesson.id
          const course = found?.course.id
          if (found === null || lesson === undefined || course === undefined) return
          const say = latest.current.announce
          const result = await services.recordLessonDone({ lesson, course })
          if (result.status === 'failed') say(text.recordFailed, 'negative')
          else if (result.status === 'queued') say(text.lessonDoneQueued, 'positive')
          else say(text.lessonDone(found.lesson.title), 'positive')
        },
        when: () => {
          const found = focusedLesson()
          return (
            found !== null &&
            !found.lesson.done &&
            found.lesson.id !== undefined &&
            found.course.id !== undefined
          )
        },
      },
    ])
  }, [catalog, services])

  const activities = useMemo<Activities>(() => ({ services, resolveLink }), [resolveLink, services])
  return <ActivitiesContext value={activities}>{children}</ActivitiesContext>
}
