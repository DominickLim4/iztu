import { Minimize2, PanelLeft, Search, Settings } from 'lucide-react'
import {
  lazy,
  Suspense,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type CSSProperties,
} from 'react'
import { IconButton, Kbd, Tooltip } from '@/ui'
import { reducedMotion } from '@/ui/motion'
import { useSession, useToday } from '@/session'
import { CommandPalette } from '@/app/commands/CommandPalette'
import { registerCommands, useModules } from '@/kernel'
import { formatShortcut } from '@/app/commands/shortcuts'
import { useGlobalShortcuts } from '@/app/commands/useShortcuts'
import { useFileCommands, usePaletteVault } from '@/app/files-host'
import { useNotesCommands } from '@/app/notes-host'
import { useModuleCommands } from '@/app/module-commands'
import { useHealthCommands } from '@/app/health-host'
import { useHomeCommands } from '@/app/home-host'
import { useVaultCommands } from '@/app/vault-commands'
import { usePaneCommands, usePaneNotes } from '@/app/panes/commands'
import { useCompanion } from '@/app/panes/panes-host'
import { PaneSwitcher, Workspace } from '@/app/panes/Workspace'
import { useTabCommands } from '@/app/panes/tabs-host'
import { navigate, routeHref, useRoute } from '@/app/router'
import { strings } from '@/app/strings'
import { useThemeController } from '@/app/theme/ThemeContext'
import { UpdateNotice } from '@/app/offline/OfflineContext'
import { AppUpdateNotice } from '@/app/updates/AppUpdateContext'
import { GuideButton } from '@/app/guides/guides-host'
import { AnnouncementLine, useAnnounce } from './Announcer'
import { MoveDialogHost } from '@/features/notes/files'
import { useFilesHost } from '@/app/files-host'
import { useLogVersion } from '@/app/events-host'
import { useShellQuiet } from '@/app/shell-port'
import { useNavCounts } from './nav-counts'
import { NavList, routeLabel } from './NavList'
import { areaOf, areaRoute, hiddenCommands } from './nav-model'
import { useAreaActions, useNavLayout } from './nav-layout'
import { OutsideEntry } from './OutsideEntry'
import { openShortcuts, ShortcutsHost } from '@/app/reading-host'
import { useNavMode, useNavModeState } from '@/app/NavModeContext'
import { loadMenuBar } from './menubar-loader'
import type { AppMenuBarProps } from './menubar/AppMenuBar'
import type { NavFlyoutProps } from './menubar/NavFlyout'
import { MenuBarStandIn } from './MenuBarStandIn'
import { NewMenu } from './NewMenu'
import { BrandMark } from './BrandMark'
import { PhoneMenu } from './PhoneMenu'
import { ShellPieces } from './ShellPieces'
import { SidebarFiles } from './SidebarFiles'
import { DesktopShellHost, useDesktopTitleBar } from '@/app/desktop-shell/DesktopShellHost'
import type { SidebarEdgeProps } from './SidebarEdge'
import { FILES_GROUP, SIDEBAR_WIDTH_LIMITS, type SidebarPrefs } from './sidebar-prefs'
import type { SidebarState } from './sidebar-state'
import './shell.css'

const SIDEBAR_MOTION_MS = 180

/** The menu bar loads apart; until it is there (or if it cannot load), plain links stand in. */
const LazyMenuBar = lazy<ComponentType<AppMenuBarProps>>(() =>
  loadMenuBar().then(
    (module) => ({ default: module.AppMenuBar }),
    () => ({ default: MenuBarStandIn }),
  ),
)
/**
 * The sidebar's edge (dragging its width) loads apart, so the first screen does not wait for it.
 * Until it is there nothing stands in: it sits over the sidebar's border and takes no room, so the
 * bar does not move when it arrives. If it cannot load, the sidebar keeps its width.
 */
const LazySidebarEdge = lazy<ComponentType<SidebarEdgeProps>>(() =>
  import('./SidebarEdge').then(
    (module) => ({ default: module.SidebarEdge }),
    () => ({ default: Nothing }),
  ),
)
/**
 * What the sidebar's areas open beside them (their subpages, and with Enxuto their names): the
 * menus of the menu bar's module, loaded apart, after the first screen. If it cannot load, none.
 */
