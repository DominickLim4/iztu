import { describe, expect, it } from 'vitest'
import { foldTerm, matchScore, relatedGuides } from './sources-match'

const guide = (title: string, tags: string[] = []) => ({ title, tags })

const GUIDES = [
  guide('Frontend', ['frontend', 'html', 'css']),
  guide('React', ['react', 'frontend']),
  guide('Next.js', ['next.js', 'nextjs']),
  guide('Bancos de dados', ['banco-de-dados', 'sql']),
  guide('C#', ['c#', '.net']),
]

describe('the guides a roadmap shows', () => {
  it('folds accents, case and punctuation, keeping the dots and signs of names', () => {
    expect(foldTerm('  Ciência de Dados_ e  APIs! ')).toBe('ciencia de dados e apis')
    expect(foldTerm('Next.js')).toBe('next.js')
    expect(foldTerm('C++ e C#.')).toBe('c++ e c#')
    expect(foldTerm('banco-de-dados')).toBe('banco de dados')
  })

  it('matches by whole words of the title, strongly, and by the category only weakly', () => {
    expect(matchScore(guide('React'), { title: 'React Native', tags: [] }).score).toBe(2)
    expect(matchScore(guide('Go'), { title: 'Google Cloud', tags: [] }).score).toBe(0)
    expect(matchScore(guide('Frontend'), { title: 'Vue', tags: [], category: 'Frontend' })).toEqual(
      { score: 1, weight: 'frontend'.length },
    )
    expect(matchScore(guide('SQL'), { title: 'Bancos', tags: ['sql'] }).score).toBe(2)
  })

  it('shows the most specific guides first, and the category’s only when none is specific', () => {
    const next = relatedGuides(GUIDES, { title: 'Next.js', tags: [], category: 'Frontend' })
    expect(next.map((each) => each.title)).toEqual(['Next.js'])
    const vue = relatedGuides(GUIDES, { title: 'Vue 3', tags: [], category: 'Frontend' })
    expect(vue.map((each) => each.title)).toEqual(['Frontend', 'React'])
    const db = relatedGuides(GUIDES, { title: 'Banco de dados relacional', tags: [] })
    expect(db.map((each) => each.title)).toEqual(['Bancos de dados'])
    expect(relatedGuides(GUIDES, { title: 'Culinária', tags: [] })).toEqual([])
    expect(relatedGuides(GUIDES, { title: 'React e Next.js', tags: [] }, 1)).toHaveLength(1)
  })
})
