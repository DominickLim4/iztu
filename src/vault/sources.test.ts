import { describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { withHooks } from '@/vault/testing/fs-helpers'
import { readSettingsFile } from './settings'
import {
  createGuide,
  editGuide,
  readGuide,
  readGuides,
  seededOf,
  seedGuides,
  type SeedGuide,
} from './sources'
import { addLink, guideText, SourceEditError } from './sources-format'

const link = (name: string, url: string) => ({ name, url, about: `Sobre ${name}.`, markers: [] })

const treino: SeedGuide = {
  file: 'Treino',
  title: 'Treino',
  order: 20,
  sections: [{ title: null, links: [link('Exercícios', 'https://exemplo.com/treino')] }],
}
const python: SeedGuide = {
  file: 'Python',
  title: 'Python',
  order: 10,
  tags: ['python'],
  sections: [{ title: 'Cursos', links: [link('Curso de Python', 'https://exemplo.com/py')] }],
}
const seeds: SeedGuide[] = [treino, python]

describe('the guides of fontes/', () => {
  it('lists the guides by their order, and says what in fontes/ is not one', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('fontes/Python.md', guideText(python, { id: 'a' }))
    await fs.write('fontes/Treino.md', guideText(treino, { id: 'b' }))
    await fs.write('fontes/Uma nota.md', '# Só uma nota\n')
    await fs.write('fontes/sub/Outra.md', guideText(treino, { id: 'c' }))
    const shelf = await readGuides(fs)
    expect(shelf.guides.map((guide) => guide.guide.title)).toEqual(['Python', 'Treino'])
    expect(shelf.others).toEqual([{ path: 'fontes/Uma nota.md', reason: 'not-a-guide' }])
    expect(await readGuides(createMemoryVaultFS())).toEqual({ guides: [], others: [] })
    expect(await readGuide(fs, 'fontes/Nada.md')).toBeNull()
  })

  it('makes a guide named after its title, numbered when the name is taken', async () => {
    const fs = createMemoryVaultFS()
    const first = await createGuide(fs, { title: 'Go' }, { now: new Date(0) })
    const second = await createGuide(fs, { title: 'Go' }, { now: new Date(1) })
    expect(first).toBe('fontes/Go.md')
    expect(second).toBe('fontes/Go 2.md')
    expect((await readGuide(fs, first))?.guide.title).toBe('Go')
  })

  it('edits over the newest version of the file, and never over a link that is gone', async () => {
    const fs = createMemoryVaultFS()
    const path = await createGuide(fs, { title: 'Go' })
    let changedOnce = false
    // Another device writes the file between the read and the write: the edit is made again.
    const racing = withHooks(fs, {
      beforeWrite: async (at) => {
        if (changedOnce || at !== path) return
        changedOnce = true
        const { text } = await fs.readText(path)
        await fs.write(path, addLink(text, link('Outro', 'https://exemplo.com/outro'), null))
      },
    })
    const result = await editGuide(racing, path, (text) =>
      addLink(text, link('Tour of Go', 'https://go.dev/tour'), null),
    )
    expect(result.status).toBe('saved')
    const guide = await readGuide(fs, path)
    expect(guide?.guide.sections.flatMap((s) => s.links.map((l) => l.name))).toEqual([
      'Outro',
      'Tour of Go',
    ])
    expect(await editGuide(fs, 'fontes/Nada.md', (text) => text)).toEqual({ status: 'missing' })
    const before = await fs.readText(path)
    await expect(
      editGuide(fs, path, () => {
        throw new SourceEditError('gone')
      }),
    ).rejects.toBeInstanceOf(SourceEditError)
    expect((await fs.readText(path)).text).toBe(before.text)
  })

  it('adds the ready-made guides, never over a taken name, and remembers it did', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('fontes/treino.md', 'minha versão\n')
    expect(seededOf((await readSettingsFile(fs)).file)).toBe(false)
    const result = await seedGuides(fs, seeds, { now: new Date(0) })
    expect(result).toEqual({ created: ['fontes/Python.md'], skipped: ['Treino'] })
    expect((await fs.readText('fontes/treino.md')).text).toBe('minha versão\n')
    expect(seededOf((await readSettingsFile(fs)).file)).toBe(true)
    // Again: nothing is written over, not even the guides it made.
    const written = await fs.readText('fontes/Python.md')
    expect(await seedGuides(fs, seeds)).toEqual({ created: [], skipped: ['Treino', 'Python'] })
    expect((await fs.readText('fontes/Python.md')).text).toBe(written.text)
  })
})
