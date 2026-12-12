import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
  type Ref,
} from 'react'
import { HomeScreen } from '@/features/home'
import { EntryMenu, NameField, notesViewFolderName, parentPath } from '@/features/notes/files'
import { SettingsScreen } from '@/features/settings'
import type { VaultPath } from '@/platform/types'
import { useIndexData, useOpenVault, useSession, useToday, useVaultIndex } from '@/session'
import { taskFacts, type IndexedTask, type ReviewInput, type VaultIndex } from '@/vault'
import type { LooseItem } from '@/features/review'
import { Button, Spinner } from '@/ui'
import { fencedBlockSlot, getCommands, isAvailable, useModules } from '@/kernel'
import { findByShortcut } from './commands/shortcuts'
import { DeckRoute, DecksRoute } from './decks-routes'
import { ProfileRoute } from './profile-host'
import { useDrawingsHost, type LoadedDrawings } from './drawings-host'
import { useEventsHost, useLogVersion } from './events-host'
import { loadReviewModule, useReviewMix, type ReviewModule } from './review-host'
import { loadLooseQuizzes, type LooseQuiz } from './loose-practice'
import { StudyRoute } from './study-host'
import { ModuleRoute } from './module-route'
import { useModuleSettingsRows } from './module-settings'
import { useModuleHomeBlocks } from './module-home'
import { HealthRoute } from './health-host'
import { setHomeEditing, useHomeEditing, useHomeLayout } from './home-host'
import { openDayClose, useDayClosed } from './day-close-host'
import { useDayTasks } from './day-tasks'
import { musicSettingsSlots } from './music-host'
import { AttentionSettingsSlot } from './attention-host'
import { ReadingSettingsSlot } from './reading-host'
import { GuidesSettingsSlot } from './guides/guides-host'
import { DiagnosticsSettingsSlot } from './diagnostics-host'
import { useFilesHost } from './files-host'
import { useNotesHost, type LoadedNotes } from './notes-host'
import { usePaneActions } from './panes/pane-actions'
import { usePaneScope, usePanes } from './panes/panes-host'
import { routeForFile, routeHref, routeOfPlace, type Route } from './router'
import { forgetNoteEdit, noteEditRequested } from './note-edit'
import { useTypedNotes } from './typed-notes-host'
import { OfflineHint, useOfflineControls } from './offline/OfflineContext'
import { useAppUpdateControls } from './updates/AppUpdateContext'
import { useAnnounce } from './shell/Announcer'
import { FirstSteps, useFirstStepsStored } from './start/FirstSteps'
import { strings } from './strings'
import { useTheme, useThemeController } from './theme/ThemeContext'
import { isThemeChoice, isThemeKey, type ThemeSetting } from './theme/theme'
import { ThemeCreatorSlot } from './theme/creator-host'
import { fadeThemeChange } from '@/ui/motion'
import { faceInfo, type FaceId } from '@/ui'
import { useNoteFaces, useNoteFacesState } from './NoteFacesContext'
import { useNavMode, useNavModeState } from './NavModeContext'
import { useNavLayout } from './shell/nav-layout'

/**
 * "Áreas do app" in Configurações › Aparência loads apart: the first page never carries the reorder
 * list. If it cannot load (offline before it was ever fetched), the row stays empty.
 */
const NavAreasSetting = lazy<ComponentType>(() =>
  import('./shell/NavAreasSetting').then(
    (module) => ({ default: module.NavAreasSetting }),
    () => ({ default: () => null }),
  ),
)

export interface RouteViewProps {
  route: Route
  headingRef: Ref<HTMLHeadingElement>
  apple: boolean
  /** The pane's own controls, for screens whose top strip is the pane's header (the notes). */
  paneChrome?: ReactNode
}

/**
 * The screen for each route, in the pane it is drawn in. Screens get what they need from the app
 * as props; their navigation stays in their pane.
 */
