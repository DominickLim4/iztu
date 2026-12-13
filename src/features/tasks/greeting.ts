import type { GreetingPart } from '@/kernel'
import type { TaskFacts } from '@/vault'

// Tarefas' part of Início's greeting: the open tasks due today, with the late ones after them
// ("3 tarefas para hoje, 1 atrasada"); and, when nothing is due, what the notes say of their tasks.
// Read in the first load (through ./module): plain words, no screen code.

const count = new Intl.NumberFormat('pt-BR')
const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' })
const dayMonthYear = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

/** Binds a number to its noun, so a narrow line never breaks between them ("1 / tarefa"). */
const NBSP = '\u00a0'

function tasks(value: number): string {
  return `${count.format(value)}${NBSP}${value === 1 ? 'tarefa' : 'tarefas'}`
}

/** A local 'AAAA-MM-DD' as a date at noon. */
function dateOf(text: string): Date {
  const [year = 1970, month = 1, day = 1] = text.split('-').map(Number)
  const date = new Date(2000, month - 1, day, 12)
  date.setFullYear(year)
  return date
}

/** Whole calendar days from `earlier` to `later`, both local 'AAAA-MM-DD'. */
function daysFrom(earlier: string, later: string): number {
  return Math.round((dateOf(later).getTime() - dateOf(earlier).getTime()) / 86_400_000)
}

function when(date: string, today: string): string {
  if (daysFrom(today, date) === 1) return 'amanhã'
  const format = date.slice(0, 4) === today.slice(0, 4) ? dayMonth : dayMonthYear
  return `em ${format.format(dateOf(date))}`
}

/** What nothing due today leaves to say of the tasks in the notes. */
function quiet(facts: TaskFacts, today: string): string {
  if (facts.total === 0) return 'Nenhuma tarefa escrita nas notas ainda.'
  if (facts.open === 0) return 'Todas as tarefas das notas estão concluídas.'
  if (facts.nextDue !== null)
    return `Nada vence hoje; a próxima tarefa vence ${when(facts.nextDue, today)}.`
  return `Nada vence hoje; ${tasks(facts.open)} sem data nas notas.`
}

/** The part of the greeting the tasks counted for `today` make. */
export function tasksGreeting(facts: TaskFacts, today: string): GreetingPart {
  const late =
    facts.overdue === 0
      ? undefined
      : `, ${count.format(facts.overdue)}${NBSP}${facts.overdue === 1 ? 'atrasada' : 'atrasadas'}`
  return {
    count: facts.today,
    text: tasks(facts.today),
    ...(late === undefined ? {} : { detail: late }),
    quiet: quiet(facts, today),
  }
}
