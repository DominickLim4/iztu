import type { JSONContent } from '@tiptap/core'
import { describe, expect, it } from 'vitest'
import { extractWikiLinks } from '@/vault'
import { parseMarkdown, serializeMarkdown } from './codec'

// A link with an alias, as "Ligar a uma nota…" and "Criar nota" write it: the words stay as they
// were typed and the link points to another note, '[[Animais|patinho]]' (Obsidian's form). The
// codec must read and write it back unchanged, and the vault's own reader (the index, backlinks,
// renames) must read the same target and alias from what the codec wrote.

const roundTrip = (markdown: string) => serializeMarkdown(parseMarkdown(markdown))

function link(target: string, alias: string | null, marks?: JSONContent['marks']): JSONContent {
  return {
    type: 'wikiLink',
    attrs: { target, heading: null, alias, embed: false },
    ...(marks === undefined ? {} : { marks }),
  }
}

function paragraph(...content: JSONContent[]): JSONContent {
  return { type: 'paragraph', content }
}

describe('a link with an alias', () => {
  it('reads [[Animais|patinho]] as a link to Animais that shows patinho, and writes it back', () => {
    const body = 'O [[Animais|patinho]] nada.\n'
    expect(parseMarkdown(body).content?.[0]?.content?.[1]).toEqual(link('Animais', 'patinho'))
    expect(roundTrip(body)).toBe(body)
  })

  it('writes the node the editor makes as the alias form the vault reads', () => {
    const body = serializeMarkdown({
      type: 'doc',
      content: [
        paragraph({ type: 'text', text: 'O ' }, link('Animais', 'patinho'), {
          type: 'text',
          text: ' nada.',
        }),
      ],
    })
    expect(body).toBe('O [[Animais|patinho]] nada.\n')
    expect(extractWikiLinks(body)).toMatchObject([{ target: 'Animais', alias: 'patinho' }])
  })

  it('keeps the formatting that covered the words, around the link', () => {
    const body = serializeMarkdown({
      type: 'doc',
      content: [paragraph(link('Animais', 'patinho', [{ type: 'bold' }]))],
    })
    expect(body).toBe('**[[Animais|patinho]]**\n')
    expect(parseMarkdown(body).content?.[0]?.content?.[0]).toEqual(
      link('Animais', 'patinho', [{ type: 'bold' }]),
    )
  })

  it('keeps words a file name cannot hold: [[Aula 1|Aula #1]]', () => {
    const body = 'Ver [[Aula 1|Aula #1]] e [[pasta/Árvore|árvore]].\n'
    expect(roundTrip(body)).toBe(body)
    expect(extractWikiLinks(body)).toMatchObject([
      { target: 'Aula 1', alias: 'Aula #1' },
      { target: 'pasta/Árvore', alias: 'árvore' },
    ])
  })

  it('escapes the bar inside a table cell, and the vault reads the same alias', () => {
    const body = serializeMarkdown({
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [paragraph({ type: 'text', text: 'Bicho' })] },
              ],
            },
            {
              type: 'tableRow',
              content: [{ type: 'tableCell', content: [paragraph(link('Animais', 'patinho'))] }],
            },
          ],
        },
      ],
    })
    expect(body).toContain('[[Animais\\|patinho]]')
    expect(roundTrip(body)).toBe(body)
    expect(extractWikiLinks(body)).toMatchObject([{ target: 'Animais', alias: 'patinho' }])
  })
})
