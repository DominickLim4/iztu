import type { AreaTexts, FindingPlace } from '@/features/health'
import type { RevealTarget } from '@/features/notes'
import { isCoreFinding } from '@/vault'
import { routeForFile, routeOfPlace, type Route } from './router'

// Where each finding of Saúde dos dados opens: the core's kinds here, a module's kind where the
// module says (its words for the kind, loaded with the screen). Types only from the features: this
// stays out of their code until the screen loads.

/**
 * The screen a finding opens, and where in a note it points (null: the note's top). A module's kind
 * opens where its module says (`areas`); without that, the thing at its path, as the module keeping
 * its folder shows it (else the file).
 */
export function placeOf(
  place: FindingPlace,
  areas: AreaTexts,
): { route: Route; reveal: RevealTarget | null } {
  const { finding, source } = place
  if (!isCoreFinding(finding)) {
    const at = areas.get(finding.kind)?.place?.(finding) ?? { name: 'item', path: finding.path }
    return { route: routeOfPlace(at), reveal: null }
  }
  switch (finding.kind) {
    case 'broken-link':
      return {
        route: { name: 'note', path: finding.path },
        reveal: { kind: 'link', target: finding.target, occurrence: finding.occurrence },
      }
    case 'broken-card':
      return {
        route: { name: 'note', path: finding.path },
        reveal: { kind: 'card', line: finding.line },
      }
    case 'duplicate-card': {
      const at = source ?? finding.sources[0]
      if (at === undefined) return { route: { name: 'notes', resume: true }, reveal: null }
      return { route: { name: 'note', path: at.path }, reveal: { kind: 'card', line: at.line } }
    }
    case 'orphan':
      return { route: { name: 'note', path: finding.path }, reveal: null }
    case 'empty-file':
      return { route: routeForFile(finding.path), reveal: null }
  }
}

/** The note a link names, as the editor would create it: without a ".md" the link may carry. */
export function linkTarget(target: string): string {
  return target.trim().replace(/\.md$/iu, '')
}