export function RouteView({ route, headingRef, apple, paneChrome }: RouteViewProps) {
  const theme = useThemeController()
  const { setting, theme: shown, systemDark, custom } = useTheme()
  const offline = useOfflineControls()
  const appUpdates = useAppUpdateControls()
  // On the computer the vault is a folder the person picks; linking a music account there would
  // need the window to leave for the provider's page, which the desktop app does not allow.
  const desktop = useSession().vaultFolders() !== null
  const faces = useNoteFaces()
  const facesState = useNoteFacesState()
  const navModeState = useNavModeState()
  const navMode = useNavMode()
  const modules = useModules()
  const moduleSettingsRows = useModuleSettingsRows()

  switch (route.name) {
    case 'home':
      return <HomeRoute headingRef={headingRef} />
    case 'notes':
    case 'note':
    case 'trash':
    case 'file':
      return (
        <NotesRoute route={route} headingRef={headingRef} apple={apple} paneChrome={paneChrome} />
      )
    case 'drawing':
      return (
        <DrawingRoute
          path={route.path}
          headingRef={headingRef}
          apple={apple}
          paneChrome={paneChrome}
        />
      )
    case 'review':
      return <ReviewRoute start={route.start} headingRef={headingRef} />
    case 'study':
      return <StudyRoute headingRef={headingRef} />
    case 'decks':
      return <DecksRoute category={route.category} headingRef={headingRef} />
    case 'deck':
      return <DeckRoute dir={route.dir} headingRef={headingRef} />
    case 'health':
      return <HealthRoute headingRef={headingRef} />
    case 'profile':
      return <ProfileRoute headingRef={headingRef} />
    case 'module': {
      const definition = modules.byId(route.module)
      // A module no longer installed (its route's address is already Início's).
      if (definition?.route === undefined) return <HomeRoute headingRef={headingRef} />
      return (
        <ModuleRoute
          key={definition.id}
          definition={definition}
          route={definition.route}
          path={route.path}
          query={route.query}
          headingRef={headingRef}
          apple={apple}
          paneChrome={paneChrome}
        />
      )
    }
    case 'settings':
      return (
        <SettingsScreen
          section={route.section}
          sectionHref={(section) => routeHref({ name: 'settings', section })}
          healthHref={routeHref({ name: 'health' })}
          diagnostics={<DiagnosticsSettingsSlot />}
          headingRef={headingRef}
          offline={offline}
          appUpdates={appUpdates}
          music={musicSettingsSlots({ accounts: !desktop })}
          accessibility={{
            attention: <AttentionSettingsSlot />,
            reading: <ReadingSettingsSlot />,
            guides: <GuidesSettingsSlot />,
          }}
          extraRows={moduleSettingsRows}
          appearance={{
            setting,
            shown,
            systemDark,
            onChoose: (choice, pointer) => {
              if (!isThemeChoice(choice)) return
              if (pointer) fadeThemeChange(() => theme.choose(choice))
              else void theme.choose(choice)
            },
            onChange: (next) => {
              const { choice, light, dark } = next
              if (!isThemeChoice(choice) || !isThemeKey(light) || !isThemeKey(dark)) return
              const value: ThemeSetting = { choice, light, dark }
              void theme.setSetting(value)
            },
            custom: custom.map(({ key, name, scheme }) => ({ key, name, scheme })),
            creator: <ThemeCreatorSlot />,
            faces: {
              override: facesOverride(custom.find((entry) => entry.key === shown)),
              value: faces,
              onChange: (next) => {
                void facesState.set(next)
              },
            },
            areas: (
              <Suspense fallback={null}>
                <NavAreasSetting />
              </Suspense>
            ),
            navigation: {
              value: navMode,
              onChange: (next) => {
                void navModeState.setMode(next)
              },
            },
          }}
        />
      )
  }
}

/** What the created theme on screen sets for notes' titles and text, said in Fontes das notas. */
function facesOverride(
  entry: { name: string; fonts: { titles: FaceId | null; text: FaceId | null } } | undefined,
) {
  if (entry === undefined || (entry.fonts.titles === null && entry.fonts.text === null)) return null
  return {
    theme: entry.name,
    title: entry.fonts.titles === null ? null : faceInfo(entry.fonts.titles).name,
    text: entry.fonts.text === null ? null : faceInfo(entry.fonts.text).name,
  }
}

const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone

/** The reviews to do today, as the queue counts them: due items and new cards. */
const readReviewCount = (index: VaultIndex): Promise<number> =>
  index
    .reviewQueue(new Date().toISOString(), TIME_ZONE)
    .then((queue) => queue.counts.due + queue.fresh.length)

/** Every task of the vault, for the greeting's count (Início's own reading until the B2). */
const readTasks = (index: VaultIndex): Promise<IndexedTask[]> => index.tasks()

