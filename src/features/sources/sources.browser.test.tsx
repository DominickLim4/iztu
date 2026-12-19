import { useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { TooltipProvider } from '@/ui'
import type { GuideFile } from '@/vault/sources'
import { guideText, parseSourceGuide, type GuideInput } from '@/vault/sources-format'
import type { SourceFilter } from './model'
import { LinkDialog, type LinkChoice } from './screen/dialogs'
import { GuideScreen } from './screen/GuideScreen'
import { SourcesHome, type SourcesData } from './screen/SourcesHome'
import './sources.css'

// Fontes over guides the test hands in: the cards, the search and the filters, a guide with where
// to start and its links (each opening in another tab that cannot reach the app), and "Adicionar
// link" refusing an address that is not http or https.

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
})

function mount(node: ReactNode): void {
  const host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => {
    root?.render(<TooltipProvider>{node}</TooltipProvider>)
  })
}

function file(name: string, input: GuideInput): GuideFile {
  const guide = parseSourceGuide(guideText(input, { id: name }), name)
  if (guide === null) throw new Error('not a guide')
  return { path: `fontes/${name}.md`, stat: { size: 1, mtime: 1 }, guide }
}

const link = (name: string, url: string, about: string, markers: string[]) => ({
  name,
  url,
  about,
  markers,
})

const treino = file('Treino', {
  title: 'Treino de algoritmos',
  about: 'Onde praticar problemas.',
  icon: 'dumbbell',
  start: { title: 'Por onde começar', text: 'Comece pelos fáceis.\nUm por dia.' },
  sections: [
    {
      title: 'Plataformas',
      links: [
        link('Juiz Online', 'https://juiz.example.org/', 'Problemas com correção.', ['prática']),
        link('Curso Pago', 'https://curso.example.com/x', 'Um curso completo.', ['pago', 'curso']),
      ],
    },
    {
      title: 'Em português',
      links: [link('Treino BR', 'https://br.example.net/', 'Em português.', ['pt', 'prática'])],
    },
  ],
})
const python = file('Python', {
  title: 'Python',
  about: 'A linguagem.',
  sections: [
    { title: null, links: [link('Tutorial', 'https://py.example.org/', 'O básico.', ['en'])] },
  ],
})

function Home({ data }: { data: SourcesData }) {
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<ReadonlySet<SourceFilter>>(new Set())
  return (
    <SourcesHome
      headingRef={null}
      data={data}
      onRetry={() => undefined}
      query={query}
      onQueryChange={setQuery}
      filters={filters}
      onFiltersChange={setFilters}
      hrefOf={(guide) => `#/fontes/${guide.path}`}
      onOpen={(_guide, event) => {
        event.preventDefault()
      }}
      onAddLink={() => undefined}
      onNewGuide={() => undefined}
      onSeed={() => undefined}
      seeding={false}
    />
  )
}

