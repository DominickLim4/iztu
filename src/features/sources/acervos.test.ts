import { describe, expect, it } from 'vitest'
import type { SeedGuide } from '@/vault/sources'
import { acervoState, ACERVOS } from './acervos'

// The collections the Acervos panel offers: a list (one for now), each loaded only when the panel
// asks, and what each one is in a vault: to add, added, or partly there (the categories missing).

const link = { name: 'A', url: 'https://a.example/', about: 'Um site.', markers: [] }
const seeds: SeedGuide[] = [
  { file: 'Python', title: 'Python', sections: [{ title: null, links: [link, link] }] },
  { file: 'Microsserviços', title: 'Microsserviços', sections: [{ title: null, links: [link] }] },
  { file: 'Vazio', title: 'Vazio' },
]

describe('the collections', () => {
  it('are a list with Desenvolvimento de software, suggested to who studies software', async () => {
    expect(ACERVOS.map((acervo) => [acervo.id, acervo.name, acervo.suggestedFor])).toEqual([
      ['desenvolvimento', 'Desenvolvimento de software', 'software'],
    ])
    const [desenvolvimento] = ACERVOS
    expect(desenvolvimento?.description.length ?? 0).toBeGreaterThan(30)
    const categories = (await desenvolvimento?.categories()) ?? []
    expect(categories).toHaveLength(25)
    expect(acervoState(categories, [])).toMatchObject({ categories: 25, links: 261 })
  })
})

describe('acervoState', () => {
  it('is to add when none of its files is in fontes/', () => {
    expect(acervoState(seeds, ['fontes/Outra.md'])).toEqual({
      status: 'add',
      categories: 3,
      links: 3,
      missing: 3,
    })
  })

  it('counts what is missing when some names are taken, in any case or Unicode form', () => {
    expect(acervoState(seeds, ['fontes/python.md', 'fontes/Microsserviços.md'])).toEqual({
      status: 'partial',
      categories: 3,
      links: 3,
      missing: 1,
    })
  })

  it('is added when every name is taken, whatever those files hold', () => {
    expect(
      acervoState(seeds, ['fontes/Python.md', 'fontes/Microsserviços.md', 'fontes/VAZIO.md']),
    ).toMatchObject({ status: 'added', missing: 0 })
  })
})
