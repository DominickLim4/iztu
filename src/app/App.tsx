import { Suspense, lazy, useState } from 'react'
import type { Platform } from '@/platform/types'
import { SessionProvider, type FolderBackup, type Session } from '@/session'
import { TooltipProvider } from '@/ui'
import { TypedNotesHostProvider } from './typed-notes-host'
import { EventsHostProvider } from './events-host'
import { ErrorBoundary } from './ErrorBoundary'
import { FilesHostProvider } from './files-host'
import { NotesHostProvider } from './notes-host'
import { PanesProvider } from './panes/panes-host'
import { PaneTabsProvider } from './panes/tabs-host'
import { AnnouncerProvider } from './shell/Announcer'
import { Shell } from './shell/Shell'
import { createSidebarPrefs, type SidebarPrefs } from './shell/sidebar-prefs'
import type { SidebarState } from './shell/sidebar-state'
import { CustomThemesSync, ThemeCommands } from './theme/ThemeCommands'
import { ThemeProvider } from './theme/ThemeContext'
import type { ThemeController } from './theme/theme'
import { VaultGate } from './vault-session/VaultGate'
import { inactiveOffline, type OfflineController } from './offline/controller'
import { makeModuleStarts, type ModuleStarts } from '@/kernel'
import { DesktopWindowProvider } from './desktop-shell/DesktopShellHost'
import { NavModeProvider } from './NavModeContext'
import { NoteFacesProvider } from './NoteFacesContext'
import type { NavModeState } from './shell/nav-mode'
import type { NoteFacesState } from './note-faces'
import { OfflineProvider } from './offline/OfflineContext'
import { AppUpdateProvider } from './updates/AppUpdateContext'
import type { AppUpdateController } from './updates/controller'
import { GuidesHostProvider } from './guides/guides-host'
import { AppModuleHost } from './module-host'
import { ModuleProviders } from './module-providers'
import { ReadingProvider } from './ReadingContext'
import { VaultOpening } from './opening/opening-host'
import type { ReadingState } from './reading-state'

// Development only: the palette command that loads example content. In the build this is null
// and the module (with the content behind it) is never bundled.
const SampleCommands = import.meta.env.DEV
  ? lazy(() => import('./samples/SampleCommands').then((m) => ({ default: m.SampleCommands })))
  : null

export interface AppProps {
  platform: Platform
  session: Session
  /** The automatic copy into a folder of the computer; without it, none. */
  folderBackup?: FolderBackup
  theme: ThemeController
  sidebar: SidebarState
  /**
   * The sidebar's width and the folded groups of the navigation on this device; without it, the
   * defaults, saved on `platform.local` when changed.
   */
  sidebarPrefs?: SidebarPrefs
  /** ⌘ instead of Ctrl in shortcuts. */
  apple: boolean
  /** The service worker's side in the page; absent in development and tests. */
  offline?: OfflineController
  /** New versions of the app installed on the computer; absent on the web and in tests. */
  appUpdates?: AppUpdateController
  /**
   * What the modules' starts made before the first render (bootstrap.ts), for each module's
   * provider; without it (tests, development pages), each is made when its provider first mounts,
   * as on a device that never saved a choice and with nothing taken from the address.
   */
  starts?: ModuleStarts
  /** The default faces of notes on this device; without it, the app's own pair. */
  noteFaces?: NoteFacesState
  /** Sidebar or menu bar on this device; without it, the sidebar. */
  navMode?: NavModeState
  /** Leitura e visão on this device; without it, the defaults. */
  reading?: ReadingState
}

export function App({
  platform,
  session,
  folderBackup,
  theme,
  sidebar,
  sidebarPrefs,
  apple,
  offline,
  appUpdates,
  starts: madeStarts,
  noteFaces,
  navMode,
  reading,
}: AppProps) {
  const [starts] = useState(
    () =>
      madeStarts ??
      makeModuleStarts([], {
        local: platform.local,
        desktop: platform.desktop,
        flush: () => session.flushPending(),
      }),
  )
  const [prefs] = useState(() => sidebarPrefs ?? createSidebarPrefs(platform.local))
  return (
    <ErrorBoundary>
      <DesktopWindowProvider desktop={platform.desktop}>
        <ThemeProvider controller={theme}>
          <ReadingProvider state={reading}>
            <NavModeProvider state={navMode}>
              <NoteFacesProvider state={noteFaces}>
                <SessionProvider
                  session={session}
                  storage={platform.storage}
                  folderBackup={folderBackup}
                >
                  <TooltipProvider>
                    <AnnouncerProvider>
                      <VaultGate local={platform.local}>
                        <PanesProvider local={platform.local}>
                          <EventsHostProvider local={platform.local}>
                            <TypedNotesHostProvider>
                              <NotesHostProvider local={platform.local}>
                                <PaneTabsProvider>
                                  <FilesHostProvider local={platform.local}>
                                    <OfflineProvider controller={offline ?? inactiveOffline}>
                                      <AppUpdateProvider controller={appUpdates ?? null}>
                                        <GuidesHostProvider local={platform.local}>
                                          <AppModuleHost
                                            local={platform.local}
                                            apple={apple}
                                            sidebar={sidebar}
                                          >
                                            <ModuleProviders starts={starts}>
                                              <Shell
                                                sidebar={sidebar}
                                                prefs={prefs}
                                                apple={apple}
                                              />
                                            </ModuleProviders>
                                          </AppModuleHost>
                                        </GuidesHostProvider>
                                        {/* After the shell, so its commands come first in the palette. */}
                                        <ThemeCommands />
                                        <CustomThemesSync />
                                        {/* Over the shell, once, after a vault is created here. */}
                                        <VaultOpening local={platform.local} />
                                        {SampleCommands === null ? null : (
                                          <Suspense fallback={null}>
                                            <SampleCommands />
                                          </Suspense>
                                        )}
                                      </AppUpdateProvider>
                                    </OfflineProvider>
                                  </FilesHostProvider>
                                </PaneTabsProvider>
                              </NotesHostProvider>
                            </TypedNotesHostProvider>
                          </EventsHostProvider>
                        </PanesProvider>
                      </VaultGate>
                    </AnnouncerProvider>
                  </TooltipProvider>
                </SessionProvider>
              </NoteFacesProvider>
            </NavModeProvider>
          </ReadingProvider>
        </ThemeProvider>
      </DesktopWindowProvider>
    </ErrorBoundary>
  )
}
