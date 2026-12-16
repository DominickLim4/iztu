import { getModules } from '@/kernel'
import type { StudyField } from '@/vault'
import type { AreaId } from '@/app/shell/nav-model'

// Which areas the opening leaves unmarked for each answer to "O que você estuda?": each module says
// so itself (`nav.setup.offFor`, the table the owner approved on 2026-12-16), read from the
// registry in use. Início and Notas are always on; an area that says nothing (a module that came
// later) stays on, whatever the answer.

export type { StudyField }

/** Of `areas`, those the answer leaves off. */
export function presetHidden(field: StudyField, areas: readonly AreaId[]): ReadonlySet<AreaId> {
  const modules = getModules()
  return new Set(
    areas.filter((area) => modules.byId(area)?.nav?.setup?.offFor?.includes(field) === true),
  )
}
