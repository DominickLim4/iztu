import { describe, expect, it } from 'vitest'
import { guideLinks, guideText, parseSourceGuide, SOURCE_MARKERS } from '@/vault/sources-format'
import { relatedGuides } from '@/vault/sources-match'
import { ACERVO } from './acervo'

// The ready-made guides: each one reads back as written, every link is a plain https address with
// no tracking, the known markers only, and every roadmap the owner studies finds its guide.

describe('the ready-made guides', () => {
  it('read back as written, each with its own file and a few excellent links', () => {
    const files = new Set<string>()
    for (const seed of ACERVO) {
      expect(files.has(seed.file.toLowerCase()), seed.file).toBe(false)
      files.add(seed.file.toLowerCase())
      const guide = parseSourceGuide(guideText(seed, { id: 'ID' }), seed.file)
      expect(guide, seed.file).not.toBeNull()
      expect(guide?.problems, seed.file).toEqual([])
      expect(guide?.title).toBe(seed.title)
      expect(guide?.icon, seed.file).toBe(seed.icon)
      expect(guide?.start?.text.length ?? 0, seed.file).toBeGreaterThan(40)
      const links = guide === null ? [] : guideLinks(guide)
      const written = (seed.sections ?? []).flatMap((section) => section.links)
      expect(links.length, seed.file).toBe(written.length)
      expect(links.length, seed.file).toBeGreaterThanOrEqual(5)
      expect(links.length, seed.file).toBeLessThanOrEqual(12)
    }
  })

  it('links only https addresses, without tracking, each once in a guide', () => {
    for (const seed of ACERVO) {
      const urls = new Set<string>()
      for (const link of (seed.sections ?? []).flatMap((section) => section.links)) {
        const url = new URL(link.url)
        expect(url.protocol, link.url).toBe('https:')
        expect(link.url, link.url).not.toMatch(/[?&](utm_|aff=|ref=|eid=|trk=|sc_channel=)/u)
        expect(urls.has(link.url), `${seed.file}: ${link.url}`).toBe(false)
        urls.add(link.url)
        expect(link.about.length, link.name).toBeGreaterThan(15)
        for (const marker of link.markers) {
          expect(SOURCE_MARKERS as readonly string[], `${link.name}: ${marker}`).toContain(marker)
        }
        expect(
          link.markers.includes('pt') || link.markers.includes('en'),
          `${link.name} says its language`,
        ).toBe(true)
      }
    }
  })

  it('gives every roadmap of the owner its own guide first', () => {
    const guides = ACERVO.map((seed) => ({
      title: seed.title,
      tags: seed.tags ?? [],
      file: seed.file,
    }))
    const roadmaps: [title: string, category: string, first: string][] = [
      ['Pós Tech Full Stack Development (Full Stack)', 'Full Stack', 'Full Stack'],
      ['APIs: REST, gRPC e GraphQL', 'Backend', 'APIs'],
      ['Arquitetura Cloud', 'Cloud', 'Cloud'],
      ['Bancos de Dados', 'Backend', 'Bancos de dados'],
      ['Clean Architecture', 'Arquitetura', 'Arquitetura de software'],
      ['DevOps com Azure', 'DevOps', 'DevOps'],
      ['Docker e Containers', 'DevOps', 'Docker e Kubernetes'],
      ['Domain-Driven Design', 'Arquitetura', 'Domain-Driven Design'],
      ['FlutterFlow', 'Low Code', 'Low code e no code'],
      ['Low Code e No Code (OutSystems)', 'Low Code', 'Low code e no code'],
      ['Microfrontends', 'Frontend', 'Microfrontends'],
      ['Microsserviços', 'Arquitetura', 'Microsserviços'],
      ['Next.js', 'Frontend', 'Next.js'],
      ['Node.js e Express', 'Backend', 'Node.js e Express'],
      [
        'Qualidade de Software e Testes (unidade, TDD, contratos, Playwright, BDD, k6)',
        'Qualidade',
        'Testes e qualidade',
      ],
      ['React Native (Expo, Firebase, Redux Toolkit)', 'Mobile', 'React Native'],
      ['React', 'Frontend', 'React'],
      ['TypeScript', 'Linguagens', 'TypeScript'],
      ['UI e UX para Desenvolvedores (WCAG, design systems, Figma)', 'Frontend', 'UI e UX'],
    ]
    for (const [title, category, first] of roadmaps) {
      const found = relatedGuides(guides, { title, category, tags: [] })
      expect(found[0]?.file, title).toBe(first)
      expect(found.length, title).toBeLessThanOrEqual(4)
    }
  })
})
