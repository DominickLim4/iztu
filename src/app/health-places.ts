import type { FindingPlace } from '@/features/health'
import type { RevealTarget } from '@/features/notes'
import { isCoreFinding, type AreaFinding } from '@/vault'
import { routeForFile, routeOfPlace, type Route } from './router'

// Where each finding of Saúde dos dados opens. Types only from the features: this stays out of
// their code until the screen loads.

/**
 * Where a finding of a module's kind opens: the three kinds that were the core's before the modules
 * reported them open where they always did; any other, the thing at its path, as the module keeping
 * its folder shows it (else the file).
 */
function areaPlace(finding: AreaFinding): Route {
  switch (finding.kind) {
    case 'problem': {
      // The problem's workspace, by its folder.
      const dir = finding['dir']
      return routeOfPlace({
        name: 'item',
        path: typeof dir === 'string' ? `${dir}/problem.md` : finding.path,
      })
    }
    case 'reading':
      return { name: 'note', path: finding.path }
    default:
      // A roadmap item's map ('track-item'): what the area keeping tracks/ shows of its note.
      return routeOfPlace({ name: 'item', path: finding.path })
  }
}

/** The screen a finding opens, and where in a note it points (null: the note's top). */
export function placeOf(place: FindingPlace): { route: Route; reveal: RevealTarget | null } {
  const { finding, source } = place
  if (!isCoreFinding(finding)) return { route: areaPlace(finding), reveal: null }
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