/** Where a note sits in "Minhas notas"; null for a lesson, a statement or a track. */
const notePlace = (path: VaultPath): string | null => notesViewFolderName(parentPath(path))
const isMyNote = (path: VaultPath): boolean => notePlace(path) !== null

/** Início, with the day's tasks a module gives (its capture field, its list) drawn in it. */
function HomeRoute({ headingRef }: { headingRef: Ref<HTMLHeadingElement> }) {
  const today = useToday()
  const { local, openEntry } = useFilesHost()
  const tasks = useIndexData(readTasks)
  const dayTasks = useDayTasks()
  const reviews = useIndexData(readReviewCount)
  const logVersion = useLogVersion()
  const { layout, arrange } = useHomeLayout()
  const hiddenAreas = useNavLayout().hidden
  const moduleBlocks = useModuleHomeBlocks()
  const editing = useHomeEditing()
  const dayClosed = useDayClosed(today)
  const announce = useAnnounce()
  const firstSteps = useFirstStepsStored(local)
  const taskCounts = useMemo(
    () => (tasks.status === 'ready' ? taskFacts(tasks.value, today) : null),
    [tasks, today],
  )
  const openNote = useCallback(
    (path: VaultPath) => {
      openEntry(path, 'note', { background: false })
    },
    [openEntry],
  )
  // Leaving Início leaves "Organizar Início" too: coming back shows the blocks.
  useEffect(
    () => () => {
      setHomeEditing(false)
    },
    [],
  )
  return (
    <HomeScreen
      headingRef={headingRef}
      today={today}
      taskCounts={taskCounts}
      reviews={reviews.status === 'ready' ? reviews.value : reviews.status === 'error' ? 0 : null}
      reviewHref={routeHref({ name: 'review', start: true })}
      studyHref={routeHref({ name: 'study' })}
      logVersion={logVersion}
      todayTasks={dayTasks === null ? null : <dayTasks.List />}
      capture={dayTasks === null ? null : <dayTasks.Capture />}
      tasksHref={dayTasks === null ? null : routeHref(routeOfPlace(dayTasks.all))}
      noteHref={noteHref}
      openNote={openNote}
      notePlace={notePlace}
      start={<FirstSteps local={local} stored={firstSteps} isMine={isMyNote} />}
      startPending={!firstSteps.read}
      layout={layout}
      onArrange={arrange}
      editing={editing}
      onEditingChange={setHomeEditing}
      onCloseDay={openDayClose}
      dayClosed={dayClosed}
      announce={announce}
      hiddenAreas={hiddenAreas}
      extraBlocks={moduleBlocks}
    />
  )
}

function noteHref(path: VaultPath): string {
  return routeHref({ name: 'note', path })
}

type Loading =
  { status: 'loading' } | { status: 'ready'; loaded: LoadedNotes } | { status: 'error' }

