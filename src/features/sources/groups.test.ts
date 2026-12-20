import { describe, expect, it } from 'vitest'
import { PAIRS } from '@/ui/contrast-pairs'
import type { GuideFile } from '@/vault/sources'
import { parseSourceGuide } from '@/vault/sources-format'
import { groupGuides, groupOf, groupToWrite, OTHERS_GROUP, SOURCE_GROUPS } from './groups'

// The theme groups of Fontes: a category's own `group` when it names one (by its word or by its
// name), else the group the ready-made collection gives it, found by its file's name when it read
// (nothing is written), else "Outras".

function file(path: string, head = ''): GuideFile {
  const text = `---\ntype: sources\n${head}---\n`
  const guide = parseSourceGuide(text, path.slice(path.lastIndexOf('/') + 1, -3))
  if (guide === null) throw new Error('not a guide')
  return { path, stat: { size: text.length, mtime: 1 }, guide }
}

describe('the groups', () => {
  it('are the eight of the plan, in order, each with a hue of the theme and never red', () => {
    expect(SOURCE_GROUPS.map((group) => [group.id, group.label])).toEqual([
      ['fundamentos', 'Fundamentos'],
      ['linguagens', 'Linguagens'],
      ['frontend', 'Frontend'],
      ['backend', 'Backend'],
      ['fullstack', 'Fullstack e mobile'],
      ['arquitetura', 'Arquitetura'],
      ['infra', 'Infra e DevOps'],
      ['carreira', 'Carreira'],
    ])
    for (const [index, group] of SOURCE_GROUPS.entries()) {
      expect(group.hue, group.id).not.toBe('red')
      // Neighbours on the page never share a colour.
      const next = SOURCE_GROUPS[index + 1]
      if (next !== undefined) expect(next.hue, `${group.id} and ${next.id}`).not.toBe(group.hue)
    }
  })

  it('draw their text only in pairs every theme, built-in or created, holds at AA', () => {
    // A group's title and the path's group name are its hue on the sheet; nothing else of a
    // group is text (its rule, its mark and the icons are decoration beside the words).
    for (const group of SOURCE_GROUPS) {
      for (const ground of ['sheet', 'surface']) {
        expect(
          PAIRS.some(([fg, bg, min]) => fg === group.hue && bg === ground && min >= 4.5),
          `${group.hue} on ${ground}`,
        ).toBe(true)
      }
    }
  })
})

describe('groupOf', () => {
  it('takes the group a category names, by its word or its name, in any case or accent', () => {
    expect(groupOf(file('fontes/A.md', 'group: frontend\n'))).toBe('frontend')
    expect(groupOf(file('fontes/A.md', 'group: FRONTEND\n'))).toBe('frontend')
    expect(groupOf(file('fontes/A.md', 'group: Infra e DevOps\n'))).toBe('infra')
    expect(groupOf(file('fontes/A.md', 'group: fullstack e móbile\n'))).toBe('fullstack')
  })

  it('puts a group it does not know in Outras, even on a file of the collection', () => {
    expect(groupOf(file('fontes/A.md', 'group: Cozinha\n'))).toBeNull()
    expect(groupOf(file('fontes/Python.md', 'group: Cozinha\n'))).toBeNull()
  })

  it('without a group, gives a file of the collection its group, by the file’s name', () => {
    expect(groupOf(file('fontes/Python.md'))).toBe('linguagens')
    expect(groupOf(file('fontes/python.md'))).toBe('linguagens')
    expect(groupOf(file('fontes/Microsserviços.md'))).toBe('arquitetura')
    expect(groupOf(file('fontes/Microsserviços.md'))).toBe('arquitetura')
    expect(groupOf(file('fontes/APIs.md'))).toBe('backend')
    expect(groupOf(file('fontes/Entrevistas e system design.md'))).toBe('carreira')
    // The group written wins over the collection's.
    expect(groupOf(file('fontes/Python.md', 'group: backend\n'))).toBe('backend')
    // Any other category without a group is in Outras.
    expect(groupOf(file('fontes/Minhas leituras.md'))).toBeNull()
  })
})

describe('groupGuides', () => {
  it('lists the groups that have categories, in order, with Outras last', () => {
    const guides = [
      file('fontes/Minha.md'),
      file('fontes/React.md'),
      file('fontes/Python.md'),
      file('fontes/Git e GitHub.md'),
      file('fontes/HTML e CSS.md'),
    ]
    expect(
      groupGuides(guides).map((entry) => [
        entry.group?.id ?? null,
        entry.guides.map((guide) => guide.path),
      ]),
    ).toEqual([
      ['fundamentos', ['fontes/Git e GitHub.md']],
      ['linguagens', ['fontes/Python.md']],
      ['frontend', ['fontes/React.md', 'fontes/HTML e CSS.md']],
      [null, ['fontes/Minha.md']],
    ])
    expect(groupGuides([])).toEqual([])
  })
})

describe('groupToWrite', () => {
  it('writes the group chosen, and "Outras" only where the name alone would group it', () => {
    expect(groupToWrite('backend', 'fontes/Python.md')).toBe('backend')
    expect(groupToWrite('backend', 'Receitas.md')).toBe('backend')
    // A file of the collection, or a new category named like one ("Cloud"): Outras is written.
    expect(groupToWrite(null, 'fontes/Python.md')).toBe(OTHERS_GROUP)
    expect(groupToWrite(null, 'Cloud.md')).toBe(OTHERS_GROUP)
    // Any other name is in Outras without a line.
    expect(groupToWrite(null, 'fontes/Receitas.md')).toBeNull()
    expect(groupToWrite(null, '')).toBeNull()
  })

  it('writes an Outras that reads back as Outras, on a file the collection groups', () => {
    const names: string[] = SOURCE_GROUPS.flatMap((group) => [group.id, group.label.toLowerCase()])
    expect(names).not.toContain(OTHERS_GROUP)
    expect(groupOf(file('fontes/Python.md'))).toBe('linguagens')
    expect(groupOf(file('fontes/Python.md', `group: ${OTHERS_GROUP}\n`))).toBeNull()
    expect(groupOf(file('fontes/Cloud.md', `group: ${OTHERS_GROUP}\n`))).toBeNull()
  })
})
