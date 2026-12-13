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
import { notesViewFolderName, parentPath } from '@/features/notes/files'
import { SettingsScreen } from '@/features/settings'
import type { VaultPath } from '@/platform/types'
import { useIndexData, useToday } from '@/session'
import type { VaultIndex } from '@/vault'
import { Button, Spinner } from '@/ui'
import { reviewSlot, useModules, type GreetingPart } from '@/kernel'
import { useLogVersion } from './events-host'
import { ModuleRoute } from './module-route'
import { useModuleSettingsRows } from './module-settings'
import { useModuleHomeBlocks } from './module-home'
import { HealthRoute } from './health-host'
import { setHomeEditing, useHomeEditing, useHomeLayout } from './home-host'
import { useDayTasks } from './day-tasks'
import { useSettingsTabs } from './settings-tabs'
import { ReadingSettingsSlot } from './reading-host'
import { GuidesSettingsSlot } from './guides/guides-host'
import { DiagnosticsSettingsSlot } from './diagnostics-host'
import { useFilesHost } from './files-host'
import { useNotesHost, type LoadedNotes } from './notes-host'
import { usePaneActions } from './panes/pane-actions'
import { usePaneScope } from './panes/panes-host'
import { moduleFile, routeForFile, routeHref, routeOfPlace, type Route } from './router'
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
  const settingsTabs = useSettingsTabs()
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
    case 'health':
      return <HealthRoute headingRef={headingRef} />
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
          sections={settingsTabs}
          accessibility={{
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

/** Where a note sits in "Minhas notas"; null for a lesson, a statement or a track. */
const notePlace = (path: VaultPath): string | null => notesViewFolderName(parentPath(path))
const isMyNote = (path: VaultPath): boolean => notePlace(path) !== null

/**
 * Início, with the day's tasks a module gives (its capture field, its list) drawn in it, the
 * greeting made of the parts the modules of the areas shown declare, and the reviews of Revisão's
 * service in "Continuar".
 */
function HomeRoute({ headingRef }: { headingRef: Ref<HTMLHeadingElement> }) {
  const today = useToday()
  const { local, openEntry } = useFilesHost()
  const modules = useModules()
  const dayTasks = useDayTasks()
  const review = modules.slot(reviewSlot).get('queue')?.value ?? null
  const logVersion = useLogVersion()
  const { layout, arrange } = useHomeLayout()
  const hiddenAreas = useNavLayout().hidden
  const moduleBlocks = useModuleHomeBlocks()
  const editing = useHomeEditing()
  const announce = useAnnounce()
  const firstSteps = useFirstStepsStored(local)
  // A part of an area hidden from the navigation is left out; one that cannot be read, too.
  const readGreeting = useMemo(
    () =>
      async (index: VaultIndex): Promise<GreetingPart[]> => {
        const shown = modules.greeting.filter(({ module }) => !hiddenAreas.has(module.id))
        const read = await Promise.all(
          shown.map(({ part }) =>
            Promise.resolve()
              .then(() => part.read(index, today))
              .catch(() => null),
          ),
        )
        return read.filter((part) => part !== null)
      },
    [hiddenAreas, modules, today],
  )
  const greeting = useIndexData(readGreeting)
  const readReviews = useMemo(
    () => (index: VaultIndex) => review?.count(index) ?? Promise.resolve(0),
    [review],
  )
  const reviews = useIndexData(readReviews)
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
      greeting={
        greeting.status === 'ready' ? greeting.value : greeting.status === 'error' ? [] : null
      }
      reviews={reviews.status === 'ready' ? reviews.value : reviews.status === 'error' ? 0 : null}
      reviewHref={review === null ? null : routeHref(routeOfPlace(review.place(true)))}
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
      // A file a module edits (a drawing), reached from a note (its embed, a link), opens beside
      // the note.
      if (moduleFile(route) !== null) void panes.openBeside(route)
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

/**
 * How long a note of a folder whose module reads lessons waits for the app's catalog before it
 * opens as a note.
 */
const LESSON_WAIT_MS = 3000

/**
 * The location of the module keeping the top folder of `path` when its places show lessons (it
 * reads some notes of its folders on a screen of its own: `ofPath`, and `placeOf` for its lessons);
 * undefined for any other.
 */
function lessonReader(modules: ReturnType<typeof useModules>, path: VaultPath) {
  const slash = path.indexOf('/')
  const location =
    slash === -1 ? undefined : modules.byFolder(path.slice(0, slash))?.route?.location
  return location?.ofPath === undefined || location.placeOf === undefined ? undefined : location
}

/**
 * The course screen a lesson's note address leads to: a lesson of an outline is read on its
 * course's screen (the place the module keeping the note's folder gives it, `ofPath`, when that
 * place is a lesson), unless it is being edited ("Editar aula", or a tab of it is open in the
 * notes). 'wait' while that cannot be told yet (the notes or the app's catalog still loading, for a
 * note of such a module's folder); null to show the note.
 */
function useLessonRedirect(
  route: Extract<Route, { name: 'notes' | 'note' | 'trash' | 'file' }>,
  loaded: LoadedNotes | null,
): Route | 'wait' | null {
  const catalog = useTypedNotes()
  const modules = useModules()
  const version = useSyncExternalStore(
    (listener) => catalog.subscribe(listener),
    () => catalog.version(),
  )
  const path = route.name === 'note' ? route.path : null
  const [waitedOut, setWaitedOut] = useState<string | null>(null)
  const reader = path === null ? undefined : lessonReader(modules, path)
  const mayLead = reader !== undefined
  const known = version > 0 || waitedOut === path
  useEffect(() => {
    if (path === null || known || !mayLead) return
    const timer = setTimeout(() => {
      setWaitedOut(path)
    }, LESSON_WAIT_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [known, path, mayLead])
  const editing =
    path !== null && (noteEditRequested(path) || loaded?.runtime.workspace.groupOf(path) !== null)
  // A requested edit is over once the note has its tab (closing it goes back to reading).
  const hasTab = path !== null && loaded !== null && loaded.runtime.workspace.groupOf(path) !== null
  useEffect(() => {
    if (path !== null && hasTab) forgetNoteEdit(path)
  }, [hasTab, path])
  if (path === null || editing) return null
  if (loaded === null || (mayLead && !known)) return mayLead ? 'wait' : null
  const shown = reader?.ofPath?.(path) ?? null
  return shown !== null && reader?.placeOf?.(shown)?.name === 'lesson'
    ? routeOfPlace({ name: 'item', path })
    : null
}
