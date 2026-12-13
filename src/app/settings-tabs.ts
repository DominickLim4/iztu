import { settingsTabs, type SettingsTab } from '@/features/settings/sections'
import { getModules, useModules, type ModuleRegistry } from '@/kernel'

// The tabs of Configurações in the app: its own sections and the ones the installed modules add.

const made = new WeakMap<ModuleRegistry, readonly SettingsTab[]>()

/** The tabs with the registry's sections; the same list for the same registry. */
export function settingsTabsOf(registry: ModuleRegistry = getModules()): readonly SettingsTab[] {
  let tabs = made.get(registry)
  if (tabs === undefined) {
    tabs = settingsTabs(
      registry.settingsSections.map(({ section: { id, label, lead, order } }) => ({
        id,
        label,
        lead,
        order,
      })),
    )
    made.set(registry, tabs)
  }
  return tabs
}

/** The tabs; re-renders when the installed modules change. */
export function useSettingsTabs(): readonly SettingsTab[] {
  return settingsTabsOf(useModules())
}
