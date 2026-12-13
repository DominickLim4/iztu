import { describe, expect, it } from 'vitest'
import type { TaskFacts } from '@/vault'
import { tasksGreeting } from './greeting'

// Tarefas' part of Início's greeting: what is due today, the late ones after it, and what the
// notes say of their tasks when nothing is due.

const today = '2026-12-01'
const none: TaskFacts = { today: 0, overdue: 0, open: 0, total: 0, nextDue: null }

describe('tasksGreeting', () => {
  it('counts what is due today and what is late', () => {
    const counts = { today: 3, overdue: 1, open: 5, total: 7, nextDue: null }
    expect(tasksGreeting(counts, today)).toMatchObject({
      count: 3,
      text: '3\u00a0tarefas',
      detail: ', 1\u00a0atrasada',
    })
    const one = tasksGreeting({ ...counts, today: 1, overdue: 0 }, today)
    expect(one).toMatchObject({ count: 1, text: '1\u00a0tarefa' })
    expect(one.detail).toBeUndefined()
    expect(tasksGreeting({ ...counts, today: 2, overdue: 2 }, today).detail).toBe(
      ', 2\u00a0atrasadas',
    )
    expect(tasksGreeting({ ...counts, today: 1204 }, today).text).toBe('1.204\u00a0tarefas')
  })

  it('says when no note has a task, or every task is done', () => {
    expect(tasksGreeting(none, today).quiet).toBe('Nenhuma tarefa escrita nas notas ainda.')
    expect(tasksGreeting({ ...none, total: 3 }, today).quiet).toBe(
      'Todas as tarefas das notas estão concluídas.',
    )
  })

  it('names the next date when nothing is due today', () => {
    const counts = { today: 0, overdue: 0, open: 2, total: 2 }
    expect(tasksGreeting({ ...counts, nextDue: '2026-12-02' }, today).quiet).toBe(
      'Nada vence hoje; a próxima tarefa vence amanhã.',
    )
    expect(tasksGreeting({ ...counts, nextDue: '2026-12-09' }, today).quiet).toBe(
      'Nada vence hoje; a próxima tarefa vence em 9 de dezembro.',
    )
    expect(tasksGreeting({ ...counts, nextDue: '2027-01-04' }, today).quiet).toBe(
      'Nada vence hoje; a próxima tarefa vence em 4 de janeiro de 2027.',
    )
  })

  it('counts the open tasks when none has a date', () => {
    expect(tasksGreeting({ ...none, open: 1, total: 2 }, today).quiet).toBe(
      'Nada vence hoje; 1\u00a0tarefa sem data nas notas.',
    )
    expect(tasksGreeting({ ...none, open: 1204, total: 1204 }, today).quiet).toBe(
      'Nada vence hoje; 1.204\u00a0tarefas sem data nas notas.',
    )
  })
})
