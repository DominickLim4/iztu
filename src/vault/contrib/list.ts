import type { DomainContribution } from '@/vault/contrib'
import { blogContribution } from './blog'
import { coursesContribution } from './courses'
import { decksContribution } from './decks'
import { graphContribution } from './graph'
import { interviewContribution } from './interview'
import { problemsContribution } from './problems'
import { questionsContribution } from './questions'
import { readingsContribution } from './readings'
import { referencesContribution } from './references'
import { tasksContribution } from './tasks'
import { tracksContribution } from './tracks'

// The domain part of every module, for every index (the worker on the web, the page on the
// desktop, the MCP server): a module with a part of its own in the index adds one line here.
// The order is that of their kinds of finding in Saúde dos dados (after the core's: Problemas,
// Roadmaps, Leituras, as they always were), the order in which they are asked whose a note is
// (by its place first, then by what it says: a lesson before a reading), and which of two modules
// lists a file in the catalog (the area whose file it is before Leituras, which lists a note by
// what it says: a pack's deck.md that says `type: reading` is a pack).
export const DOMAIN_CONTRIBUTIONS: readonly DomainContribution[] = [
  tasksContribution,
  problemsContribution,
  coursesContribution,
  questionsContribution,
  tracksContribution,
  decksContribution,
  readingsContribution,
  blogContribution,
  referencesContribution,
  graphContribution,
  // Reads only its own `ext` events: no notes, no findings, nothing in the catalog.
  interviewContribution,
]
