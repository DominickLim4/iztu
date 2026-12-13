import { z } from 'zod'
import { defineQuery } from '@/vault/contrib'
import type { IndexedTask } from '@/vault/indexer/types'

// The keys of Tarefas' queries of the index, light enough for a screen to load: no reduction (that
// is ./tasks.ts, which the index loads). Not re-exported by '@/vault': who imports this file names
// the module, and the guard of the core counts it. IndexedTask stays a type of the vault: the
// kernel's slot of the day's tasks and Fechar o dia name it too.

/** Every task of every readable note, by note path, then by line. */
export const TASKS_LIST = defineQuery<[], IndexedTask[]>(
  'tasks',
  'list',
  z.array(
    z.looseObject({ path: z.string(), line: z.number(), raw: z.string(), checked: z.boolean() }),
  ),
)
