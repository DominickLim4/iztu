import { useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { TooltipProvider } from '@/ui'
import type { GuideFile, SeedGuide } from '@/vault/sources'
import { guideText, parseSourceGuide, type GuideInput } from '@/vault/sources-format'
import type { Acervo } from './acervos'
import { sourceGroup } from './groups'
import type { SourceFilter } from './model'
import {
  AcervosDialog,
  GuideDialog,
  LinkDialog,
  type GuideChoice,
  type LinkChoice,
} from './screen/dialogs'
import { GuideScreen } from './screen/GuideScreen'
import { SourcesHome, type SourcesData } from './screen/SourcesHome'
import './sources.css'

// Fontes over guides the test hands in: the cards grouped by theme, the search and the filters
// (still grouped), a guide with its path, where to start and its links (each opening in another
// tab that cannot reach the app, with the icon of its kind and no seal), filters inside a guide
// that add up, the Acervos panel and its three states, the group chosen in the category dialog,
// and "Adicionar link" refusing an address that is not http or https.

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
})

function unmount(): void {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
}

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
const minhas = file('Minhas', { title: 'Minhas leituras', group: 'Cozinha' })
const react = file('React', {
  title: 'React',
  group: 'frontend',
  sections: [
    {
      title: 'Para aprender',
      links: [
        link('Docs', 'https://react.dev/learn', 'O tutorial oficial.', ['en', 'guia']),
        link('Curso BR', 'https://br.example.com/react', 'Do zero, em vídeo.', ['pt', 'vídeo']),
        link('Escola', 'https://escola.example.com/', 'Curso completo.', ['pt', 'pago', 'curso']),
      ],
    },
    {
      title: 'Para praticar',
      links: [
        link('Desafios', 'https://desafios.example.org/', 'Projetos guiados.', ['en', 'prática']),
        link('Canal', 'https://video.example.org/', 'Aulas curtas.', ['en', 'vídeo']),
      ],
    },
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
      onAcervos={() => undefined}
    />
  )
}

function guideScreen(guide: GuideFile, group: ReturnType<typeof sourceGroup> | null) {
  return (
    <GuideScreen
      headingRef={null}
      guide={guide}
      group={group}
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
    />
  )
}

describe('Fontes', () => {
  it('shows each guide as a card in its theme group: its name, what it is and how many links', async () => {
    mount(<Home data={{ status: 'ready', guides: [minhas, treino, react, python] }} />)
    await expect.element(page.getByRole('heading', { level: 1, name: 'Fontes' })).toBeVisible()
    await expect.element(page.getByText('4 categorias, 9 links')).toBeVisible()
    // Groups in their order (the ready-made Python by its file's name), "Outras" last.
    const groups = page.getByRole('heading', { level: 2 }).elements()
    expect(groups.map((heading) => heading.textContent)).toEqual([
      'Linguagens',
      'Frontend',
      'Outras',
    ])
    const outras = page.getByRole('region', { name: 'Outras' })
    expect(
      outras
        .getByRole('heading', { level: 3 })
        .elements()
        .map((heading) => heading.textContent),
    ).toEqual(['Minhas leituras', 'Treino de algoritmos'])
    await expect
      .element(page.getByRole('region', { name: 'Frontend' }))
      .toMatchTextContent(/1 categoria, 5 links/)
    // A group's title is drawn in its hue of the theme, and its cards' icons too.
    const frontend = page.getByRole('region', { name: 'Frontend' }).element()
    expect(frontend.getAttribute('data-hue')).toBe('purple')
    document.documentElement.style.setProperty('--purple', 'rgb(1, 2, 3)')
    expect(getComputedStyle(frontend.querySelector('h2') ?? frontend).color).toBe('rgb(1, 2, 3)')
    expect(getComputedStyle(frontend.querySelector('.src-card-icon') ?? frontend).color).toBe(
      'rgb(1, 2, 3)',
    )
    document.documentElement.style.removeProperty('--purple')
    await expect.element(page.getByRole('link', { name: 'Treino de algoritmos' })).toBeVisible()
    await expect.element(page.getByText('Onde praticar problemas.')).toBeVisible()
    await expect.element(page.getByText('3 links', { exact: true })).toBeVisible()
  })

  it('finds links by words and by marker, and says how many', async () => {
    mount(<Home data={{ status: 'ready', guides: [treino, python] }} />)
    await userEvent.fill(page.getByRole('searchbox', { name: 'Buscar nas fontes' }), 'português')
    await expect
      .element(page.getByRole('status').filter({ hasText: /encontrado/ }))
      .toHaveTextContent('1 link encontrado')
    await expect.element(page.getByRole('link', { name: /Treino BR/ })).toBeVisible()
    // The results stay grouped, category by category.
    await expect
      .element(page.getByRole('region', { name: 'Outras' }).getByRole('heading', { level: 3 }))
      .toMatchTextContent(/Treino de algoritmos/)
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

  it('the groups rise in once, by opacity and transform only, and never under reduced motion', async () => {
    const html = document.documentElement
    html.dataset['motion'] = 'full'
    const many = [treino, python, react, minhas]
    const moving = (selector: string) =>
      [...document.querySelectorAll<HTMLElement>(selector)].filter(
        (element) => element.getAnimations().length > 0,
      )
    mount(<Home data={{ status: 'ready', guides: many }} />)
    const groups = [...document.querySelectorAll<HTMLElement>('.src-group')]
    expect(groups).toHaveLength(3)
    const delays: number[] = []
    for (const group of groups) {
      const animations = group.getAnimations()
      expect(animations).toHaveLength(1)
      const effect = animations[0]?.effect as KeyframeEffect
      const moved = new Set(
        effect
          .getKeyframes()
          .flatMap((frame) =>
            Object.keys(frame).filter(
              (key) => !['offset', 'easing', 'composite', 'computedOffset'].includes(key),
            ),
          ),
      )
      expect([...moved].sort()).toEqual(['opacity', 'transform'])
      delays.push(Number(effect.getTiming().delay))
    }
    // One after another, a step apart, and never past the twelfth step.
    expect(delays).toEqual([...delays].sort((a, b) => a - b))
    expect(new Set(delays).size).toBe(3)
    expect(Math.max(...delays)).toBeLessThanOrEqual(12 * 36)
    // The cards inside a group move with it: no delay of their own.
    expect(document.querySelector('.src-card')?.getAnimations() ?? []).toHaveLength(0)
    // A search, still within the entrance, ends it: the results and the groups after it are there.
    const search = page.getByRole('searchbox', { name: 'Buscar nas fontes' })
    await userEvent.fill(search, 'curso')
    expect(moving('.src-group')).toEqual([])
    await userEvent.clear(search)
    expect(document.querySelectorAll('.src-group')).toHaveLength(3)
    expect(moving('.src-group')).toEqual([])

    // A guide: its sections rise in when it opens; a filter on and off never brings that back.
    unmount()
    mount(guideScreen(react, sourceGroup('frontend')))
    expect(moving('.src-guide-body > *').length).toBeGreaterThan(0)
    const video = page.getByRole('group', { name: 'Mostrar só' }).getByRole('button', {
      name: /^Vídeo/,
    })
    await userEvent.click(video)
    await userEvent.click(video)
    expect(moving('.src-guide-body > *')).toEqual([])

    // Nothing rises with the app's motion reduced, nor with Comemorações off.
    for (const [key, value] of [
      ['motion', 'reduce'],
      ['celebrations', 'off'],
    ] as const) {
      unmount()
      html.dataset[key] = value
      mount(<Home data={{ status: 'ready', guides: many }} />)
      expect(moving('.src-group')).toEqual([])
      unmount()
      mount(guideScreen(react, sourceGroup('frontend')))
      expect(moving('.src-guide-body > *')).toEqual([])
      html.removeAttribute(`data-${key}`)
      if (key === 'motion') html.dataset['motion'] = 'full'
    }
    delete html.dataset['motion']
  })

  it('offers the collections when there are no guides, and always in the header', async () => {
    let opened = 0
    mount(
      <SourcesHome
        headingRef={null}
        data={{ status: 'ready', guides: [] }}
        onRetry={() => undefined}
        query=""
        onQueryChange={() => undefined}
        filters={new Set()}
        onFiltersChange={() => undefined}
        hrefOf={() => '#'}
        onOpen={() => undefined}
        onAddLink={() => undefined}
        onNewGuide={() => undefined}
        onAcervos={() => {
          opened++
        }}
      />,
    )
    await expect.element(page.getByText('Nenhuma fonte ainda')).toBeVisible()
    // The guide points at Acervos; its step on the cards is left out, with no cards to point at.
    expect(document.querySelectorAll('[data-tour="sources-acervos"]')).toHaveLength(1)
    expect(document.querySelector('[data-tour="sources-guides"]')).toBeNull()
    const buttons = page.getByRole('button', { name: 'Acervos' })
    expect(buttons.elements()).toHaveLength(2)
    // In the empty page it is the main action.
    expect(buttons.elements()[1]?.getAttribute('data-variant')).toBe('primary')
    expect(document.querySelectorAll('[data-variant="primary"]')).toHaveLength(1)
    await userEvent.click(buttons.nth(1))
    expect(opened).toBe(1)
  })

  it('shows a guide: its path, where to start, then its links by section, each in a new tab', async () => {
    mount(guideScreen(treino, sourceGroup('fundamentos')))
    await expect
      .element(page.getByRole('heading', { level: 1, name: 'Treino de algoritmos' }))
      .toBeVisible()
    await expect
      .element(page.getByRole('navigation', { name: 'Caminho' }))
      .toHaveTextContent('Fontes›Fundamentos')
    await expect.element(page.getByText('3 links', { exact: true })).toBeVisible()
    // No seal with the site's first letter: the icon of the link's kind, in one tone.
    expect(document.querySelectorAll('.src-seal')).toHaveLength(0)
    expect(
      [...document.querySelectorAll('.src-kind')].map((icon) => icon.getAttribute('data-kind')),
    ).toEqual(['prática', 'curso', 'prática'])
    const tones = new Set(
      [...document.querySelectorAll('.src-kind')].map((icon) => getComputedStyle(icon).color),
    )
    expect(tones.size).toBe(1)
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

  it('filters inside a guide: markers with how many, added up, a search, and clearing', async () => {
    mount(guideScreen(react, sourceGroup('frontend')))
    const filters = page.getByRole('group', { name: 'Mostrar só' })
    expect(
      filters
        .getByRole('button')
        .elements()
        .map((button) => button.textContent),
    ).toEqual([
      'Gratuito4, 4 links',
      'Pago1, 1 link',
      'Português2, 2 links',
      'Inglês3, 3 links',
      'Curso1, 1 link',
      'Vídeo2, 2 links',
      'Prática1, 1 link',
      'Guia1, 1 link',
    ])
    const status = page.getByRole('status')
    await userEvent.click(filters.getByRole('button', { name: /^Vídeo/ }))
    await expect.element(status).toHaveTextContent('2 de 5 links')
    await userEvent.click(filters.getByRole('button', { name: /^Português/ }))
    await expect.element(status).toHaveTextContent('1 de 5 links')
    await expect.element(page.getByRole('link', { name: /^Curso BR/ })).toBeVisible()
    // "Para praticar" has nothing left: it goes away.
    expect(
      page
        .getByRole('heading', { level: 2 })
        .elements()
        .map((heading) => heading.firstChild?.textContent),
    ).toEqual(['Para aprender'])
    await userEvent.click(page.getByRole('button', { name: 'Limpar filtros' }))
    await expect.element(status).toHaveTextContent('')
    expect(page.getByRole('heading', { level: 2 }).elements()).toHaveLength(2)
    await userEvent.fill(page.getByRole('searchbox', { name: 'Buscar em React' }), 'projetos')
    await expect.element(status).toHaveTextContent('1 de 5 links')
    await expect.element(page.getByRole('link', { name: /^Desafios/ })).toBeVisible()
    await userEvent.fill(page.getByRole('searchbox', { name: 'Buscar em React' }), 'nada assim')
    await expect.element(status).toHaveTextContent('Nenhum link')
    await expect
      .element(page.getByText('Nenhum link nesta categoria com essa busca e esses filtros.'))
      .toBeVisible()
  })

  it('never strands a filter, and clearing by keyboard leaves the focus on the search', async () => {
    mount(guideScreen(react, sourceGroup('frontend')))
    const filters = page.getByRole('group', { name: 'Mostrar só' })
    const search = page.getByRole('searchbox', { name: 'Buscar em React' })
    // By keyboard: a filter on, then "Limpar filtros", which goes away; the focus is on the search.
    ;(filters.getByRole('button', { name: /^Vídeo/ }).element() as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByRole('status')).toHaveTextContent('2 de 5 links')
    ;(page.getByRole('button', { name: 'Limpar filtros' }).element() as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByRole('status')).toHaveTextContent('')
    expect(document.activeElement).toBe(search.element())

    // A filter on, then the category drops to two links, both videos (the rest deleted elsewhere):
    // the tools and the filter stay, though it no longer narrows anything, so it can be turned off.
    await userEvent.click(filters.getByRole('button', { name: /^Vídeo/ }))
    const small = file('React', {
      title: 'React',
      group: 'frontend',
      sections: [
        {
          title: 'Para aprender',
          links: [
            link('Curso BR', 'https://br.example.com/react', 'Em vídeo.', ['pt', 'vídeo']),
            link('Canal', 'https://video.example.org/', 'Aulas curtas.', ['en', 'vídeo']),
          ],
        },
      ],
    })
    // The same screen, read again with fewer links: what is filtered stays.
    flushSync(() => {
      root?.render(<TooltipProvider>{guideScreen(small, sourceGroup('frontend'))}</TooltipProvider>)
    })
    await expect.element(page.getByRole('status')).toHaveTextContent('2 de 2 links')
    await expect
      .element(filters.getByRole('button', { name: /^Vídeo/ }))
      .toHaveAttribute('aria-pressed', 'true')
    ;(page.getByRole('button', { name: 'Limpar filtros' }).element() as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
    // Nothing filtered and under four links: no tools; the focus goes to the heading.
    await expect.element(page.getByRole('search')).not.toBeInTheDocument()
    expect(page.getByRole('link', { name: /^Canal/ }).elements()).toHaveLength(1)
    expect(document.activeElement).toBe(
      page.getByRole('heading', { level: 1, name: 'React' }).element(),
    )
  })

  it('lists the collections: suggested by the opening, to add, partly there, or added', async () => {
    const seeds: SeedGuide[] = [
      {
        file: 'Python',
        title: 'Python',
        sections: [{ title: null, links: [link('A', 'https://a.example/', 'Um.', [])] }],
      },
      {
        file: 'React',
        title: 'React',
        sections: [{ title: null, links: [link('B', 'https://b.example/', 'Dois.', [])] }],
      },
    ]
    const acervo: Acervo = {
      id: 'desenvolvimento',
      name: 'Desenvolvimento de software',
      description: 'Uma coleção de teste para o painel de acervos.',
      suggestedFor: 'software',
      categories: () => Promise.resolve(seeds),
    }
    const added: string[] = []
    function Panel() {
      const [taken, setTaken] = useState<string[]>([])
      return (
        <AcervosDialog
          acervos={[acervo]}
          taken={taken}
          field="software"
          adding={null}
          onAdd={(chosen) => {
            added.push(chosen.id)
            setTaken((current) =>
              current.length === 0 ? ['fontes/python.md'] : [...current, 'fontes/React.md'],
            )
          }}
          onClose={() => undefined}
        />
      )
    }
    mount(<Panel />)
    const dialog = page.getByRole('dialog', { name: 'Acervos' })
    const item = dialog.getByRole('listitem', { name: 'Desenvolvimento de software' })
    await expect.element(item).toMatchTextContent(/Sugerido pela sua resposta na abertura/)
    await expect.element(item).toMatchTextContent(/2 categorias, 2 links/)
    await userEvent.click(item.getByRole('button', { name: 'Adicionar' }))
    await expect
      .element(item.getByRole('button', { name: 'Adicionar o que falta (1)' }))
      .toBeVisible()
    await expect.element(item).toMatchTextContent(/Falta 1 categoria/)
    await userEvent.click(item.getByRole('button', { name: 'Adicionar o que falta (1)' }))
    await expect.element(item.getByText('Adicionado')).toBeVisible()
    expect(item.getByRole('button').elements()).toHaveLength(0)
    expect(added).toEqual(['desenvolvimento', 'desenvolvimento'])
  })

  it('chooses the group of a category, starting from the one it is shown in', async () => {
    const chosen: GuideChoice[] = []
    const bare = file('Python', { title: 'Python' })
    mount(
      <GuideDialog
        initial={bare}
        onClose={() => undefined}
        onSubmit={async (choice) => {
          await Promise.resolve()
          chosen.push(choice)
        }}
      />,
    )
    const dialog = page.getByRole('dialog', { name: 'Editar categoria' })
    const group = dialog.getByRole('combobox', { name: 'Grupo' })
    // A ready-made category without a group shows the collection's.
    await expect.element(group).toHaveValue('linguagens')
    await userEvent.selectOptions(group, 'Backend')
    await userEvent.click(dialog.getByRole('button', { name: 'Salvar' }))
    await expect.poll(() => chosen.length).toBe(1)
    expect(chosen[0]?.group).toBe('backend')
  })

  it('sends the group only when another is chosen, and always for a new category', async () => {
    const chosen: GuideChoice[] = []
    const save = async (initial: GuideFile | null, change?: () => Promise<void>) => {
      unmount()
      mount(
        <GuideDialog
          initial={initial}
          onClose={() => undefined}
          onSubmit={async (choice) => {
            await Promise.resolve()
            chosen.push(choice)
          }}
        />,
      )
      const dialog = page.getByRole('dialog', {
        name: initial === null ? 'Nova categoria' : 'Editar categoria',
      })
      await userEvent.fill(dialog.getByRole('textbox', { name: 'Nome' }), 'Outro nome')
      await change?.()
      const before = chosen.length
      await userEvent.click(
        dialog.getByRole('button', { name: initial === null ? 'Criar' : 'Salvar' }),
      )
      await expect.poll(() => chosen.length).toBe(before + 1)
      return chosen[before]
    }
    const group = () => page.getByRole('combobox', { name: 'Grupo' })
    const has = (choice: GuideChoice | undefined) => choice !== undefined && 'group' in choice

    // Only the name changed: no group is sent, whatever the file says (one it does not know, one
    // the collection gives by the name, none).
    expect(has(await save(minhas))).toBe(false)
    expect(has(await save(file('Python', { title: 'Python' })))).toBe(false)
    expect(has(await save(file('Receitas', { title: 'Receitas' })))).toBe(false)
    // Chosen away and back: still the one it opened with.
    const back = await save(minhas, async () => {
      await userEvent.selectOptions(group(), 'Backend')
      await userEvent.selectOptions(group(), 'Outras')
    })
    expect(has(back)).toBe(false)
    // "Outras" on a category the collection groups by its name is a choice: sent as null.
    const others = await save(file('Python', { title: 'Python' }), async () => {
      await expect.element(group()).toHaveValue('linguagens')
      await userEvent.selectOptions(group(), 'Outras')
    })
    expect(has(others)).toBe(true)
    expect(others?.group).toBeNull()
    // A new category always says its group, even "Outras".
    const fresh = await save(null)
    expect(has(fresh)).toBe(true)
    expect(fresh?.group).toBeNull()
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
