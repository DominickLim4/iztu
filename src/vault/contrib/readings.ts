import { z } from 'zod'
import { answer, type DomainContribution } from '@/vault/contrib'
import { byPath, titleOf } from '@/vault/indexer/picture'
import { READINGS_LIST, type IndexedReading } from './readings-queries'

// Leituras' part of the index: the reading queue, from what the index read of each note's
// frontmatter (record.reading). Nothing of the log.

export const readingsContribution: DomainContribution = {
  id: 'readings',
  queries: [
    answer(READINGS_LIST, z.tuple([]), (view) => {
      const notes = view.notes()
      const readings: IndexedReading[] = []
      for (const path of [...notes.keys()].sort(byPath)) {
        const note = notes.get(path)
        const facts = note?.record?.reading
        if (note === undefined || facts === undefined) continue
        const { title, issues, ...rest } = facts
        readings.push({
          ...rest,
          path,
          title: title ?? titleOf(path),
          issues: issues.map((issue) => ({ ...issue })),
          size: note.size,
          mtime: note.mtime,
        })
      }
      return readings
    }),
  ],
}
