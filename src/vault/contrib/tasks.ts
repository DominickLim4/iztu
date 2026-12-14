import { z } from 'zod'
import { answer, type DomainContribution } from '@/vault/contrib'
import { byPath, noteTitleOf } from '@/vault/indexer/picture'
import type { IndexedTask } from '@/vault/indexer/types'
import { TASKS_LIST } from './tasks-queries'

// Tarefas' part of the index: the tasks of every note, from what the index read of each note
// (record.tasks). Nothing of the log.

export const tasksContribution: DomainContribution = {
  id: 'tasks',
  queries: [
    answer(TASKS_LIST, z.tuple([]), (view) => {
      const notes = view.notes()
      const tasks: IndexedTask[] = []
      for (const path of [...notes.keys()].sort(byPath)) {
        const record = notes.get(path)?.record
        if (record === undefined) continue
        const title = noteTitleOf(path, record)
        for (const task of record.tasks) {
          tasks.push({ ...task, path, title, stat: { size: record.size, mtime: record.mtime } })
        }
      }
      return tasks
    }),
  ],
}