const LazyNavFlyout = lazy<ComponentType<NavFlyoutProps>>(() =>
  loadMenuBar().then(
    (module) => ({ default: module.NavFlyout }),
    () => ({ default: Nothing }),
  ),
)

function Nothing() {
  return null
}

/**
 * Dragging an area of the bars to reorder them loads apart (with the menu bar's code, which comes
 * after the first screen in both modes); until then a press is a click.
 */
const LazyNavDrag = lazy(() =>
  loadMenuBar().then(
    (module) => ({ default: module.NavDrag }),
    () => ({ default: Nothing }),
  ),
)

const PHONE_QUERY = '(max-width: 640px)'
const NO_COUNTS = {}

type SidebarMotion = 'none' | 'collapsing' | 'expanding'

/**
 * Collapses after the sidebar has faded out, and fades it in after it is back in the grid. The
 * state changes once it is saved on the device (see SidebarState), so the motion waits for it.
 */
function useSidebar(sidebar: SidebarState) {
  const collapsed = useSyncExternalStore(sidebar.subscribe, sidebar.getSnapshot)
  const [motion, setMotion] = useState<SidebarMotion>('none')
  const busy = useRef(false)

  const toggle = useCallback(() => {
    if (busy.current) return
    busy.current = true
    const reduce = reducedMotion()
    const done = () => {
      setMotion('none')
      busy.current = false
    }
    if (!sidebar.getSnapshot()) {
      if (reduce) {
        void sidebar.setCollapsed(true).then(done)
        return
      }
      setMotion('collapsing')
      setTimeout(() => {
        void sidebar.setCollapsed(true).then(done)
      }, SIDEBAR_MOTION_MS)
    } else {
      // Set first: while still collapsed it shows nothing, and it is in place when the grid opens.
      if (!reduce) setMotion('expanding')
      void sidebar.setCollapsed(false).then(() => {
        if (reduce) done()
        else setTimeout(done, SIDEBAR_MOTION_MS)
      })
    }
  }, [sidebar])

  const state = collapsed ? 'collapsed' : motion === 'none' ? 'expanded' : motion
  return { collapsed, state, toggle }
}

export interface ShellProps {
  sidebar: SidebarState
  /** The sidebar's width and the navigation's folded groups on this device. */
  prefs: SidebarPrefs
  apple: boolean
}

