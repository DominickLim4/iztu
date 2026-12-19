import { describe, expect, it } from 'vitest'
import { typedNotesSlot } from '@/kernel'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { createIndex, createMemoryIndexCache, whenIdle, type DomainContribution } from '@/vault'
import { DOMAIN_CONTRIBUTIONS } from '@/vault/contrib/list'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { APP_MODULES as RUNNING_MODULES } from './modules'

// Each kind of thing a module's domain part lists in the catalog (src/vault/contrib) is shown by
// that module's definition (ModuleDefinition.catalog), which declares no kind its domain part never
// lists; and the note types the definitions give those kinds are the ones the app's catalog types.

const VAULT_ID = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const fast = { settleMs: 0, maxSettleMs: 0, saveDelayMs: 0, retryDelayMs: 5, progressIntervalMs: 0 }

/** A vault with one thing of every kind the app's modules list. */
const FILES: Record<string, string> = {
  'problems/p/problem.md': '---\ntype: problem\nid: P1\n---\n',
  'courses/c/course.md': '---\ntype: course\nid: C1\n---\n- [[aula]]\n',
  'courses/c/aula.md': '---\ntype: lesson\nid: L1\ncourse: C1\n---\n',
  'flashcards/x/deck.md': '---\ntype: deck\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K9\n---\n',
  'tracks/t.md': '---\ntype: track\nid: T1\n---\n## Base\n',
  'reading/r.md': '---\ntype: reading\n---\n',
  'questions/Redes.md': '# Redes\n',
  'blog/2026-12-01.md': '---\ntype: post\n---\nOlá.\n',
  'notes/n.md': 'Nota.\n',
}

/** The kinds `contribution` lists for FILES, alone among the app's (the others list nothing). */
async function kindsOf(contribution: DomainContribution): Promise<string[]> {
  const fs = createMemoryVaultFS()
  for (const [path, text] of Object.entries(FILES)) await fs.write(path, text)
  const only = DOMAIN_CONTRIBUTIONS.map((each) =>
    each === contribution ? each : { ...each, catalog: () => () => undefined },
  )
  const index = createIndex(fs, VAULT_ID, createMemoryIndexCache(), {
    ...fast,
    contributions: only,
  })
  try {
    await whenIdle(index)
    return [...new Set((await index.catalog()).map((entry) => entry.kind))].sort()
  } finally {
    index.dispose()
  }
}

describe('the kinds of the catalog', () => {
  it('are shown by the module whose domain part lists them, which declares only those', async () => {
    // With the modules the app runs with that the list with Cursos leaves out (Fontes).
    const modules = [
      ...APP_MODULES,
      ...RUNNING_MODULES.filter((module) => !APP_MODULES.some((each) => each.id === module.id)),
    ]
    const declared = new Map(
      modules.map((module) => [module.id, Object.keys(module.catalog ?? {}).sort()]),
    )
    const listed = await Promise.all(
      DOMAIN_CONTRIBUTIONS.map(async (each) => [each.id, await kindsOf(each)] as const),
    )
    for (const [id, kinds] of listed) expect({ id, kinds }).toEqual({ id, kinds: declared.get(id) })
    const listing = new Set(listed.map(([id]) => id))
    for (const [id, kinds] of declared) {
      if (!listing.has(id)) expect({ id, kinds }).toEqual({ id, kinds: [] })
    }
    expect(listed.flatMap(([, kinds]) => kinds).sort()).toEqual([
      'course',
      'deck',
      'lesson',
      'problem',
      'reading',
      'roadmap',
    ])
  })

  it('give the note types the app’s catalog types, which no module’s typed notes take', () => {
    const types = APP_MODULES.flatMap((module) =>
      Object.values(module.catalog ?? {}).flatMap((spec) => spec.note ?? []),
    )
    expect([...types].sort()).toEqual(['course', 'lesson', 'problem', 'track'])
    const typed = APP_MODULES.flatMap((module) =>
      (module.slots ?? [])
        .filter(({ slot }) => slot.id === typedNotesSlot.id)
        .map(({ key }) => key),
    )
    expect(typed).toEqual(['post'])
  })
})
