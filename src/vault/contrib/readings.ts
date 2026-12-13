import { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import { answer, type AreaFinding, type DomainContribution } from '@/vault/contrib'
import { byPath, titleOf } from '@/vault/indexer/picture'
import { READINGS_LIST, type IndexedReading } from './readings-queries'

// Leituras' part of the index: the reading queue, from what the index read of each note's
// frontmatter (record.reading). Nothing of the log.

/** Saúde dos dados' finding of a reading with something wrong (kind 'reading', a legacy id). */
export interface ReadingFinding extends AreaFinding {
  readonly kind: 'reading'
  readonly issues: readonly { field: string; message: string }[]
}

/** The readings with issues, by path, as Saúde dos dados lists them. */
export function readingFindings(
  readings: readonly {
    path: VaultPath
    title: string
    issues: readonly { field: string; message: string }[]
  }[],
): ReadingFinding[] {
  return readings
    .filter((reading) => reading.issues.length > 0)
    .sort((a, b) => byPath(a.path, b.path))
    .map(({ path, title, issues }) => ({
      kind: 'reading',
      path,
      title,
      issues: issues.map((issue) => ({ ...issue })),
    }))
}

export const readingsContribution: DomainContribution = {
  id: 'readings',
  // A reading lives in the queue, wherever its note is; one with something wrong is a finding.
  health: {
    kinds: ['reading'],
    ownsNote: { record: (record) => (record.reading === undefined ? null : 'reading') },
    findings: async (view) => readingFindings(await view.ask(READINGS_LIST)),
  },
  // Each reading, by its file's name when it has no title (a file of an area that says
  // `type: reading` is listed by its area, before this module).
  catalog: () => (path, note) => {
    const reading = note.record?.reading
    return reading && { kind: 'reading', path, title: reading.title ?? titleOf(path) }
  },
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
