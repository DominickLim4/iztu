import { describe, expect, it } from 'vitest'
import type { AnyModule } from '@/kernel'
import type { AreaFinding, DomainContribution } from '@/vault'
import { DOMAIN_CONTRIBUTIONS } from '@/vault/contrib/list'
import { APP_MODULES } from './modules'
import { probeContribution } from './testing/probe-contribution'
import { probeModule } from './testing/probe-module'

// Each kind of finding a module's domain part reports in Saúde dos dados (src/vault/contrib) has
// its words in the module's definition, and the words are of no other kind: a kind without them
// would show as "Outros achados".

async function wordsOf(definition: AnyModule | undefined): Promise<string[]> {
  const loaded = await definition?.health?.()
  return Object.keys(loaded?.health.kinds ?? {})
}

async function pairs(
  contributions: readonly DomainContribution[],
  definitions: readonly AnyModule[],
): Promise<[string, string[], string[]][]> {
  const ids = [...new Set([...contributions, ...definitions].map((entry) => entry.id))].sort()
  return Promise.all(
    ids.map(async (id): Promise<[string, string[], string[]]> => [
      id,
      [...(contributions.find((entry) => entry.id === id)?.health?.kinds ?? [])],
      await wordsOf(definitions.find((entry) => entry.id === id)),
    ]),
  )
}

describe('the words of the modules’ kinds of finding', () => {
  it('are given by each module for exactly the kinds its domain part declares', async () => {
    for (const [id, declared, worded] of await pairs(DOMAIN_CONTRIBUTIONS, APP_MODULES)) {
      expect({ id, worded }).toEqual({ id, worded: declared })
    }
    for (const [id, declared, worded] of await pairs([probeContribution], [probeModule])) {
      expect({ id, worded }).toEqual({ id, worded: declared })
    }
  })

  it('say what a finding of each of the app’s kinds is about', async () => {
    const texts = new Map<string, Awaited<ReturnType<NonNullable<AnyModule['health']>>>>()
    for (const definition of APP_MODULES) {
      const loaded = await definition.health?.()
      if (loaded !== undefined) texts.set(definition.id, loaded)
    }
    const details = (module: string, finding: AreaFinding) =>
      texts.get(module)?.health.kinds[finding.kind]?.details(finding)
    const issues = (...fields: string[]) => fields.map((field) => ({ field, message: field }))
    expect(
      details('problems', {
        kind: 'problem',
        path: 'problems/a/problem.md',
        title: 'a',
        dir: 'problems/a',
        issues: issues('difficulty', 'id', 'outro'),
      }),
    ).toEqual([
      'a dificuldade não é easy, medium ou hard',
      'sem id no cabeçalho: tentativas não são registradas',
      'outro',
    ])
    expect(
      details('tracks', {
        kind: 'track-item',
        path: 'tracks/P.md',
        title: 'P',
        target: 'X',
        line: 1,
      }),
    ).toEqual(['Procura “X”'])
    expect(
      details('readings', {
        kind: 'reading',
        path: 'reading/R.md',
        title: 'R',
        issues: issues('url', 'status', 'outro'),
      }),
    ).toEqual([
      'o link não é http nem https e foi ignorado',
      'o estado não é quero, lendo nem lido',
      'outro',
    ])
  })
})