/** The window: a tinted L-frame (sidebar and top bar) around the white sheet the screens live on. */
export function Shell({ sidebar, prefs, apple }: ShellProps) {
  const route = useRoute()
  const theme = useThemeController()
  const session = useSession()
  const announce = useAnnounce()
  const { collapsed, state, toggle } = useSidebar(sidebar)
  const navMode = useNavMode()
  const navModeState = useNavModeState()
  const menubar = navMode === 'menubar'
  // With the menu bar, the sidebar belongs to Notas: it shows only "Minhas notas", and only there.
  const inNotes = areaOf(route) === 'notes'
  // Notes beside a course have their tree in their own pane, on its outer edge: not here.
  const beside = useCompanion().shown
  const sidebarHidden = menubar && (!inNotes || beside)
  // That tree folds with its own button (this device's prefs), so a hidden sidebar has no toggle.
  const toggleHidden = sidebarHidden
  const [paletteOpen, setPaletteOpen] = useState(false)
  const paletteOpener = useRef<HTMLElement | null>(null)
  const sidebarId = useId()
  const shell = useRef<HTMLDivElement>(null)
  const aside = useRef<HTMLElement>(null)
  const nav = useRef<HTMLElement>(null)
  // Enxuto: the navigation by its icons alone, in both modes (this device's prefs). It comes back in
  // its new shape with a short fade (shell.css).
  const slim = useSyncExternalStore(
    prefs.slim.subscribe,
    prefs.slim.getSnapshot,
    prefs.slim.getSnapshot,
  )
  const toggleSlim = useCallback(() => {
    void prefs.slim.setSlim(!prefs.slim.getSnapshot())
  }, [prefs.slim])
  const width = useSyncExternalStore(
    prefs.width.subscribe,
    prefs.width.getSnapshot,
    prefs.width.getSnapshot,
  )
  const folded = useSyncExternalStore(
    prefs.groups.subscribe,
    prefs.groups.getSnapshot,
    prefs.groups.getSnapshot,
  )
  const fold = prefs.groups.setCollapsed
  const onFold = useCallback(
    (id: string, next: boolean) => {
      void fold(id, next)
    },
    [fold],
  )
  // "Minhas notas" folds like a group in the sidebar; in the menu bar's Notas the sidebar is the
  // tree alone, which then never folds away.
  const onFoldFiles = useCallback(
    (next: boolean) => {
      void fold(FILES_GROUP, next)
    },
    [fold],
  )
  // The width chosen by dragging the edge is the sidebar mode's: the menu bar's Notas, and Enxuto's
  // column of icons, keep their own.
  const sized = !menubar && !slim && width !== null
  const topBar = useRef<HTMLElement>(null)
  const brand = useRef<HTMLDivElement>(null)
  const titleBar = useDesktopTitleBar([topBar, brand])

  // A layout effect, like the global shortcut listener: a shortcut pressed as soon as the screen
  // appears must find its command already registered.
  useLayoutEffect(
    () =>
      registerCommands([
        {
          id: 'palette.toggle',
          title: strings.palette.open,
          shortcut: 'Mod+K',
          hidden: true,
          run: () => {
            setPaletteOpen((open) => !open)
          },
        },
        {
          id: 'nav.home',
          title: strings.commands.goHome,
          group: strings.commands.groups.navigation,
          keywords: ['inicio', 'home'],
          run: () => {
            navigate({ name: 'home' })
          },
        },
        {
          id: 'nav.settings',
          title: strings.commands.goSettings,
          group: strings.commands.groups.navigation,
          shortcut: 'Mod+,',
          keywords: ['configuracoes', 'preferencias', 'settings'],
          run: () => {
            navigate({ name: 'settings', section: 'aparencia' })
          },
        },
        {
          id: 'theme.toggle',
          title: strings.commands.toggleTheme,
          group: strings.commands.groups.appearance,
          keywords: ['escuro', 'claro', 'dark', 'light'],
          run: () => theme.toggle(),
        },
        {
          id: 'sidebar.toggle',
          title: collapsed ? strings.commands.expandSidebar : strings.commands.collapseSidebar,
          group: strings.commands.groups.appearance,
          shortcut: 'Mod+B',
          keywords: ['barra lateral', 'sidebar'],
          run: toggle,
          when: () => !matchMedia(PHONE_QUERY).matches && !toggleHidden,
        },
        {
          id: 'nav.mode',
          title: menubar ? strings.commands.useSidebar : strings.commands.useMenuBar,
          group: strings.commands.groups.appearance,
          keywords: ['barra de menus', 'menu', 'barra lateral', 'navegacao', 'sidebar', 'menubar'],
          run: () => navModeState.setMode(menubar ? 'sidebar' : 'menubar'),
          when: () => !matchMedia(PHONE_QUERY).matches,
        },
        {
          id: 'nav.slim',
          title: slim ? strings.commands.slimOff : strings.commands.slimOn,
          group: strings.commands.groups.appearance,
          keywords: ['minimalista', 'icones'],
          run: toggleSlim,
          when: () => !matchMedia(PHONE_QUERY).matches,
        },
        {
          id: 'vault.export',
          title: strings.commands.exportVault,
          group: strings.commands.groups.vault,
          keywords: ['backup', 'copia', 'seguranca', 'exportar', 'vault', 'zip', 'baixar'],
          run: async () => {
            const result = await session.exportArchive()
            if (result.ok) announce(strings.status.exported(result.fileName), 'positive')
            else announce(strings.status.exportFailed, 'negative')
          },
          when: () => {
            const snapshot = session.getSnapshot()
            return snapshot.state.status === 'ready' && snapshot.task === null
          },
        },
        {
          id: 'help.shortcuts',
          title: strings.commands.showShortcuts,
          group: strings.commands.groups.help,
          keywords: ['atalhos', 'teclado', 'teclas', 'shortcuts', 'ajuda'],
          run: openShortcuts,
        },
      ]),
    [
      announce,
      collapsed,
      menubar,
      navModeState,
      session,
      slim,
      theme,
      toggle,
      toggleHidden,
      toggleSlim,
    ],
  )
  useGlobalShortcuts(apple)
  useNotesCommands()
  useTabCommands()
  usePaneNotes()
  usePaneCommands()
  const showSidebar = useCallback(() => {
    void sidebar.setCollapsed(false)
  }, [sidebar])
  useFileCommands({ showSidebar })
  useModuleCommands()
  useHealthCommands()
  useHomeCommands()
  useVaultCommands()
  const paletteVault = usePaletteVault()
  const { actions } = useFilesHost()
  const today = useToday()
  const allCounts = useNavCounts(today, useLogVersion())
  // A module may ask the frame to keep quiet (Tela enxuta): no numbers, no menu bar row.
  const quiet = useShellQuiet()
  const counts = quiet.counts ? NO_COUNTS : allCounts
  const menuBarRow = menubar && !quiet.menuBar
  const layout = useNavLayout()
  const areaActions = useAreaActions()
  // A module's way in outside the groups (Perfil), when one has it.
  const outside = useModules().entry !== null
  const hidden = useMemo(() => hiddenCommands(layout), [layout])
  // "Minhas notas" is the notes' own tree: it goes with Notas. With Enxuto in the sidebar mode it
  // stands beside the column of icons while Notas is on screen (as the menu bar's Notas has it).
  const filesShown = !layout.hidden.has('notes')
  const slimTree = slim && !menubar && inNotes && !beside && filesShown
  const settingsHere = areaOf(route) === 'settings'

  const sidebarLabel = collapsed ? strings.shell.expandSidebar : strings.shell.collapseSidebar
  const paletteShortcut = formatShortcut('Mod+K', apple)

  return (
    <div
      ref={shell}
      className="app-shell"
      style={sized ? ({ '--sidebar-chosen': `${String(width)}px` } as CSSProperties) : undefined}
      data-sidebar-width={sized ? '' : undefined}
      data-sidebar={state}
      data-nav={navMode}
      data-nav-sidebar={sidebarHidden ? 'hidden' : 'shown'}
      data-menubar-row={menubar && !menuBarRow ? 'hidden' : undefined}
      data-lean={quiet.counts ? '' : undefined}
      data-slim={slim ? '' : undefined}
      data-slim-tree={slimTree ? '' : undefined}
      {...titleBar}
    >
      <aside ref={aside} className="app-sidebar" id={sidebarId} inert={collapsed || sidebarHidden}>
        <div className="app-brand" ref={brand}>
          <BrandMark />
          <span className="app-brand-name">{strings.appName}</span>
        </div>
        <nav ref={nav} aria-label={strings.nav.label} className="app-nav" data-tour="nav">
          <NavList
            current={route}
            groups={layout.groups}
            areaActions={areaActions}
            counts={counts}
            between={
              beside || !filesShown ? null : (
                <SidebarFiles
                  route={route}
                  apple={apple}
                  {...(menubar || slim
                    ? {}
                    : { folded: folded.has(FILES_GROUP), onFold: onFoldFiles })}
                />
              )
            }
            entry={outside ? <OutsideEntry route={route} /> : undefined}
            withSettings={false}
            {...(slim ? {} : { folded, onFold })}
          />
        </nav>
      </aside>
      {menubar ? null : (
        <Suspense fallback={null}>
          <LazyNavFlyout nav={nav} counts={counts} showSidebar={showSidebar} slim={slim} />
        </Suspense>
      )}
      {menubar || collapsed || slim ? null : (
        <Suspense fallback={null}>
          <LazySidebarEdge
            state={prefs.width}
            shell={shell}
            sidebar={aside}
            controls={sidebarId}
            limits={SIDEBAR_WIDTH_LIMITS}
          />
        </Suspense>
      )}

      <header className="app-topbar" ref={topBar}>
        <div className="app-topbar-start">
          <IconButton
            className="app-desktop-only app-sidebar-toggle"
            hidden={toggleHidden}
            label={sidebarLabel}
            icon={<PanelLeft />}
            shortcut={formatShortcut('Mod+B', apple)}
            ground="frame"
            aria-expanded={!collapsed}
            aria-controls={sidebarId}
            onClick={toggle}
          />
          <span className="app-phone-only">
            <PhoneMenu
              route={route}
              apple={apple}
              counts={counts}
              groups={layout.groups}
              files={filesShown}
            />
          </span>
          {menubar || collapsed ? (
            <p className="app-module app-where app-desktop-only">
              <BrandMark />
              <span className="app-brand-name">{strings.appName}</span>
              {menubar ? null : <span className="app-where-area">{routeLabel(route)}</span>}
            </p>
          ) : null}
          <p className="app-topbar-title app-phone-only">{routeLabel(route)}</p>
          <span className="app-desktop-only">
            <NewMenu apple={apple} hiddenCommands={hidden} />
          </span>
        </div>

        <button
          type="button"
          className="app-search app-desktop-only"
          aria-haspopup="dialog"
          aria-keyshortcuts={apple ? 'Meta+K' : 'Control+K'}
          onClick={(event) => {
            paletteOpener.current = event.currentTarget
            setPaletteOpen(true)
          }}
        >
          <Search aria-hidden="true" />
          <span className="app-search-hint">{strings.shell.searchHint}</span>
          <Kbd>{paletteShortcut}</Kbd>
        </button>

        <div className="app-topbar-end">
          {/* The shell's notices float over the sheet's foot (shell.css): coming and going, they
              never move, shrink or cover a control of the top bar. */}
          <div className="app-notices">
            <UpdateNotice />
            <AppUpdateNotice />
            <DesktopShellHost />
            <AnnouncementLine />
          </div>
          <div className="app-module app-module-slim app-desktop-only" data-on={slim || undefined}>
            <Tooltip content={strings.shell.slimTip}>
              <button
                type="button"
                className="app-slim-trigger"
                aria-pressed={slim}
                onClick={toggleSlim}
              >
                <Minimize2 aria-hidden="true" />
                <span className="app-slim-label">{strings.shell.slim}</span>
              </button>
            </Tooltip>
          </div>
          <ShellPieces place="topbar" />
          <GuideButton />
          <Tooltip
            content={
              <>
                {strings.nav.settings}
                <Kbd>{formatShortcut('Mod+,', apple)}</Kbd>
              </>
            }
          >
            <a
              href={routeHref(areaRoute('settings'))}
              className="ui-icon-button app-settings-link app-desktop-only"
              data-ground="frame"
              aria-label={strings.nav.settings}
              aria-current={settingsHere ? 'page' : undefined}
            >
              <Settings aria-hidden="true" />
            </a>
          </Tooltip>
          <span className="app-phone-only">
            <PaneSwitcher />
          </span>
          <span className="app-phone-only">
            <NewMenu apple={apple} compact hiddenCommands={hidden} />
          </span>
          <IconButton
            className="app-phone-only"
            label={strings.shell.search}
            icon={<Search />}
            ground="frame"
            aria-haspopup="dialog"
            onClick={(event) => {
              paletteOpener.current = event.currentTarget
              setPaletteOpen(true)
            }}
          />
        </div>
      </header>

      {menuBarRow ? (
        <div className="app-menubar-row app-desktop-only" data-tour="nav">
          <Suspense fallback={<MenuBarStandIn route={route} layout={layout} slim={slim} />}>
            <LazyMenuBar
              route={route}
              slim={slim}
              counts={counts}
              layout={layout}
              areaActions={areaActions}
              showSidebar={showSidebar}
              folded={folded}
              onFold={onFold}
            />
          </Suspense>
          <OutsideEntry route={route} className="app-menubar-entry" />
        </div>
      ) : null}

      <main className="app-sheet" data-route={route.name === 'module' ? route.module : route.name}>
        <ShellPieces place="strip" />
        <Workspace apple={apple} />
      </main>

      <Suspense fallback={null}>
        <LazyNavDrag />
      </Suspense>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        apple={apple}
        openerRef={paletteOpener}
        vault={paletteVault}
        hiddenCommands={hidden}
      />
      {/* Mounted once, here, so no navigation, pane change or theme change ever remounts them. */}
      <ShellPieces place="dock" />
      <MoveDialogHost actions={actions} />
      <ShellPieces place="overlay" />
      <ShortcutsHost apple={apple} />
    </div>
  )
}
