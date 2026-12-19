import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  ContributionError,
  answer,
  createContributionRegistry,
  defineQuery,
  type DomainContribution,
} from './contrib'
import { DOMAIN_CONTRIBUTIONS } from './contrib/list'

// The registry of the modules' domain parts: a broken list is refused when the index is made, not
// found out by a call that reaches the wrong module.

const noArgs = z.tuple([])

function module(id: string, names: string[] = ['list'], extra: Partial<DomainContribution> = {}) {
  return {
    id,
    queries: names.map((name) => answer(defineQuery<[], number>(id, name), noArgs, () => 1)),
    ...extra,
  } satisfies DomainContribution
}

const refusal = (list: DomainContribution[]) => {
  try {
    createContributionRegistry(list)
  } catch (error) {
    expect(error).toBeInstanceOf(ContributionError)
    return (error as Error).message
  }
  throw new Error('the registry took the list')
}

describe('the registry of domain contributions', () => {
  it('finds each module and each query it answers', () => {
    const registry = createContributionRegistry([module('a', ['one', 'two']), module('b')])
    expect(registry.modules.map((entry) => entry.id)).toEqual(['a', 'b'])
    expect(registry.module('b')?.id).toBe('b')
    expect(registry.answer('a', 'two')?.query).toEqual({ module: 'a', name: 'two' })
    expect(registry.answer('a', 'three')).toBeUndefined()
    expect(registry.answer('c', 'one')).toBeUndefined()
  })

  it('finds nothing by a name every object has', () => {
    const registry = createContributionRegistry([module('a')])
    for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(registry.module(name)).toBeUndefined()
      expect(registry.answer('a', name)).toBeUndefined()
      expect(registry.answer(name, 'list')).toBeUndefined()
    }
  })

  it('refuses a module listed twice', () => {
    expect(refusal([module('a'), module('b'), module('a', ['other'])])).toContain('"a"')
  })

  it('refuses a query answered twice in a module', () => {
    expect(refusal([module('a', ['list', 'list'])])).toContain('"a.list"')
  })

  it('refuses a query that belongs to another module', () => {
    const stray = answer(defineQuery<[], number>('b', 'list'), noArgs, () => 1)
    expect(refusal([{ id: 'a', queries: [stray] }])).toContain('"b.list"')
  })

  it('refuses a need that is not listed', () => {
    expect(refusal([module('a', ['list'], { needs: ['nada'] })])).toContain('"nada"')
  })

  it('refuses needs in a cycle, itself included', () => {
    expect(refusal([module('a', ['list'], { needs: ['a'] })])).toContain('a → a')
    expect(
      refusal([
        module('a', ['list'], { needs: ['b'] }),
        module('b', ['list'], { needs: ['c'] }),
        module('c', ['list'], { needs: ['a'] }),
        module('d', ['list'], { needs: ['a'] }),
      ]),
    ).toContain('a → b → c → a')
  })

  it('takes needs without a cycle, shared ones included', () => {
    expect(() =>
      createContributionRegistry([
        module('base'),
        module('a', ['list'], { needs: ['base'] }),
        module('b', ['list'], { needs: ['base', 'a'] }),
      ]),
    ).not.toThrow()
  })

  it('refuses a name outside the rule', () => {
    for (const id of ['', 'Leituras', '1a', 'a.b', 'a_b', 'a'.repeat(41), '__proto__']) {
      expect(refusal([module('ok'), { id, queries: [] }]), JSON.stringify(id)).toContain(
        JSON.stringify(id),
      )
    }
    const named = (name: string): DomainContribution => ({
      id: 'a',
      queries: [{ query: { module: 'a', name }, args: noArgs, run: () => 1 }],
    })
    expect(refusal([named('Lista')])).toContain('"Lista"')
    expect(refusal([module('a', ['list'], { ext: { 'Seen.x': z.unknown() } })])).toContain(
      '"Seen.x"',
    )
  })

  it('refuses a kind of finding outside the rule, or declared by two modules', () => {
    const kinds = (id: string, list: string[]) => module(id, ['list'], { health: { kinds: list } })
    expect(refusal([kinds('a', ['Aviso'])])).toContain('"Aviso"')
    expect(refusal([kinds('a', ['aviso']), kinds('b', ['outro', 'aviso'])])).toContain('"aviso"')
    expect(refusal([kinds('a', ['aviso', 'aviso'])])).toContain('"aviso"')
    expect(
      createContributionRegistry([kinds('a', ['aviso']), kinds('b', ['outro'])]).modules,
    ).toHaveLength(2)
  })

  it('refuses a kind of review that is the core’s cards, or declared by two modules', () => {
    const reviews = (id: string, kind: 'card' | 'problem') =>
      module(id, ['list'], { review: { kind, items: () => new Map() } })
    expect(refusal([reviews('a', 'card')])).toContain('"card"')
    expect(refusal([reviews('a', 'problem'), reviews('b', 'problem')])).toContain('"problem"')
    expect(createContributionRegistry([reviews('a', 'problem')]).modules).toHaveLength(1)
  })

  it('gives the review queue’s problems by Problemas’ contribution', () => {
    const review = DOMAIN_CONTRIBUTIONS.filter((contribution) => contribution.review)
    expect(review.map((contribution) => [contribution.id, contribution.review?.kind])).toEqual([
      ['problems', 'problem'],
    ])
  })

  it('refuses a query key outside the rule when it is made', () => {
    expect(() => defineQuery('Leituras', 'list')).toThrow(ContributionError)
    expect(() => defineQuery('readings', 'a list')).toThrow(ContributionError)
    expect(defineQuery('readings', 'list')).toEqual({ module: 'readings', name: 'list' })
    expect(Object.isFrozen(defineQuery('readings', 'list'))).toBe(true)
  })

  it('takes the list every index is made with', () => {
    const registry = createContributionRegistry(DOMAIN_CONTRIBUTIONS)
    expect(registry.modules.map((entry) => entry.id)).toEqual([
      'tasks',
      'problems',
      'courses',
      'questions',
      'tracks',
      // Flashcards before Leituras: a pack's deck.md is listed in the catalog as a pack.
      'decks',
      'readings',
      'blog',
      // Fontes: only which notes are its guides (never loose notes in Saúde dos dados).
      'references',
      'graph',
      'interview',
    ])
    expect(registry.module('tracks')?.needs).toEqual(['courses'])
    expect(registry.module('questions')?.needs).toEqual(['courses'])
    expect(registry.answer('readings', 'list')).toBeDefined()
    expect(registry.answer('tasks', 'list')).toBeDefined()
    expect(registry.answer('problems', 'list')).toBeDefined()
    expect(registry.answer('problems', 'patterns')).toBeDefined()
    expect(registry.answer('questions', 'bank')).toBeDefined()
    expect(registry.answer('courses', 'list')).toBeDefined()
    expect(registry.answer('courses', 'marks')).toBeDefined()
    expect(registry.answer('tracks', 'list')).toBeDefined()
  })
})
