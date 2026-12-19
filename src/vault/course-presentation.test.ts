import { describe, expect, it } from 'vitest'
import { coursePresentation, lessonAlias } from './course-presentation'

/** A course body with everything an outline may hold around its items. */
const BODY = [
  'Apresentação do curso, com [[link solto]].', // 0
  '', // 1
  '<!-- nota: não mexer -->', // 2
  '- [[00-antes|Antes de tudo]]', // 3
  '', // 4
  '## Fundamentos', // 5
  '', // 6
  'Texto do módulo.', // 7
  '', // 8
  '- [[01-intro|Introdução]]', // 9
  '- [[02-heap]]', // 10
  '  explicação da aula 2', // 11
  '- [[03-pendente|Ainda não escrita]]', // 12
  '', // 13
  '## Prática', // 14
  '', // 15
  '```md', // 16
  '## Não é módulo', // 17
  '- [[nao-e-aula]]', // 18
  '```', // 19
  '', // 20
  '1. [[04-pratica|Prática]]', // 21
  '2. [[01-intro|Repetida]]', // 22
  '', // 23
].join('\n')

describe('coursePresentation', () => {
  it('reads the paragraph before the outline', () => {
    expect(coursePresentation(BODY)).toEqual({
      text: 'Apresentação do curso, com [[link solto]].',
      editable: false,
    })
    expect(coursePresentation('\nUma frase\nem duas linhas.\n\n## Um\n')).toEqual({
      text: 'Uma frase em duas linhas.',
      editable: true,
    })
    expect(coursePresentation('## Um\n- [[a]]\n')).toEqual({ text: '', editable: true })
    expect(coursePresentation('# Título\n\nTexto.\n\n## Um\n')).toEqual({
      text: 'Título Texto.',
      editable: false,
    })
  })
})

describe('lessonAlias', () => {
  it('keeps a title on one line, without the characters a link reserves', () => {
    expect(lessonAlias('  Heap [binário] | parte\n2 ')).toBe('Heap binário parte 2')
  })

  it('reads a body with CRLF line breaks and a byte order mark as one with LF', () => {
    expect(coursePresentation('\uFEFFUma frase.\r\n\r\n## Um\r\n- [[a]]\r\n')).toEqual({
      text: 'Uma frase.',
      editable: true,
    })
  })
})
