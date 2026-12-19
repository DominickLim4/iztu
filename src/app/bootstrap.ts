import { getModules, makeModuleStarts, type ModuleCaptures } from '@/kernel'
import type { Platform } from '@/platform/types'
import { createFolderBackup, createSession, type SessionOptions } from '@/session'
import { isApplePlatform } from './commands/shortcuts'
import { downloadFile } from '@/ui/download'
import { applyNoteFacesToDocument, createNoteFacesState } from './note-faces'
import { setOpeningShown } from './guides/guides'
import { loadOpeningCode } from './opening/opening-host'
import { loadOpening } from './opening/opening-state'
import { loadDevicePreferences } from './preferences'
import { createReadingState } from './reading-state'
import { loadMenuBar } from './shell/menubar-loader'
import { createNavModeState } from './shell/nav-mode'
import { createSidebarPrefs } from './shell/sidebar-prefs'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument, installCustomThemeStyles } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController, lookOf, resolveTheme } from './theme/theme'
import type { AppProps } from './App'

export interface BootstrapOptions {
  /** Makes the index of an opened vault: a worker on the web, in-process on a memory vault. */
  createIndex?: SessionOptions['createIndex']
  /** What the modules took out of the page's address at the entry (./entry.ts); nothing without. */
  captures?: ModuleCaptures
  /** The device's mounts (content of a class, read-only); none without. */
  mounts?: SessionOptions['mounts']
}

/** Everything the app needs before its first render: device preferences, theme, the vault session. */
export async function bootstrap(
  platform: Platform,
  options: BootstrapOptions = {},
): Promise<AppProps> {
  const systemQuery = matchMedia('(prefers-color-scheme: dark)')
  // The default (light) until the saved preference is read, so the first paint is close to right.
  const first = resolveTheme(DEFAULT_THEME_SETTING, systemQuery.matches)
  const firstLook = lookOf(first)
  if (firstLook !== null) applyThemeToDocument(first, firstLook)
  const [preferences, opening] = await Promise.all([
    loadDevicePreferences(platform.local),
    loadOpening(platform.local),
  ])
  // An opening still to play (a reload before it ended) covers the app from its first frame: its
  // code comes first (it is never in the first load). If it cannot come, it plays another time.
  if (opening && (await loadOpeningCode())) setOpeningShown(true)
  // A created theme opens from its derived stylesheet kept on the device (the vault, where created
  // themes live, is read later; CustomThemesSync then brings the list up to date).
  const theme = createThemeController(
    {
      local: platform.local,
      systemQuery,
      apply: applyThemeToDocument,
      install: installCustomThemeStyles,
    },
    preferences.theme,
    preferences.customThemes,
  )
  // Text size, spacing, motion and the rest go on <html> now, before the first render.
  const reading = createReadingState(
    platform.local,
    preferences.reading,
    matchMedia('(prefers-reduced-motion: reduce)'),
  )
  const noteFaces = createNoteFacesState(
    platform.local,
    preferences.noteFaces,
    applyNoteFacesToDocument,
  )
  const session = createSession(platform, {
    save: downloadFile,
    ...(options.createIndex === undefined ? {} : { createIndex: options.createIndex }),
    mounts: options.mounts,
  })
  void session.open()
  // Copies into the folder chosen in Configurações › Dados: a moment after the vault opens, then
  // every hour while the app is open.
  const folderBackup = createFolderBackup({
    folders: platform.backupFolders,
    local: platform.local,
    session,
  })
  folderBackup.start()
  // What each module makes before the first render, from what its start read with the preferences
  // and took out of the address: handed later to its provider alone.
  const starts = makeModuleStarts(
    getModules().modules,
    { local: platform.local, desktop: platform.desktop, flush: () => session.flushPending() },
    {
      reads: preferences.modules,
      ...(options.captures === undefined ? {} : { captures: options.captures }),
    },
  )
  // The menu bar's code is apart from the first load; fetched now when it is the one shown.
  if (preferences.navMode === 'menubar') void loadMenuBar().catch(() => undefined)
  return {
    platform,
    session,
    folderBackup,
    theme,
    sidebar: createSidebarState(platform.local, preferences.sidebarCollapsed),
    sidebarPrefs: createSidebarPrefs(platform.local, {
      width: preferences.sidebarWidth,
      collapsedGroups: preferences.collapsedGroups,
      slim: preferences.navSlim,
    }),
    navMode: createNavModeState(platform.local, preferences.navMode),
    reading,
    starts,
    noteFaces,
    apple: isApplePlatform(navigator),
  }
}
