import type { DomainContribution } from '@/vault/contrib'
import { blogContribution } from './blog'
import { coursesContribution } from './courses'
import { decksContribution } from './decks'
import { problemsContribution } from './problems'
import { questionsContribution } from './questions'
import { readingsContribution } from './readings'
import { tasksContribution } from './tasks'
import { tracksContribution } from './tracks'

// The domain part of every module, for every index (the worker on the web, the page on the
// desktop, the MCP server): a module with a part of its own in the index adds one line here.
// The order is that of their kinds of finding in Saúde dos dados (after the core's: Problemas,
// Roadmaps, Leituras, as they always were), and the order in which they are asked whose a note is
// (by its place first, then by what it says: a lesson before a reading).
export const DOMAIN_CONTRIBUTIONS: readonly DomainContribution[] = [
  tasksContribution,
  problemsContribution,
  coursesContribution,
  questionsContribution,
  tracksContribution,
  readingsContribution,
  decksContribution,
  blogContribution,
]
