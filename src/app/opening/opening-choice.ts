import type { VaultFS } from '@/platform/types'
import { saveNavigationLayout } from '@/session/personal'
import { writeStudyField, type NavigationEntry, type StudyField } from '@/vault'
import { defaultNavLayout, isHideable, type AreaId, type NavLayout } from '@/app/shell/nav-model'

/**
 * The list with exactly the areas of `hidden` hidden and every other one shown (Início never is
 * hidden), in the order and groups of `layout`. Here, with the opening, and not in nav-model: only
 * the opening needs it, and nav-model comes with the first load.
 */
export function withHiddenSet(layout: NavLayout, hidden: ReadonlySet<AreaId>): NavigationEntry[] {
  return layout.entries.map((entry) => {
    if (!('area' in entry)) return entry
    const hide = hidden.has(entry.area) && isHideable(entry.area)
    if (hide === (entry.hidden === true)) return entry
    return hide ? { area: entry.area, hidden: true } : { area: entry.area }
  })
}

/** What the opening asked: what the person studies and the areas they left off. */
export interface OpeningChoice {
  field: StudyField
  hidden: ReadonlySet<AreaId>
}

/**
 * Keeps the answers in the vault's settings: the app's areas in their default order with the
 * unmarked ones hidden (the navigation shows it at once), and the answer (`study.field`). Rejects
 * when either could not be written; each write is whole or nothing.
 */
export async function saveOpeningChoice(fs: VaultFS, choice: OpeningChoice): Promise<void> {
  const areas = saveNavigationLayout(fs, withHiddenSet(defaultNavLayout(), choice.hidden))
  const field = writeStudyField(fs, choice.field)
  const [layout, answer] = await Promise.allSettled([areas, field])
  if (layout.status === 'rejected') throw layout.reason
  if (answer.status === 'rejected') throw answer.reason
}
