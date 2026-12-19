import { DEFAULT_READING, type ReadingPrefs } from '@/features/settings/reading'
import { getModules, readModuleStarts, type AnyModule, type ModuleReads } from '@/kernel'
import type { LocalStore } from '@/platform/types'
import { DEFAULT_NOTE_FACES, loadNoteFaces, type NoteFaces } from './note-faces'
import { loadReadingPrefs } from './reading-state'
import { loadNavMode, type NavMode } from './shell/nav-mode'
import { loadSidebarCollapsed } from './shell/sidebar-state'
import { loadCollapsedGroups, loadNavSlim, loadSidebarWidth } from './shell/sidebar-prefs'
import {
  DEFAULT_THEME_SETTING,
  loadCustomThemeCache,
  loadThemeSetting,
  type CustomThemeEntry,
  type ThemeSetting,
} from './theme/theme'

export interface DevicePreferences {
  theme: ThemeSetting
  /** The created themes the setting names, derived, to open in one before the vault is read. */
  customThemes: CustomThemeEntry[]
  sidebarCollapsed: boolean
  /** The sidebar's width chosen by dragging its edge; null: the default. */
  sidebarWidth: number | null
  /** The navigation's groups folded to their titles, in both modes. */
  collapsedGroups: ReadonlySet<string>
  /** The menu bar across the top (the default), or the sidebar. */
  navMode: NavMode
  /** Enxuto: the navigation by its icons alone, in either mode. */
  navSlim: boolean
  /** The faces of notes that do not pick their own, and of the greeting. */
  noteFaces: NoteFaces
  /** Leitura e visão: text size, spacing, measure, motion, contrast, targets, celebrations. */
  reading: ReadingPrefs
  /** What the modules' starts read from the device (see '@/kernel' start); none when not read. */
  modules: ModuleReads
}

export const DEFAULT_PREFERENCES: DevicePreferences = {
  theme: DEFAULT_THEME_SETTING,
  customThemes: [],
  sidebarCollapsed: false,
  sidebarWidth: null,
  collapsedGroups: new Set(),
  navMode: 'menubar',
  navSlim: false,
  noteFaces: DEFAULT_NOTE_FACES,
  reading: DEFAULT_READING,
  modules: new Map(),
}

/**
 * Reads the device preferences before the first render, so the window opens in the chosen theme,
 * navigation and reading settings, with what the modules' starts read (`modules`, the installed
 * ones by default). It waits for device storage however long it takes (a cold start can take most
 * of a second): the first render already waits for the same storage (see loadOpening in
 * bootstrap), and opening with the defaults would keep them for the whole session. Each
 * preference that cannot be read opens with its default, and a module's read that fails is left
 * out, so the module starts from its `unread`.
 */
export async function loadDevicePreferences(
  local: LocalStore,
  modules: readonly AnyModule[] = getModules().modules,
): Promise<DevicePreferences> {
  const [
    theme,
    customThemes,
    sidebarCollapsed,
    sidebarWidth,
    collapsedGroups,
    navMode,
    navSlim,
    noteFaces,
    reading,
    moduleReads,
  ] = await Promise.all([
    loadThemeSetting(local),
    loadCustomThemeCache(local),
    loadSidebarCollapsed(local),
    loadSidebarWidth(local),
    loadCollapsedGroups(local),
    loadNavMode(local),
    loadNavSlim(local),
    loadNoteFaces(local),
    loadReadingPrefs(local),
    readModuleStarts(modules, local),
  ])
  return {
    theme,
    customThemes,
    sidebarCollapsed,
    sidebarWidth,
    collapsedGroups,
    navMode,
    navSlim,
    noteFaces,
    reading,
    modules: moduleReads,
  }
}
