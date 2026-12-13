import { SETTINGS_SECTION_IDS, settingsSectionOrder } from '@/kernel'
import { settingsStrings } from './strings'

// The tabs of Configurações: the app's own sections (the kernel's list, at 10, 20, 30…) and the
// ones modules add, each at its order (after the app's on a tie).

/** The app's own sections, in the order of their tabs. */
export const SETTINGS_SECTIONS = SETTINGS_SECTION_IDS

/** A section of Configurações: one of the app's, or one a module adds. */
export type SettingsSection = string

/** A tab of Configurações, as the screen draws it. */
export interface SettingsTab {
  id: SettingsSection
  /** The tab's name and the section's title. */
  label: string
  /** The line under the title. */
  lead: string
}

/** The app's tabs with the ones `added` (by modules), by order; the app's first on a tie. */
export function settingsTabs(
  added: readonly (SettingsTab & { order: number })[] = [],
): readonly SettingsTab[] {
  const ranked = [
    ...SETTINGS_SECTION_IDS.map((id) => ({
      tab: { id, label: settingsStrings.sections[id], lead: settingsStrings.leads[id] },
      order: settingsSectionOrder(id),
      app: 0,
    })),
    ...added.map(({ order, ...tab }) => ({ tab, order, app: 1 })),
  ]
  // A stable sort: among the modules' tabs at one order, the list order.
  ranked.sort((a, b) => a.order - b.order || a.app - b.app)
  return ranked.map(({ tab }) => tab)
}
