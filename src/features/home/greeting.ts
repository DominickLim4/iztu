import type { GreetingPart } from '@/kernel'

export function salutation(now: Date): string {
  const hour = now.getHours()
  if (hour >= 5 && hour < 12) return 'Bom dia.'
  if (hour >= 12 && hour < 18) return 'Boa tarde.'
  return 'Boa noite.'
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** Whole calendar days between two dates in local time; 0 for the same day. */
export function daysBetween(earlier: Date, later: Date): number {
  return Math.round((startOfDay(later) - startOfDay(earlier)) / 86_400_000)
}

/** Binds a number to its noun, so a narrow line never breaks between them. */
const NBSP = '\u00a0'

/**
 * Today's one fact, from what each area counts for today (`parts`, in the order of the sentence:
 * the tasks, then the reviews…); nothing here is invented. The parts with a count are joined into
 * one sentence ("3 tarefas para hoje, 1 atrasada, e 12 revisões."); with none, the first part that
 * has something to say when nothing waits says it, else "Nada vence hoje.".
 */
export function greetingFact(files: number, parts: readonly GreetingPart[]): string {
  if (files === 0) return `Ainda não há nada guardado${NBSP}aqui.`
  const due = parts.filter((part) => part.count > 0)
  const [first, ...rest] = due
  if (first === undefined) {
    return parts.find((part) => part.quiet !== undefined)?.quiet ?? 'Nada vence hoje.'
  }
  const head = `${first.text} para hoje${first.detail ?? ''}`
  const tail = rest.map((part) => `${part.text}${part.detail ?? ''}`)
  const last = tail.pop()
  if (last === undefined) return `${head}.`
  const said = [head, ...tail]
  // A part followed by its detail ("…, 1 atrasada") closes with a comma before the last one.
  const detailed = due.slice(0, -1).some((part) => part.detail !== undefined)
  return `${said.join(', ')}${detailed ? ',' : ''} e ${last}.`
}

/** The age of the last export after which the Home reminds to make a copy. */
export const BACKUP_REMINDER_DAYS = 7

/**
 * Whether the Home should remind to export: never exported, or more than BACKUP_REMINDER_DAYS
 * calendar days ago. Null when the copy is recent enough to say nothing.
 */
export function backupReminder(
  lastExportAt: Date | null,
  now: Date,
): { kind: 'never' } | { kind: 'old'; days: number } | null {
  if (lastExportAt === null) return { kind: 'never' }
  const days = daysBetween(lastExportAt, now)
  return days > BACKUP_REMINDER_DAYS ? { kind: 'old', days } : null
}