/** The notes area, loaded on first use; a real loading state stands in until it is ready. */
function NotesRoute({
  route,
  headingRef,
  apple,
  paneChrome,
}: {
  route: Extract<Route, { name: 'notes' | 'note' | 'trash' | 'file' }>
  headingRef: Ref<HTMLHeadingElement>
  apple: boolean
  paneChrome: ReactNode
}) {
  const { ensure, loaded } = useNotesHost()
  const pane = usePaneScope()
  const panes = usePaneActions()
  const { navigate } = pane
  const goTo = useCallback(
    (path: VaultPath | null, options?: { replace?: boolean }) => {
      const route: Route = path === null ? { name: 'notes', resume: false } : routeForFile(path)
      // A drawing reached from a note (its embed, a link) opens beside the note.
      if (route.name === 'drawing') void panes.openBeside(route)
      else navigate(route, options)
    },
    [navigate, panes],
  )
  const onElsewhere = useCallback(
    (path: VaultPath, group: string) => {
      panes.reveal(pane.id, path, group)
    },
    [pane.id, panes],
  )
  const { actions } = useFilesHost()
  const announce = useAnnounce()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const redirect = useLessonRedirect(route, loaded)

  useEffect(() => {
    let current = true
    ensure().catch(() => {
      if (current) setFailed(true)
    })
    return () => {
      current = false
    }
  }, [ensure, attempt])

  useEffect(() => {
    if (redirect !== null && redirect !== 'wait') navigate(redirect, { replace: true })
  }, [navigate, redirect])

  const announceNotes = useCallback(
    (message: string, tone: 'positive' | 'negative' = 'positive') => {
      announce(message, tone)
    },
    [announce],
  )

  const state: Loading =
    loaded !== null && redirect === null
      ? { status: 'ready', loaded }
      : failed
        ? { status: 'error' }
        : { status: 'loading' }

  if (state.status !== 'ready') {
    return (
      <div className="notes-loading" aria-busy={state.status === 'loading'}>
        <div className="notes-loading-tabs">{paneChrome}</div>
        <div className="notes-loading-body">
          <h1 ref={headingRef} tabIndex={-1}>
            {strings.notes.title}
          </h1>
          {state.status === 'loading' ? (
            <p className="notes-loading-status" role="status">
              <Spinner size={14} label={null} />
              {strings.notes.loading}
            </p>
          ) : (
            <div className="notes-loading-status" role="alert">
              <p>{strings.notes.loadFailed}</p>
              <OfflineHint
                onOnline={() => {
                  setFailed(false)
                  setAttempt((value) => value + 1)
                }}
              />
              <Button
                size="sm"
                onClick={() => {
                  setFailed(false)
                  setAttempt((value) => value + 1)
                }}
              >
                {strings.notes.retry}
              </Button>
            </div>
          )}
          <div className="notes-loading-lines" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
    )
  }

  const { module, runtime } = state.loaded
  const NotesScreen = module.NotesScreen
  return (
    <NotesScreen
      runtime={runtime}
      route={
        route.name === 'note'
          ? { kind: 'note', path: route.path }
          : route.name === 'trash'
            ? { kind: 'trash' }
            : route.name === 'file'
              ? { kind: 'file', path: route.path }
              : { kind: 'list', resume: route.resume }
      }
      group={pane.id}
      onElsewhere={onElsewhere}
      openBeside={(path) => {
        void panes.openBeside(routeForFile(path))
      }}
      {...(paneChrome === null || paneChrome === undefined ? {} : { tabbarEnd: paneChrome })}
      files={actions}
      noteHref={noteHref}
      listHref={routeHref({ name: 'notes', resume: false })}
      navigate={goTo}
      headingRef={headingRef}
      apple={apple}
      announce={announceNotes}
    />
  )
}

/** How long a note of courses/ waits for the catalog of lessons before it opens as a note. */
const LESSON_WAIT_MS = 3000

/**
 * The course screen a lesson's note address leads to: a lesson of an outline is read on its
 * course's screen, unless it is being edited ("Editar aula", or a tab of it is open in the notes).
 * 'wait' while that cannot be told yet (the notes or the catalog of lessons still loading, for a
 * note under courses/); null to show the note.
 */
