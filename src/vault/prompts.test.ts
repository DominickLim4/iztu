import { describe, expect, it } from 'vitest'
import { questionsPrompt } from './prompts'
import { readPastedQuestions } from './questions'

function exampleOf(prompt: string): string {
  const marker = 'Exemplo de resposta (mostra o formato; o conteúdo é seu):\n\n'
  return prompt.slice(prompt.indexOf(marker) + marker.length)
}

describe('questionsPrompt', () => {
  it('asks for quiz blocks the paste reader takes, from the same names, without ids', () => {
    const prompt = questionsPrompt({ topic: 'Protocolos TCP e UDP', count: 12, kind: 'both' })
    expect(prompt).toContain('Protocolos TCP e UDP')
    expect(prompt).toContain('12 questões')
    expect(prompt).toContain('```quiz\n')
    expect(prompt).toContain('options: [Certo, Errado]')
    expect(prompt).not.toMatch(/^id:/mu)
    expect(prompt).not.toMatch(/\bIA\b|\bAI\b/u)
    const read = readPastedQuestions(exampleOf(prompt))
    if ('error' in read) throw new Error(read.error)
    expect(read.problems).toEqual([])
    expect(read.questions.length).toBeGreaterThanOrEqual(2)
  })

  it('asks for one kind when one is chosen, and keeps the count in range', () => {
    const choice = questionsPrompt({ topic: 'Heaps', count: 500, kind: 'choice' })
    expect(choice).toContain('40 questões')
    expect(choice).toContain('múltipla escolha')
    expect(choice).not.toContain('Certo, Errado')
    const tf = questionsPrompt({ topic: 'Heaps', count: 0, kind: 'truefalse', knows: 'árvores' })
    expect(tf).toContain('1 questão')
    expect(tf).toContain('certo ou errado')
    expect(tf).toContain('árvores')
  })
})
