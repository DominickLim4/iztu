import type { DomainContribution } from '@/vault/contrib'
import { isGuidePath } from '@/vault/sources'

// Fontes' part of the index: only what Saúde dos dados needs of it. A Markdown file right inside
// fontes/ is a guide of links (or one Fontes counts as its folder's), shown on Fontes' own screen,
// never a loose note. Its links point to other websites, not to notes, so it would always be one.

export const referencesContribution: DomainContribution = {
  id: 'references',
  queries: [],
  health: { ownsNote: { place: (path) => (isGuidePath(path) ? 'sources' : null) } },
}