function useLessonRedirect(
  route: Extract<Route, { name: 'notes' | 'note' | 'trash' | 'file' }>,
  loaded: LoadedNotes | null,
): Route | 'wait' | null {
  const catalog = useTypedNotes()
  const version = useSyncExternalStore(
    (listener) => catalog.subscribe(listener),
    () => catalog.version(),
  )
  const path = route.name === 'note' ? route.path : null
  const [waitedOut, setWaitedOut] = useState<string | null>(null)
  const underCourses = path?.toLowerCase().startsWith('courses/') === true
  const known = version > 0 || waitedOut === path
  useEffect(() => {
    if (path === null || known || !underCourses) return
    const timer = setTimeout(() => {
      setWaitedOut(path)
    }, LESSON_WAIT_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [known, path, underCourses])
  const editing =
    path !== null && (noteEditRequested(path) || loaded?.runtime.workspace.groupOf(path) !== null)
  // A requested edit is over once the note has its tab (closing it goes back to reading).
  const hasTab = path !== null && loaded !== null && loaded.runtime.workspace.groupOf(path) !== null
  useEffect(() => {
    if (path !== null && hasTab) forgetNoteEdit(path)
  }, [hasTab, path])
  if (path === null || editing) return null
  if (loaded === null || (underCourses && !known)) return underCourses ? 'wait' : null
  const found = catalog.lessonAt(path)
  return found === null
    ? null
    : routeOfPlace({ name: 'lesson', course: found.course.dir, lesson: found.lesson.target })
}

type DrawingsLoading =
  { status: 'loading' } | { status: 'ready'; loaded: LoadedDrawings } | { status: 'error' }

/** A drawing, with the drawings feature loaded on first use. */
const DRAWING_FILE = /\.excalidraw$/i

function DrawingRoute({
  path,
  headingRef,
  apple,
  paneChrome,
}: {
  path: VaultPath
  headingRef: Ref<HTMLHeadingElement>
  apple: boolean
  paneChrome: ReactNode
}) {
  const { ensure, loaded } = useDrawingsHost()
  const { resolved } = useTheme()
  const pane = usePaneScope()
  const panes = usePanes()
  const announce = useAnnounce()
  const { actions: files } = useFilesHost()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  /** The drawing being renamed in its title; another path (after the rename) is not. */
  const [renaming, setRenaming] = useState<VaultPath | null>(null)

  useEffect(() => {
    let current = true
    ensure().catch(() => {
      if (current) setFailed(true)
    })
    return () => {
      current = false
    }
  }, [ensure, attempt])

  // Keys pressed in the canvas reach the app's commands first (the palette, saving, the sidebar):
  // the same shortcuts as everywhere else, and nothing Excalidraw would do with them instead.
  const onAppShortcut = useCallback(
    (event: KeyboardEvent) => {
      const command = findByShortcut(event, getCommands().filter(isAvailable), apple)
      if (command === undefined) return false
      void command.run()
      return true
    },
    [apple],
  )
  const onShowElsewhere = useCallback(
    (shown: VaultPath) => {
      const other = panes.store
        .getSnapshot()
        .panes.find(
          (candidate) =>
            candidate.id !== pane.id &&
            candidate.route.name === 'drawing' &&
            candidate.route.path === shown,
        )
      if (other === undefined) return false
      panes.focus(other.id)
      return true
    },
    [pane.id, panes],
  )
  const announceDrawing = useCallback(
    (message: string, tone: 'positive' | 'negative' = 'positive') => {
      announce(message, tone)
    },
    [announce],
  )

  const state: DrawingsLoading =
    loaded !== null
      ? { status: 'ready', loaded }
      : failed
        ? { status: 'error' }
        : { status: 'loading' }

  if (state.status !== 'ready') {
    return (
      <div className="notes-loading" aria-busy={state.status === 'loading'}>
        <div className="notes-loading-tabs">{paneChrome}</div>
        <div className="notes-loading-body">
          <h1 ref={headingRef} tabIndex={-1}>
            {path.slice(path.lastIndexOf('/') + 1).replace(/\.excalidraw$/i, '')}
          </h1>
          {state.status === 'loading' ? (
            <p className="notes-loading-status" role="status">
              <Spinner size={14} label={null} />
              {strings.drawings.loading}
            </p>
          ) : (
            <div className="notes-loading-status" role="alert">
              <p>{strings.drawings.loadFailed}</p>
              <OfflineHint
                onOnline={() => {
                  setFailed(false)
                  setAttempt((value) => value + 1)
                }}
              />
              <Button
                size="sm"
                onClick={() => {
                  setFailed(false)
                  setAttempt((value) => value + 1)
                }}
              >
                {strings.notes.retry}
              </Button>
            </div>
          )}
        </div>
      </div>
    )
  }

  const { module, runtime } = state.loaded
  const DrawingScreen = module.DrawingScreen
  const fileName = path.slice(path.lastIndexOf('/') + 1)
  const title = fileName.replace(DRAWING_FILE, '')
  return (
    <DrawingScreen
      runtime={runtime}
      path={path}
      theme={resolved}
      headingRef={headingRef}
      {...(paneChrome === null || paneChrome === undefined ? {} : { chrome: paneChrome })}
      fileMenu={
        renaming === path ? null : (
          <EntryMenu
            path={path}
            kind="file"
            title={title}
            files={files}
            onRename={() => {
              setRenaming(path)
            }}
          />
        )
      }
      renameField={
        renaming === path ? (
          <NameField
            kind="file"
            className="drawing-title-field"
            initial={title}
            label={strings.drawings.renameLabel}
            onCommit={async (typed) => {
              // The name is typed without '.excalidraw', which the file keeps: it stays a drawing.
              const name = DRAWING_FILE.test(typed.trim()) ? typed : `${typed.trim()}.excalidraw`
              const outcome = await files.rename(path, 'file', name)
              if (outcome.ok) setRenaming(null)
              return outcome.ok
            }}
            onCancel={() => {
              setRenaming(null)
            }}
          />
        ) : null
      }
      onRename={() => {
        setRenaming(path)
      }}
      onAppShortcut={onAppShortcut}
      announce={announceDrawing}
      onFollow={(next) => {
        pane.navigate({ name: 'drawing', path: next }, { replace: true })
      }}
      onShowElsewhere={onShowElsewhere}
    />
  )
}

/** The loose quizzes of mixed sessions, by key: a session outlives its screen while the page lives. */
const looseQuizzes = new Map<string, LooseQuiz>()

/** Revisão: the queue, the session and its summary, with the feature loaded on first use. */
function ReviewRoute({
  start,
  headingRef,
}: {
  start: boolean
  headingRef: Ref<HTMLHeadingElement>
}) {
  const [module, setModule] = useState<ReviewModule | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const vault = useOpenVault()
  const events = useEventsHost()
  const pane = usePaneScope()
  const panes = usePaneActions()
  const announce = useAnnounce()
  const session = useSession()
  const catalog = useTypedNotes()
  // A quiz of a lesson is drawn by the module that draws the 'quiz' block in a note (Cursos).
  const Quiz = useModules().slot(fencedBlockSlot).get('quiz')?.value
  const { local } = useFilesHost()
  const mix = useReviewMix(local)
  const index = useVaultIndex()
  const loose = useMemo(
    () => ({
      load: async (): Promise<LooseItem[]> => {
        if (index === null || module === null) return []
        const courseList = await index.courses()
        const found = await loadLooseQuizzes(vault.fs, module.pickLooseQuizzes(courseList))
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
    [Quiz, index, module, vault.fs],
  )

  useEffect(() => {
    let current = true
    loadReviewModule().then(
      (loaded) => {
        if (current) setModule(loaded)
      },
      () => {
        if (current) setFailed(true)
      },
    )
    return () => {
      current = false
    }
  }, [attempt])

  const onAutoStarted = useCallback(() => {
    pane.navigate({ name: 'review', start: false }, { replace: true })
  }, [pane])
  const recordReview = useCallback(
    (input: ReviewInput, at: Date) =>
      events.record((log, device) => log.newReviewEvent(input, device, at)),
    [events],
  )
  const announceReview = useCallback(
    (message: string, tone: 'positive' | 'negative' = 'positive') => {
      announce(message, tone)
    },
    [announce],
  )

  if (module === null) {
    return (
      <div className="notes-loading" aria-busy={!failed}>
        <div className="notes-loading-body">
          <h1 ref={headingRef} tabIndex={-1}>
            {strings.nav.review}
          </h1>
          {failed ? (
            <div className="notes-loading-status" role="alert">
              <p>{strings.review.loadFailed}</p>
              <OfflineHint
                onOnline={() => {
                  setFailed(false)
                  setAttempt((value) => value + 1)
                }}
              />
              <Button
                size="sm"
                onClick={() => {
                  setFailed(false)
                  setAttempt((value) => value + 1)
                }}
              >
                {strings.notes.retry}
              </Button>
            </div>
          ) : (
            <p className="notes-loading-status" role="status">
              <Spinner size={14} label={null} />
              {strings.review.loading}
            </p>
          )}
        </div>
      </div>
    )
  }
  const { ReviewScreen } = module
  return (
    <ReviewScreen
      headingRef={headingRef}
      vaultId={vault.info.vaultId}
      autoStart={start}
      onAutoStarted={onAutoStarted}
      recordReview={recordReview}
      openSource={(path) => {
        void panes.openBeside({ name: 'note', path })
      }}
      openProblem={(dir) => {
        void panes.openBeside(routeOfPlace({ name: 'item', path: `${dir}/problem.md` }))
      }}
      openLink={(target, from) => {
        // Beside, as the card's source: a lesson on its course's screen, any other note as it is.
        const missing = () => {
          announce(strings.review.linkMissing(target), 'negative')
        }
        const index = session.index()
        if (index === null) {
          missing()
          return
        }
        index.resolveLink(target, from).then((path) => {
          if (path === null) {
            missing()
            return
          }
          const found = catalog.lessonAt(path)
          void panes.openBeside(
            found === null
              ? routeForFile(path)
              : routeOfPlace({
                  name: 'lesson',
                  course: found.course.dir,
                  lesson: found.lesson.target,
                }),
          )
        }, missing)
      }}
      announce={announceReview}
      {...(mix === undefined ? {} : { mix })}
      loose={loose}
    />
  )
}
