import { Suspense, useCallback, useMemo } from 'react'
import { fencedBlockSlot, useModuleHost, useModules, usePane, type ScreenProps } from '@/kernel'
import { useOpenVault, useSession, useVaultIndex } from '@/session'
import { useMountedFs } from '@/session/mounted'
import type { ReviewInput } from '@/vault'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'
import { pickLooseQuizzes } from './loose'
import type { LooseQuiz } from './loose-quizzes'
import { useReviewMix } from './mix-device'
import { reviewPlace, type ReviewLocation } from './places'
import { ReviewScreen } from './ReviewScreen'
import type { LooseItem } from './session'

// Revisão's screen in a pane, loaded on demand: the queue, the session and its summary, with what
// they ask of the app (the event log, the status line, the device, the pane beside) reached through
// the module host and the session. Its notes, problems and lessons open beside it.

const text = {
  linkMissing: (target: string) => `Nenhuma nota chamada “${target}”.`,
}

/** The loose quizzes of mixed sessions, by key: a session outlives its screen while the page lives. */
const looseQuizzes = new Map<string, LooseQuiz>()

export function ReviewRoute({ location, headingRef }: ScreenProps<ReviewLocation>) {
  const host = useModuleHost()
  const pane = usePane()
  const vault = useOpenVault()
  // Lessons of a class's course shown on this device (read-only) are read through the mounts too.
  const fs = useMountedFs()
  const session = useSession()
  const index = useVaultIndex()
  // A quiz of a lesson is drawn by the module that draws the 'quiz' block in a note (Cursos).
  const Quiz = useModules().slot(fencedBlockSlot).get('quiz')?.value
  const mix = useReviewMix(host.local)

  const loose = useMemo(
    () => ({
      load: async (): Promise<LooseItem[]> => {
        if (index === null) return []
        const [courseList, { loadLooseQuizzes }] = await Promise.all([
          index.contribution(COURSES_LIST),
          import('./loose-quizzes'),
        ])
        const found = await loadLooseQuizzes(fs, pickLooseQuizzes(courseList))
        for (const quiz of found) looseQuizzes.set(quiz.key, quiz)
        return found.map(({ key, lesson, course }) => ({ key, lesson, course }))
      },
      render: (item: LooseItem) => {
        const quiz = looseQuizzes.get(item.key)
        if (quiz === undefined || Quiz === undefined) return null
        // Its code may still be on its way: the rest of the session stays on screen meanwhile.
        return (
          <Suspense fallback={null}>
            <Quiz language="quiz" source={quiz.source} path={quiz.path} topLevel earlier={[]} />
          </Suspense>
        )
      },
    }),
    [Quiz, index, fs],
  )

  const onAutoStarted = useCallback(() => {
    pane.go(reviewPlace(false), { replace: true })
  }, [pane])
  const recordReview = useCallback(
    (input: ReviewInput, at: Date) =>
      host.record((log, device) => log.newReviewEvent(input, device, at)),
    [host],
  )
  const announceReview = useCallback(
    (message: string, tone: 'positive' | 'negative' = 'positive') => {
      host.announce(message, tone)
    },
    [host],
  )

  return (
    <ReviewScreen
      headingRef={headingRef}
      vaultId={vault.info.vaultId}
      autoStart={location.start}
      onAutoStarted={onAutoStarted}
      recordReview={recordReview}
      openSource={(path) => {
        pane.go({ name: 'note', path }, { beside: true })
      }}
      openProblem={(dir) => {
        pane.go({ name: 'item', path: `${dir}/problem.md` }, { beside: true })
      }}
      openLink={(target, from) => {
        // Beside, as the card's source: a lesson on its course's screen, any other note as it is.
        const missing = () => {
          host.announce(text.linkMissing(target), 'negative')
        }
        const open = session.index()
        if (open === null) {
          missing()
          return
        }
        open.resolveLink(target, from).then((path) => {
          if (path === null) {
            missing()
            return
          }
          pane.go(host.linkPlace(path), { beside: true })
        }, missing)
      }}
      announce={announceReview}
      {...(mix === undefined ? {} : { mix })}
      loose={loose}
    />
  )
}