describe('Fontes', () => {
  it('shows each guide as a card: its name, what it is and how many links', async () => {
    mount(<Home data={{ status: 'ready', guides: [treino, python] }} />)
    await expect.element(page.getByRole('heading', { level: 1, name: 'Fontes' })).toBeVisible()
    await expect.element(page.getByText('2 categorias, 4 links')).toBeVisible()
    const cards = page.getByRole('heading', { level: 2 }).elements()
    expect(cards.map((heading) => heading.textContent)).toEqual(['Treino de algoritmos', 'Python'])
    await expect.element(page.getByRole('link', { name: 'Treino de algoritmos' })).toBeVisible()
    await expect.element(page.getByText('Onde praticar problemas.')).toBeVisible()
    await expect.element(page.getByText('3 links')).toBeVisible()
  })

  it('finds links by words and by marker, and says how many', async () => {
    mount(<Home data={{ status: 'ready', guides: [treino, python] }} />)
    await userEvent.fill(page.getByRole('searchbox', { name: 'Buscar nas fontes' }), 'português')
    await expect
      .element(page.getByRole('status').filter({ hasText: /encontrado/ }))
      .toHaveTextContent('1 link encontrado')
    await expect.element(page.getByRole('link', { name: /Treino BR/ })).toBeVisible()
    await userEvent.clear(page.getByRole('searchbox', { name: 'Buscar nas fontes' }))
    await userEvent.click(page.getByRole('button', { name: 'Pago' }))
    await expect
      .element(page.getByRole('button', { name: 'Pago' }))
      .toHaveAttribute('aria-pressed', 'true')
    await expect.element(page.getByRole('link', { name: /Curso Pago/ })).toBeVisible()
    expect(page.getByRole('link', { name: /Juiz Online/ }).elements()).toHaveLength(0)
    // "Gratuito" and "Pago" exclude each other.
    await userEvent.click(page.getByRole('button', { name: 'Gratuito' }))
    await expect
      .element(page.getByRole('button', { name: 'Pago' }))
      .toHaveAttribute('aria-pressed', 'false')
    await expect.element(page.getByRole('link', { name: /Juiz Online/ })).toBeVisible()
  })

  it('offers the ready-made guides when there are none', async () => {
    mount(<Home data={{ status: 'ready', guides: [] }} />)
    await expect.element(page.getByText('Nenhuma fonte ainda')).toBeVisible()
    await expect
      .element(page.getByRole('button', { name: 'Adicionar o acervo pronto' }))
      .toBeVisible()
  })

  it('shows a guide: where to start, then its links by section, each in a new tab', async () => {
    mount(
      <GuideScreen
        headingRef={null}
        guide={treino}
        canMove
        homeHref="#/fontes"
        onHome={() => undefined}
        onAddLink={() => undefined}
        onEditGuide={() => undefined}
        onOpenFile={() => undefined}
        onTrash={() => undefined}
        onEditLink={() => undefined}
        onMoveLink={() => undefined}
        onMoveToGuide={() => undefined}
        onRemoveLink={() => undefined}
      />,
    )
    await expect
      .element(page.getByRole('heading', { level: 1, name: 'Treino de algoritmos' }))
      .toBeVisible()
    await expect
      .element(page.getByRole('region', { name: 'Por onde começar' }))
      .toHaveTextContent('Por onde começarComece pelos fáceis.Um por dia.')
    const sections = page.getByRole('heading', { level: 2 }).elements()
    expect(sections.map((heading) => heading.firstChild?.textContent)).toEqual([
      'Por onde começar',
      'Plataformas',
      'Em português',
    ])
    const out = page.getByRole('link', { name: /Juiz Online/ }).element() as HTMLAnchorElement
    expect(out.getAttribute('href')).toBe('https://juiz.example.org/')
    expect(out.target).toBe('_blank')
    expect(out.rel).toBe('noopener noreferrer')
    expect(out.textContent).toContain('abre juiz.example.org numa nova aba')
    await expect.element(page.getByText('Pago', { exact: true })).toBeVisible()
  })

  it('adds a link only with a name and an http or https address', async () => {
    const chosen: LinkChoice[] = []
    let closed = false
    mount(
      <LinkDialog
        guides={[treino, python]}
        initial={{ guide: null, section: null }}
        onClose={() => {
          closed = true
        }}
        onSubmit={async (choice) => {
          await Promise.resolve()
          chosen.push(choice)
        }}
      />,
    )
    const dialog = page.getByRole('dialog', { name: 'Adicionar link' })
    await userEvent.fill(dialog.getByRole('textbox', { name: 'Endereço' }), 'javascript:alert(1)')
    await userEvent.fill(dialog.getByRole('textbox', { name: 'Nome' }), 'Perigo')
    await userEvent.click(dialog.getByRole('button', { name: 'Adicionar' }))
    await expect
      .element(dialog.getByText('Use um endereço que comece com https:// ou http://.'))
      .toBeVisible()
    expect(chosen).toEqual([])
    await userEvent.fill(
      dialog.getByRole('textbox', { name: 'Endereço' }),
      'https://novo.example.org/',
    )
    await userEvent.click(dialog.getByRole('button', { name: 'Prática' }))
    await userEvent.selectOptions(dialog.getByRole('combobox', { name: 'Categoria' }), 'Python')
    await userEvent.click(dialog.getByRole('button', { name: 'Adicionar' }))
    await expect.poll(() => closed).toBe(true)
    expect(chosen.map((each) => [each.guide.path, each.section, each.link])).toEqual([
      [
        'fontes/Python.md',
        null,
        { name: 'Perigo', url: 'https://novo.example.org/', about: '', markers: ['prática'] },
      ],
    ])
  })
})
