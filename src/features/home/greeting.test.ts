import { describe, expect, it } from 'vitest'
import type { GreetingPart } from '@/kernel'
import { backupReminder, daysBetween, greetingFact, salutation } from './greeting'

const at = (iso: string) => new Date(iso)

/** Parts as the modules give them: the tasks first (with their quiet line), then the reviews. */
const tasks = (count: number, detail?: string, quiet = 'Nenhuma tarefa escrita nas notas ainda.') =>
  ({
    count,
    text: `${String(count)}\u00a0${count === 1 ? 'tarefa' : 'tarefas'}`,
    ...(detail === undefined ? {} : { detail }),
    quiet,
  }) satisfies GreetingPart
const reviews = (count: number): GreetingPart => ({
  count,
  text: `${String(count)}\u00a0${count === 1 ? 'revisão' : 'revisões'}`,
})
const pages = (count: number): GreetingPart => ({ count, text: `${String(count)}\u00a0páginas` })

describe('salutation', () => {
  it('follows the time of day', () => {
    expect(salutation(at('2026-12-01T04:59:00'))).toBe('Boa noite.')
    expect(salutation(at('2026-12-01T05:00:00'))).toBe('Bom dia.')
    expect(salutation(at('2026-12-01T11:59:00'))).toBe('Bom dia.')
    expect(salutation(at('2026-12-01T12:00:00'))).toBe('Boa tarde.')
    expect(salutation(at('2026-12-01T18:00:00'))).toBe('Boa noite.')
  })
})

describe('daysBetween', () => {
  it('counts calendar days, not 24-hour periods', () => {
    expect(daysBetween(at('2026-12-01T23:50:00'), at('2026-12-02T00:10:00'))).toBe(1)
    expect(daysBetween(at('2026-12-01T00:10:00'), at('2026-12-01T23:50:00'))).toBe(0)
    expect(daysBetween(at('2026-11-28T10:00:00'), at('2026-12-01T09:00:00'))).toBe(3)
  })
})

describe('greetingFact', () => {
  it('states that nothing is kept yet, whatever the parts count', () => {
    expect(greetingFact(0, [tasks(3), reviews(3)])).toBe('Ainda não há nada guardado\u00a0aqui.')
    expect(greetingFact(0, [])).toBe('Ainda não há nada guardado\u00a0aqui.')
  })

  it('states one part with a count, with its detail', () => {
    expect(greetingFact(2, [tasks(3, ', 1\u00a0atrasada'), reviews(0)])).toBe(
      '3\u00a0tarefas para hoje, 1\u00a0atrasada.',
    )
    expect(greetingFact(2, [tasks(1), reviews(0)])).toBe('1\u00a0tarefa para hoje.')
    expect(greetingFact(2, [tasks(0), reviews(4)])).toBe('4\u00a0revisões para hoje.')
    expect(greetingFact(4, [reviews(3)])).toBe('3\u00a0revisões para hoje.')
  })

  it('joins two parts, with a comma after a detail', () => {
    expect(greetingFact(2, [tasks(3), reviews(12)])).toBe(
      '3\u00a0tarefas para hoje e 12\u00a0revisões.',
    )
    expect(greetingFact(2, [tasks(3, ', 1\u00a0atrasada'), reviews(1)])).toBe(
      '3\u00a0tarefas para hoje, 1\u00a0atrasada, e 1\u00a0revisão.',
    )
  })

  it('joins a third part, of any module, at its place', () => {
    expect(greetingFact(2, [tasks(3), reviews(12), pages(5)])).toBe(
      '3\u00a0tarefas para hoje, 12\u00a0revisões e 5\u00a0páginas.',
    )
    expect(greetingFact(2, [tasks(3, ', 1\u00a0atrasada'), reviews(12), pages(5)])).toBe(
      '3\u00a0tarefas para hoje, 1\u00a0atrasada, 12\u00a0revisões, e 5\u00a0páginas.',
    )
    expect(greetingFact(2, [tasks(0), reviews(0), pages(5)])).toBe('5\u00a0páginas para hoje.')
  })

  it('with no count, says the first quiet line, else that nothing is due', () => {
    expect(
      greetingFact(4, [
        tasks(0, undefined, 'Todas as tarefas das notas estão concluídas.'),
        reviews(0),
      ]),
    ).toBe('Todas as tarefas das notas estão concluídas.')
    expect(greetingFact(4, [reviews(0), tasks(0)])).toBe('Nenhuma tarefa escrita nas notas ainda.')
    expect(greetingFact(4, [reviews(0)])).toBe('Nada vence hoje.')
    expect(greetingFact(4, [])).toBe('Nada vence hoje.')
  })
})

describe('backupReminder', () => {
  const now = at('2026-12-01T21:00:00')

  it('reminds when the vault was never exported', () => {
    expect(backupReminder(null, now)).toEqual({ kind: 'never' })
  })

  it('stays quiet for a week, then counts the days', () => {
    expect(backupReminder(at('2026-12-01T08:00:00'), now)).toBeNull()
    expect(backupReminder(at('2026-11-24T08:00:00'), now)).toBeNull()
    expect(backupReminder(at('2026-11-23T23:00:00'), now)).toEqual({ kind: 'old', days: 8 })
  })
})
