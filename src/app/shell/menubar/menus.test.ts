import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getModules, loadModuleMenu, type ModuleMenu } from '@/kernel'
import { startModules } from '@/app/modules'
// The app with Cursos' area as it was (its code stays until it is removed for good): its menu
// is the bar's example of a module's menu read in the background.
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { probeModule, type ProbeLocation } from '@/app/testing/probe-module'
import type { MenuBarEntry, MenuBarItem, MenuBarMenu } from '@/ui/MenuBar'
import type { IndexedProblem } from '@/vault'
import { parseHash, routeHref, type Route } from '@/app/router'
import { MENU_CAP, NO_MENU_DATA, areasTouched, notesSummary, type MenuData } from './data'
import { defaultNavLayout, hideArea, navLayoutOf } from '@/app/shell/nav-model'
import { FEW_COURSES, type CourseSummary } from '@/features/courses/menu'
import type { DeckFolderSummary } from '@/features/decks/menu'
import { problemsSummary } from '@/features/problems/menu'
import { buildMenus, type MenuContext } from './menus'

// The app as it starts: its modules installed (Leituras is one, and an area of the bar).
let stopModules: () => void = () => undefined
beforeEach(() => {
  stopModules = startModules(APP_MODULES)
})
afterEach(() => {
  stopModules()
})

function context(route: Route = { name: 'home' }) {
  const went: Route[] = []
  const revealed: string[] = []
  let daily = 0
  const ctx: MenuContext = {
    route,
    today: '2026-12-02',
    counts: { tasks: 3, review: 0 },
    go: (next) => went.push(next),
    openDaily: () => {
      daily++
    },
    revealFolder: (path) => revealed.push(path),
    icons: {
      home: null,
      tasks: null,
      review: null,
      notes: null,
      courses: null,
      tracks: null,
      decks: null,
      readings: null,
      problems: null,
      questions: null,
      blog: null,
      settings: null,
    },
  }
  return { ctx, went, revealed, daily: () => daily }
}

function menu(menus: MenuBarMenu[], id: string): MenuBarMenu {
  const found = menus.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`no menu ${id}`)
  return found
}

const items = (entries: readonly MenuBarEntry[]): MenuBarItem[] =>
  entries.filter((entry): entry is MenuBarItem => entry.kind === 'item')

function item(entries: readonly MenuBarEntry[], label: string): MenuBarItem {
  const found = items(entries).find((candidate) => candidate.label === label)
  if (found === undefined) {
    throw new Error(
      `no item ${label} in ${items(entries)
        .map((entry) => entry.label)
        .join(', ')}`,
    )
  }
  return found
}

function course(dir: string, title: string, category?: string[], done = 0): CourseSummary {
  const summary: CourseSummary = {
    dir,
    title,
    done,
    total: 2,
    next: done < 2 ? { title: 'Aula 1', target: '01', path: `${dir}/01.md` } : null,
    lessons: [
      { title: 'Aula 1', target: '01', path: `${dir}/01.md`, done: done > 0 },
      { title: 'Aula 2', target: '02', path: null, done: false },
    ],
    lessonCount: 2,
  }
  if (category !== undefined) summary.category = category
  return summary
}

const data = (patch: Partial<MenuData>): MenuData => ({ ...NO_MENU_DATA, ...patch })

describe('menu bar: folded groups', () => {
  function folding(route: Route, folded: string[]) {
    const { ctx, went } = context(route)
    const asked: [string, boolean][] = []
    ctx.folded = new Set(folded)
    ctx.fold = (group, next) => asked.push([group, next])
    ctx.areaActions = { hide: () => undefined, organize: () => undefined }
    return { ctx, went, asked }
  }

  it('shows a folded group as one item, a menu and no place, where its areas were', () => {
    const { ctx } = folding({ name: 'home' }, ['library'])
    const menus = buildMenus(NO_MENU_DATA, ctx)
    expect(menus.map((entry) => entry.label)).toEqual([
      'Início',
      'Tarefas',
      'Revisão',
      'Biblioteca',
      'Problemas',
      'Questões',
      'Entrevistas',
      'Blog',
    ])
    const library = menu(menus, 'group:library')
    expect(library.onActivate).toBeUndefined()
    expect(library.groupStart).toBe(true)
    expect(library.holdsCurrent).toBe(false)
  })

  it('lists the group’s areas as places with their own menus, then the way back to the bar', () => {
    const { ctx, went, asked } = folding({ name: 'home' }, ['library'])
    const entries = menu(buildMenus(NO_MENU_DATA, ctx), 'group:library').entries()
    expect(entries.map((entry) => (entry.kind === 'separator' ? '—' : entry.label))).toEqual([
      'Notas',
      'Cursos',
      'Roadmaps',
      'Flashcards',
      'Leituras',
      'Grafo',
      'Quadros',
      '—',
      'Mostrar Biblioteca na barra',
    ])
    const courses = item(entries, 'Cursos')
    expect(courses.children).toBeTypeOf('function')
    courses.onActivate?.()
    expect(went.map(routeHref)).toEqual(['#/courses'])
    item(entries, 'Mostrar Biblioteca na barra').onActivate?.()
    expect(asked).toEqual([['library', false]])
  })

  it('carries the sum of its areas’ counts, said area by area', () => {
    const { ctx } = folding({ name: 'home' }, ['today'])
    ctx.counts = { tasks: 3, review: 2 }
    const today = menu(buildMenus(NO_MENU_DATA, ctx), 'group:today')
    expect(today.meta).toBe('5')
    expect(today.name).toBe(
      'Hoje, Tarefas, 3 tarefas para hoje; Revisão, 2 revisões para hoje; você está em Início',
    )
  })

  it('is lit when the area on screen is in it, and says so; without counts, no number', () => {
    const { ctx } = folding(parseHash('#/courses/x'), ['library'])
    const library = menu(buildMenus(NO_MENU_DATA, ctx), 'group:library')
    expect(library.holdsCurrent).toBe(true)
    expect(library.current).toBeUndefined()
    expect(library.meta).toBeUndefined()
    expect(library.name).toBe('Biblioteca, você está em Cursos')
  })

  it('offers to fold an area’s group on its right click, and to unfold it on the group’s', () => {
    const { ctx, asked } = folding({ name: 'home' }, ['practice'])
    const menus = buildMenus(NO_MENU_DATA, ctx)
    const courses = menu(menus, 'courses').context ?? []
    expect(courses.map((entry) => entry.label)).toEqual([
      'Ocultar Cursos',
      'Recolher o grupo Biblioteca',
      'Organizar áreas…',
    ])
    courses.find((entry) => entry.id === 'fold')?.onSelect()
    const practice = menu(menus, 'group:practice').context ?? []
    expect(practice.map((entry) => entry.label)).toEqual([
      'Mostrar Prática na barra',
      'Organizar áreas…',
    ])
    practice.find((entry) => entry.id === 'unfold')?.onSelect()
    expect(asked).toEqual([
      ['library', true],
      ['practice', false],
    ])
  })

  it('ignores a folded id that is no group of the layout', () => {
    const { ctx } = folding({ name: 'home' }, ['nothing'])
    expect(buildMenus(NO_MENU_DATA, ctx).some((entry) => entry.id.startsWith('group:'))).toBe(false)
  })
})

describe('menu bar: the top items', () => {
  it('lists the destinations in the groups’ order; Configurações is not in the bar', () => {
    const { ctx, went } = context(parseHash('#/courses/x'))
    const menus = buildMenus(NO_MENU_DATA, ctx)
    expect(menus.map((entry) => entry.label)).toEqual([
      'Início',
      'Tarefas',
      'Revisão',
      'Notas',
      'Cursos',
      'Roadmaps',
      'Flashcards',
      'Leituras',
      'Grafo',
      'Quadros',
      'Problemas',
      'Questões',
      'Entrevistas',
      'Blog',
    ])
    expect(menus.filter((entry) => entry.groupStart === true).map((entry) => entry.id)).toEqual([
      'notes',
      'problems',
      'blog',
    ])
    expect(menu(menus, 'courses').current).toBe(true)
    // The gear in the top bar's corner leads there (Shell).
    expect(menus.some((entry) => entry.id === 'settings' || entry.end === true)).toBe(false)
    // Tarefas carries today's count as the sidebar does; a zero count shows nothing.
    expect(menu(menus, 'tasks').meta).toBe('3')
    expect(menu(menus, 'tasks').name).toBe('Tarefas, 3 tarefas para hoje')
    expect(menu(menus, 'review').meta).toBeUndefined()
    menu(menus, 'courses').onActivate?.()
    menu(menus, 'decks').onActivate?.()
    expect(went.map(routeHref)).toEqual(['#/courses', '#/flashcards'])
  })

  it('follows the layout the person chose: its order and groups, hidden areas left out', () => {
    const { ctx } = context()
    const layout = navLayoutOf([
      { group: 'today' },
      { area: 'home' },
      { area: 'review' },
      { group: 'practice' },
      { area: 'problems' },
      { area: 'courses' },
      { group: 'library' },
      { area: 'notes' },
      { area: 'decks', hidden: true },
      { area: 'tasks', hidden: true },
      { group: 'writing' },
      { area: 'blog', hidden: true },
    ])
    const menus = buildMenus(NO_MENU_DATA, { ...ctx, layout })
    expect(menus.map((entry) => entry.id)).toEqual([
      'home',
      'review',
      'problems',
      'courses',
      // Not in the saved list: they join the end of their own group (Prática), shown.
      'questions',
      'interview',
      'notes',
      'tracks',
      'readings',
      'graph',
      'boards',
    ])
    expect(menus.filter((entry) => entry.groupStart === true).map((entry) => entry.id)).toEqual([
      'problems',
      'notes',
    ])
  })

  it('offers on a right click to hide an area and to organize them all; Início only organizes', () => {
    const hid: string[] = []
    let organized = 0
    const { ctx } = context()
    const menus = buildMenus(NO_MENU_DATA, {
      ...ctx,
      areaActions: {
        hide: (name) => hid.push(name),
        organize: () => {
          organized++
        },
      },
    })
    const courses = menu(menus, 'courses').context ?? []
    expect(courses.map((entry) => entry.label)).toEqual(['Ocultar Cursos', 'Organizar áreas…'])
    courses[0]?.onSelect()
    courses[1]?.onSelect()
    expect(hid).toEqual(['courses'])
    expect(organized).toBe(1)
    expect((menu(menus, 'home').context ?? []).map((entry) => entry.label)).toEqual([
      'Organizar áreas…',
    ])
    expect(menu(buildMenus(NO_MENU_DATA, ctx), 'courses').context).toBeUndefined()
  })

  it('leaves "Nota de hoje" out of Início while Notas is hidden', () => {
    const { ctx } = context()
    const layout = navLayoutOf(hideArea(defaultNavLayout(), 'notes'))
    const labels = items(menu(buildMenus(NO_MENU_DATA, { ...ctx, layout }), 'home').entries()).map(
      (entry) => entry.label,
    )
    expect(labels).toEqual(['Início', 'Perfil'])
  })

  it('says it is reading while an area has not been read yet', async () => {
    const { ctx } = context()
    const menus = buildMenus(NO_MENU_DATA, ctx)
    for (const id of ['notes']) {
      expect(
        items(menu(menus, id).entries()).map((entry) => [entry.label, entry.disabled]),
      ).toEqual([['Lendo…', true]])
    }
    // Cursos, a module: one item to its list until its menu's code arrives, then "Lendo…" until
    // the courses are read.
    expect(
      items(menu(menus, 'courses').entries()).map((entry) => [entry.label, entry.disabled]),
    ).toEqual([['Cursos', undefined]])
    const arrived = buildMenus(NO_MENU_DATA, { ...ctx, moduleMenus: await moduleMenus('courses') })
    expect(
      items(menu(arrived, 'courses').entries()).map((entry) => [entry.label, entry.disabled]),
    ).toEqual([['Lendo…', true]])
    // Flashcards, the same: its name, then "Lendo…" until the packs are read, then what they are.
    const shown = (menus: MenuBarMenu[]) =>
      items(menu(menus, 'decks').entries()).map((entry) => [entry.id, entry.label, entry.disabled])
    expect(shown(menus)).toEqual([['decks', 'Flashcards', undefined]])
    const decks = await moduleMenus('decks')
    expect(shown(buildMenus(NO_MENU_DATA, { ...ctx, moduleMenus: decks }))).toEqual([
      ['decks-loading', 'Lendo…', true],
    ])
    const none: DeckFolderSummary = {
      name: '',
      path: 'flashcards',
      decks: 0,
      children: [],
      packs: [],
    }
    expect(
      shown(
        buildMenus(NO_MENU_DATA, {
          ...ctx,
          moduleMenus: decks,
          moduleMenuData: new Map([['decks', none]]),
        }),
      ),
    ).toEqual([['decks-none', 'Nenhum pacote ainda', true]])
  })
})

/** The menus of these modules, as the bar has them once their code arrived. */
async function moduleMenus(
  ...ids: string[]
): Promise<ReadonlyMap<string, ModuleMenu<unknown, unknown>>> {
  const loaded = new Map<string, ModuleMenu<unknown, unknown>>()
  for (const id of ids) {
    const definition = getModules().byId(id)
    if (definition === undefined) throw new Error(`no module ${id}`)
    loaded.set(id, await loadModuleMenu(definition))
  }
  return loaded
}

describe('menu bar: Leituras', () => {
  it('leads to the reading queue, the current place while it is shown', async () => {
    const queueRoute: Route = { name: 'module', module: 'readings', path: [], query: '' }
    const { ctx, went } = context(queueRoute)
    const menus = buildMenus(NO_MENU_DATA, { ...ctx, moduleMenus: await moduleMenus('readings') })
    expect(menu(menus, 'readings').current).toBe(true)
    const entries = menu(menus, 'readings').entries()
    expect(entries.map((entry) => [entry.kind, entry.id])).toEqual([['item', 'readings']])
    const queue = item(entries, 'Fila de leitura')
    expect(queue.current).toBe(true)
    queue.onActivate?.()
    expect(went).toEqual([queueRoute])
    // At a reading, the queue is still where the person is; its item is not the place on screen.
    const atReading = context({ ...queueRoute, path: ['reading', 'Redes.md'] })
    const there = buildMenus(NO_MENU_DATA, {
      ...atReading.ctx,
      moduleMenus: await moduleMenus('readings'),
    })
    expect(menu(there, 'readings').current).toBe(true)
    expect(item(menu(there, 'readings').entries(), 'Fila de leitura').current).toBe(false)
  })

  it('has one item to the queue until its menu arrives', () => {
    const { ctx, went } = context()
    const only = items(menu(buildMenus(NO_MENU_DATA, ctx), 'readings').entries())
    expect(only.map((entry) => entry.label)).toEqual(['Leituras'])
    only[0]?.onActivate?.()
    expect(went).toEqual([{ name: 'module', module: 'readings', path: [], query: '' }])
  })
})

/** The menus of every installed module that has one, as the bar has them once they arrived. */
async function installedMenus(): Promise<ReadonlyMap<string, ModuleMenu<unknown, unknown>>> {
  const ids = getModules()
    .modules.filter((definition) => definition.menu !== undefined)
    .map((definition) => definition.id)
  return moduleMenus(...ids)
}

describe('menu bar: Questões', () => {
  it('leads to the bank, the current place while the bank or a topic is shown', async () => {
    const { ctx, went } = context(parseHash('#/questions'))
    const menus = buildMenus(NO_MENU_DATA, { ...ctx, moduleMenus: await installedMenus() })
    expect(menu(menus, 'questions').current).toBe(true)
    const entries = menu(menus, 'questions').entries()
    expect(entries.map((entry) => [entry.kind, entry.id])).toEqual([['item', 'questions']])
    const bank = item(entries, 'Todos os temas')
    expect(bank.current).toBe(true)
    bank.onActivate?.()
    expect(went.map(routeHref)).toEqual(['#/questions'])
    // In a topic, Questões is still where the person is; the bank's item is not the place.
    const atTopic = context(parseHash('#/questions/tema/questions/Redes.md'))
    const there = buildMenus(NO_MENU_DATA, { ...atTopic.ctx, moduleMenus: await installedMenus() })
    expect(menu(there, 'questions').current).toBe(true)
    expect(item(menu(there, 'questions').entries(), 'Todos os temas').current).toBe(false)
  })
})

/** What the blog's menu lists: its labels with their counts, and its latest published posts. */
interface BlogFacts {
  labels: { label: string; count: number }[]
  recent: { path: string; title: string }[]
}

/** The bar on `hash`, its blog's facts read (or, with null, not yet). */
async function blogMenu(hash: string, facts: BlogFacts | null) {
  const { ctx, went } = context(parseHash(hash))
  const menus = buildMenus(NO_MENU_DATA, {
    ...ctx,
    moduleMenus: await installedMenus(),
    ...(facts === null ? {} : { moduleMenuData: new Map([['blog', facts]]) }),
  })
  return { blog: menu(menus, 'blog'), went }
}

const shape = (entries: readonly MenuBarEntry[]) =>
  entries.map((entry) => [entry.kind, entry.id, entry.kind === 'separator' ? '' : entry.label])

describe('menu bar: Blog', () => {
  it('says it is reading until the blog’s facts arrive', async () => {
    const { blog } = await blogMenu('#/', null)
    expect(blog.label).toBe('Blog')
    expect(blog.current).toBe(false)
    const entries = blog.entries()
    expect(shape(entries)).toEqual([['item', 'blog-loading', 'Lendo…']])
    expect(items(entries)[0]?.disabled).toBe(true)
  })

  it('says when there is no label and no published post yet', async () => {
    const { blog, went } = await blogMenu('#/blog', { labels: [], recent: [] })
    expect(blog.current).toBe(true)
    const entries = blog.entries()
    expect(shape(entries)).toEqual([
      ['item', 'blog-labels', 'Marcadores'],
      ['separator', 'blog-sep', ''],
      ['heading', 'blog-recent', 'Recentes'],
      ['item', 'blog-none', 'Nenhum post publicado ainda'],
    ])
    const labels = item(entries, 'Marcadores')
    // A submenu, never the place on screen itself, though it leads to the blog's home.
    expect(labels.current).toBe(false)
    expect(shape(labels.children?.() ?? [])).toEqual([
      ['item', 'blog-labels-none', 'Nenhum marcador ainda'],
    ])
    expect(item(entries, 'Nenhum post publicado ainda').disabled).toBe(true)
    labels.onActivate?.()
    expect(went.map(routeHref)).toEqual(['#/blog'])
  })

  it('lists the labels with their counts, cut with "Ver todos", and the latest posts', async () => {
    const labels = Array.from({ length: MENU_CAP + 1 }, (_, n) => ({
      label: `marcador ${String(n + 1).padStart(2, '0')}`,
      count: n + 1,
    }))
    const { blog, went } = await blogMenu('#/blog/post/Rebase%20sem%20medo.md', {
      labels,
      recent: [
        { path: 'blog/Rebase sem medo.md', title: 'Rebase sem medo' },
        { path: 'blog/Antigos/2025-01-01.md', title: 'Um post antigo' },
      ],
    })
    // A post is the blog's place too.
    expect(blog.current).toBe(true)
    const entries = blog.entries()
    expect(shape(entries)).toEqual([
      ['item', 'blog-labels', 'Marcadores'],
      ['separator', 'blog-sep', ''],
      ['heading', 'blog-recent', 'Recentes'],
      ['item', 'post:blog/Rebase sem medo.md', 'Rebase sem medo'],
      ['item', 'post:blog/Antigos/2025-01-01.md', 'Um post antigo'],
    ])
    expect(item(entries, 'Rebase sem medo').current).toBe(true)
    expect(item(entries, 'Um post antigo').current).toBe(false)
    const children = item(entries, 'Marcadores').children?.() ?? []
    expect(shape(children)).toEqual([
      ...labels
        .slice(0, MENU_CAP)
        .map(({ label }) => ['item', `label:${label}`, label] as (string | undefined)[]),
      ['separator', 'blog-labels-sep-all', ''],
      ['item', 'blog-labels-all', 'Ver todos (13)…'],
    ])
    const first = item(children, 'marcador 01')
    expect([first.meta, first.name]).toEqual(['1', 'marcador 01, 1'])
    first.onActivate?.()
    item(children, 'Ver todos (13)…').onActivate?.()
    item(entries, 'Um post antigo').onActivate?.()
    expect(went.map(routeHref)).toEqual([
      '#/blog?marcador=marcador+01',
      '#/blog',
      '#/blog/post/Antigos/2025-01-01.md',
    ])
  })
})

describe('menu bar: a module’s area', () => {
  const sondaAt = (path: string[] = [], query = ''): Route => ({
    name: 'module',
    module: 'sonda',
    path,
    query,
  })

  it('stands in its group’s place and, until the module has a menu of its own, leads to it', () => {
    stopModules()
    stopModules = startModules([...APP_MODULES, probeModule])
    const { ctx, went } = context()
    const menus = buildMenus(NO_MENU_DATA, ctx)
    const ids = menus.map((entry) => entry.id)
    expect(ids.indexOf('sonda')).toBe(ids.indexOf('interview') + 1)
    const probe = menu(menus, 'sonda')
    expect(probe.label).toBe('Sonda')
    const only = items(probe.entries())
    expect(only.map((entry) => entry.label)).toEqual(['Sonda'])
    only[0]?.onActivate?.()
    expect(went).toEqual([sondaAt()])
  })

  it('lists what the module’s menu declares, the place on screen marked', async () => {
    stopModules()
    stopModules = startModules([...APP_MODULES, probeModule])
    const { ctx, went } = context(sondaAt(['item', 'exemplo']))
    const entries = menu(
      buildMenus(NO_MENU_DATA, { ...ctx, moduleMenus: await moduleMenus('sonda') }),
      'sonda',
    ).entries()
    expect(entries.map((entry) => entry.kind)).toEqual(['item', 'separator', 'item'])
    expect(items(entries).map((entry) => [entry.label, entry.current])).toEqual([
      ['Todas as sondas', false],
      ['Exemplo', true],
    ])
    items(entries)[0]?.onActivate?.()
    items(entries)[1]?.onActivate?.()
    expect(went).toEqual([sondaAt(), sondaAt(['item', 'exemplo'])])

    // The module learns where it is: on its list, the list is the place on screen.
    const atList = context(sondaAt())
    const listed = menu(
      buildMenus(NO_MENU_DATA, { ...atList.ctx, moduleMenus: await moduleMenus('sonda') }),
      'sonda',
    ).entries()
    expect(items(listed).map((entry) => entry.current)).toEqual([true, false])
  })

  it('gives the module what it read last, null before, and cuts a long list with "Ver todos"', () => {
    stopModules()
    stopModules = startModules([...APP_MODULES, probeModule])
    const seen: unknown[] = []
    const listing: ModuleMenu<ProbeLocation, string[]> = {
      entries: (context, names) => {
        seen.push(names)
        if (names === null) return [{ kind: 'heading', id: 'sonda-lendo', label: 'Lendo a sonda' }]
        return context.capped(
          'sonda-itens',
          names.map((name) => context.item(`sonda:${name}`, name, { item: name, tab: 'resumo' })),
          { item: null, tab: 'resumo' },
        )
      },
    }
    const sondaMenus = new Map<string, ModuleMenu<unknown, unknown>>([['sonda', listing]])
    const { ctx, went } = context(sondaAt(['item', 'n1']))

    const before = menu(
      buildMenus(NO_MENU_DATA, { ...ctx, moduleMenus: sondaMenus }),
      'sonda',
    ).entries()
    expect(before.map((entry) => entry.id)).toEqual(['sonda-lendo'])

    const names = Array.from({ length: MENU_CAP + 2 }, (_, n) => `n${String(n + 1)}`)
    const read = new Map<string, unknown>([['sonda', names]])
    const entries = menu(
      buildMenus(NO_MENU_DATA, { ...ctx, moduleMenus: sondaMenus, moduleMenuData: read }),
      'sonda',
    ).entries()
    expect(seen).toEqual([null, names])
    expect(entries.map((entry) => entry.id)).toEqual([
      ...names.slice(0, MENU_CAP).map((name) => `sonda:${name}`),
      'sonda-itens-sep-all',
      'sonda-itens-all',
    ])
    expect(item(entries, 'n1').current).toBe(true)
    item(entries, `Ver todos (${String(MENU_CAP + 2)})…`).onActivate?.()
    expect(went).toEqual([sondaAt()])

    // With few, the list as it is.
    const few = menu(
      buildMenus(NO_MENU_DATA, {
        ...ctx,
        moduleMenus: sondaMenus,
        moduleMenuData: new Map([['sonda', ['n1', 'n2']]]),
      }),
      'sonda',
    ).entries()
    expect(few.map((entry) => entry.id)).toEqual(['sonda:n1', 'sonda:n2'])
  })

  it('gives the module nothing of where it is when another area is on screen', () => {
    stopModules()
    stopModules = startModules([...APP_MODULES, probeModule])
    const seen: unknown[] = []
    const watching: ModuleMenu<unknown, unknown> = {
      entries: (context) => {
        seen.push(context.here)
        return []
      },
    }
    for (const route of [parseHash('#/courses'), sondaAt(['item', 'B'], 'aba=detalhe')]) {
      const { ctx } = context(route)
      menu(
        buildMenus(NO_MENU_DATA, { ...ctx, moduleMenus: new Map([['sonda', watching]]) }),
        'sonda',
      ).entries()
    }
    expect(seen).toEqual([null, { item: 'B', tab: 'detalhe' }])
  })
})

describe('menu bar: Hoje', () => {
  it('Início and Revisão lead to their views, with counts', async () => {
    const { ctx, went, daily } = context()
    const review = await moduleMenus('review')
    const menus = buildMenus(NO_MENU_DATA, {
      ...ctx,
      moduleMenus: review,
      moduleMenuData: new Map([['review', 4]]),
    })
    const home = menu(menus, 'home').entries()
    item(home, 'Nota de hoje').onActivate?.()
    expect(daily()).toBe(1)
    expect(item(home, 'Início').current).toBe(true)
    const reviews = menu(menus, 'review').entries()
    expect(item(reviews, 'Revisar agora').meta).toBe('4')
    expect(item(reviews, 'Revisar agora').name).toBe('Revisar agora, 4 revisões')
    item(reviews, 'Revisar agora').onActivate?.()
    expect(went.map(routeHref)).toEqual(['#/review?comecar'])
    const none = buildMenus(NO_MENU_DATA, {
      ...ctx,
      moduleMenus: review,
      moduleMenuData: new Map([['review', 0]]),
    })
    expect(items(menu(none, 'review').entries())[0]).toMatchObject({
      label: 'Nenhuma revisão pendente',
      disabled: true,
    })
  })

  it("Revisão's menu says the navigation's count until its own reading answers", async () => {
    const { ctx } = context()
    const review = await moduleMenus('review')
    const counted = buildMenus(NO_MENU_DATA, {
      ...ctx,
      counts: { review: 2 },
      moduleMenus: review,
    })
    expect(item(menu(counted, 'review').entries(), 'Revisar agora').meta).toBe('2')
    const unknown = buildMenus(NO_MENU_DATA, { ...ctx, counts: {}, moduleMenus: review })
    expect(items(menu(unknown, 'review').entries())[0]).toMatchObject({ label: 'Lendo…' })
  })
})

describe('menu bar: Notas', () => {
  it('lists the folders of "Minhas notas" two levels deep and the recent notes', () => {
    const tree = [
      { path: 'notes', kind: 'dir' as const, size: 0, mtime: 0 },
      { path: 'notes/estruturas', kind: 'dir' as const, size: 0, mtime: 0 },
      { path: 'notes/estruturas/arvores', kind: 'dir' as const, size: 0, mtime: 0 },
      { path: 'notes/estruturas/arvores/avl', kind: 'dir' as const, size: 0, mtime: 0 },
      { path: 'notes/estruturas/Heap.md', kind: 'file' as const, size: 1, mtime: 5 },
      { path: 'notes/Grafos.md', kind: 'file' as const, size: 1, mtime: 9 },
      { path: 'courses/c/course.md', kind: 'file' as const, size: 1, mtime: 99 },
      { path: 'daily/2026-12-01.md', kind: 'file' as const, size: 1, mtime: 7 },
    ]
    const notes = tree
      .filter((entry) => entry.path.endsWith('.md'))
      .map((entry) => ({
        path: entry.path,
        title: entry.path.slice(entry.path.lastIndexOf('/') + 1, -3),
        mtime: entry.mtime,
      }))
    const summary = notesSummary(tree, notes)
    expect(summary.folders).toEqual([
      { path: 'daily', name: 'Diário', children: [] },
      {
        path: 'notes/estruturas',
        name: 'estruturas',
        children: [{ path: 'notes/estruturas/arvores', name: 'arvores' }],
      },
    ])
    // A course's file is not one of "Minhas notas".
    expect(summary.recent.map((note) => note.title)).toEqual(['Grafos', '2026-12-01', 'Heap'])

    const { ctx, went, revealed } = context()
    const entries = menu(buildMenus(data({ notes: summary }), ctx), 'notes').entries()
    const folder = item(entries, 'estruturas')
    folder.onActivate?.()
    item(folder.children?.() ?? [], 'arvores').onActivate?.()
    item(entries, 'Grafos').onActivate?.()
    expect(revealed).toEqual(['notes/estruturas', 'notes/estruturas/arvores'])
    expect(went).toEqual([{ name: 'note', path: 'notes/Grafos.md' }])
    expect(item(entries, 'Diário').children).toBeUndefined()
    // A daily note is listed by its day in words, and still opens its file.
    expect(
      items(entries)
        .slice(-3)
        .map((entry) => entry.label),
    ).toEqual(['Grafos', 'Ontem, terça-feira, 1 de dezembro', 'Heap'])
    item(entries, 'Ontem, terça-feira, 1 de dezembro').onActivate?.()
    expect(went.at(-1)).toEqual({ name: 'note', path: 'daily/2026-12-01.md' })
  })
})

describe('menu bar: Cursos', () => {
  // Cursos' own menu (its tests are the module's): what the bar does with it, through the bar.
  const withCourses = async (ctx: MenuContext, courses: CourseSummary[]) =>
    menu(
      buildMenus(NO_MENU_DATA, {
        ...ctx,
        moduleMenus: await moduleMenus('courses'),
        moduleMenuData: new Map([['courses', courses]]),
      }),
      'courses',
    ).entries()

  it('lists a few courses directly, each with its next lesson and lessons', async () => {
    const { ctx, went } = context()
    const courses = [course('courses/a', 'A', ['Backend']), course('courses/b', 'B', undefined, 1)]
    const entries = await withCourses(ctx, courses)
    expect(items(entries).map((entry) => [entry.label, entry.meta])).toEqual([
      ['A', '0/2'],
      ['B', '1/2'],
    ])
    const lessons = item(entries, 'B').children?.() ?? []
    item(entries, 'B').onActivate?.()
    items(lessons)[0]?.onActivate?.()
    expect(went).toEqual([parseHash('#/courses/b'), parseHash('#/courses/b/01')])
  })

  it('with more courses, goes category → courses → lessons, every level a place', async () => {
    const { ctx, went } = context()
    const courses = [
      course('courses/py', 'Python web', ['Backend', 'Python']),
      course('courses/api', 'FastAPI', ['backend', 'python']),
      course('courses/go', 'Go', ['Backend', 'Go']),
      course('courses/sql', 'SQL', ['Backend']),
      course('courses/react', 'React', ['Frontend']),
      course('courses/css', 'CSS', ['Frontend']),
      course('courses/alg', 'Álgebra'),
    ]
    expect(courses.length).toBeGreaterThan(FEW_COURSES)
    const entries = await withCourses(ctx, courses)
    const backend = item(entries, 'Backend')
    const python = item(backend.children?.() ?? [], 'Python')
    const inPython = python.children?.() ?? []
    const lessons = item(inPython, 'FastAPI').children?.() ?? []
    backend.onActivate?.()
    python.onActivate?.()
    item(inPython, 'FastAPI').onActivate?.()
    items(lessons)[0]?.onActivate?.()
    item(entries, 'Sem categoria').onActivate?.()
    expect(went.map(routeHref)).toEqual([
      '#/courses?categoria=Backend',
      '#/courses?categoria=Backend%2FPython',
      '#/courses/api',
      '#/courses/api/01',
      '#/courses?sem-categoria',
    ])
  })

  it('cuts a long list and ends it with "Ver todos", and marks the course on screen', async () => {
    const { ctx, went } = context(parseHash('#/courses/c3'))
    const courses = Array.from({ length: 30 }, (_, index) =>
      course(`courses/c${String(index)}`, `Curso ${String(index)}`),
    )
    const entries = await withCourses(ctx, courses)
    expect(items(entries)).toHaveLength(MENU_CAP + 1)
    expect(item(entries, 'Curso 3').current).toBe(true)
    item(entries, 'Ver todos (30)…').onActivate?.()
    expect(went).toEqual([parseHash('#/courses')])
  })
})

/** A problem as the index lists it. */
function indexedProblem(
  dir: string,
  topics: string[],
  difficulty?: 'easy' | 'hard',
  at?: string,
): IndexedProblem {
  return {
    path: `${dir}/problem.md`,
    dir,
    title: dir.slice(9),
    topics,
    patterns: [],
    solutions: [],
    size: 1,
    mtime: 1,
    issues: [],
    status: 'untried',
    attempts: 0,
    ...(difficulty === undefined ? {} : { difficulty }),
    ...(at === undefined ? {} : { lastAttemptAt: at }),
  }
}

/** The bar on `hash`, with what the index lists of the problems (or, with null, not read yet). */
async function problemsMenu(hash: string, problems: IndexedProblem[] | null) {
  const { ctx, went } = context(parseHash(hash))
  const summary = problems === null ? null : problemsSummary(problems)
  const menus = buildMenus(NO_MENU_DATA, {
    ...ctx,
    moduleMenus: await installedMenus(),
    ...(summary === null ? {} : { moduleMenuData: new Map([['problems', summary]]) }),
  })
  return { problems: menu(menus, 'problems'), went }
}

describe('menu bar: Problemas, its items with the index read and before', () => {
  it('says it is reading until the problems are read, and when there are none', async () => {
    const before = await problemsMenu('#/', null)
    expect(before.problems.label).toBe('Problemas')
    expect(shape(before.problems.entries())).toEqual([['item', 'problems-loading', 'Lendo…']])
    const none = await problemsMenu('#/problems', [])
    expect(none.problems.current).toBe(true)
    expect(shape(none.problems.entries())).toEqual([
      ['item', 'problems-none', 'Nenhum problema ainda'],
    ])
  })

  it('lists topics, difficulties and the recent problems, each going to its place', async () => {
    const { problems, went } = await problemsMenu('#/problems/b', [
      indexedProblem('problems/a', ['grafos'], 'easy', '2026-12-01T10:00:00Z'),
      indexedProblem('problems/b', ['Grafos', 'heap'], 'hard', '2026-12-02T10:00:00Z'),
      indexedProblem('problems/c', []),
    ])
    expect(problems.current).toBe(true)
    const entries = problems.entries()
    expect(shape(entries)).toEqual([
      ['item', 'problems-topics', 'Por tópico'],
      ['item', 'problems-difficulty', 'Por dificuldade'],
      ['separator', 'problems-sep', ''],
      ['heading', 'problems-recent', 'Recentes'],
      ['item', 'problem:problems/b', 'b'],
      ['item', 'problem:problems/a', 'a'],
      ['item', 'problem:problems/c', 'c'],
    ])
    expect(items(entries).map((entry) => entry.current)).toEqual([false, false, true, false, false])
    const topics = item(entries, 'Por tópico').children?.() ?? []
    expect(shape(topics)).toEqual([
      ['item', 'topic:grafos', 'grafos'],
      ['item', 'topic:heap', 'heap'],
    ])
    const difficulty = item(entries, 'Por dificuldade').children?.() ?? []
    expect(shape(difficulty)).toEqual([
      ['item', 'difficulty:easy', 'Fácil'],
      ['item', 'difficulty:medium', 'Médio'],
      ['item', 'difficulty:hard', 'Difícil'],
    ])
    for (const entry of [...items(entries), ...items(topics), ...items(difficulty)]) {
      entry.onActivate?.()
    }
    expect(went.map(routeHref)).toEqual([
      '#/problems',
      '#/problems',
      '#/problems/b',
      '#/problems/a',
      '#/problems/c',
      '#/problems?topico=grafos',
      '#/problems?topico=heap',
      '#/problems?dificuldade=easy',
      '#/problems?dificuldade=medium',
      '#/problems?dificuldade=hard',
    ])
  })

  it('says so when no problem has a topic, and cuts a long list of topics', async () => {
    const plain = await problemsMenu('#/', [indexedProblem('problems/a', [])])
    const none = item(plain.problems.entries(), 'Por tópico').children?.() ?? []
    expect(shape(none)).toEqual([['item', 'problems-topics-none', 'Nenhum problema com tópico']])
    const many = Array.from({ length: MENU_CAP + 2 }, (_, n) =>
      indexedProblem(`problems/p${String(n)}`, [`t${String(n).padStart(2, '0')}`]),
    )
    const long = await problemsMenu('#/', many)
    const topics = item(long.problems.entries(), 'Por tópico').children?.() ?? []
    expect(shape(topics.slice(MENU_CAP))).toEqual([
      ['separator', 'problems-topics-sep-all', ''],
      ['item', 'problems-topics-all', `Ver todos (${String(MENU_CAP + 2)})…`],
    ])
  })
})

/** What the Roadmaps menu lists of each roadmap, as read from the index. */
interface TrackLine {
  path: string
  title: string
  done: number
  total: number
}

/** The Roadmaps menu with these roadmaps read (null: not read yet), and where its items went. */
async function tracksMenu(hash: string, tracks: TrackLine[] | null) {
  const { ctx, went } = context(parseHash(hash))
  const menus = buildMenus(NO_MENU_DATA, {
    ...ctx,
    moduleMenus: await installedMenus(),
    ...(tracks === null ? {} : { moduleMenuData: new Map([['tracks', tracks]]) }),
  })
  return { tracks: menu(menus, 'tracks'), went }
}

describe('menu bar: Roadmaps, its items with the index read and before', () => {
  it('says it is reading until the roadmaps are read, and when there are none', async () => {
    const before = await tracksMenu('#/', null)
    expect(before.tracks.label).toBe('Roadmaps')
    expect(before.tracks.current).toBe(false)
    expect(shape(before.tracks.entries())).toEqual([['item', 'tracks-loading', 'Lendo…']])
    expect(items(before.tracks.entries())[0]?.disabled).toBe(true)
    const none = await tracksMenu('#/tracks', [])
    expect(none.tracks.current).toBe(true)
    expect(shape(none.tracks.entries())).toEqual([['item', 'tracks-none', 'Nenhum roadmap ainda']])
  })

  it('lists each roadmap with its blocks done, going to its map', async () => {
    const { tracks, went } = await tracksMenu('#/tracks/Sub/B%201.md', [
      { path: 'tracks/A.md', title: 'Algoritmos', done: 1, total: 4 },
      { path: 'tracks/Sub/B 1.md', title: 'Banco de dados', done: 0, total: 2 },
      { path: 'tracks/Vazio.md', title: 'Vazio', done: 0, total: 0 },
    ])
    expect(tracks.current).toBe(true)
    const entries = tracks.entries()
    expect(shape(entries)).toEqual([
      ['item', 'track:tracks/A.md', 'Algoritmos'],
      ['item', 'track:tracks/Sub/B 1.md', 'Banco de dados'],
      ['item', 'track:tracks/Vazio.md', 'Vazio'],
    ])
    expect(items(entries).map((entry) => [entry.meta, entry.name, entry.current])).toEqual([
      ['1/4', 'Algoritmos, 1 de 4', false],
      ['0/2', 'Banco de dados, 0 de 2', true],
      // Without blocks, no count and no spoken count.
      [undefined, undefined, false],
    ])
    for (const entry of items(entries)) entry.onActivate?.()
    expect(went.map(routeHref)).toEqual([
      '#/tracks/A.md',
      '#/tracks/Sub/B%201.md',
      '#/tracks/Vazio.md',
    ])
  })

  it('cuts a long list with "Ver todos", which goes to the list', async () => {
    const many = Array.from({ length: MENU_CAP + 3 }, (_, n) => ({
      path: `tracks/r${String(n).padStart(2, '0')}.md`,
      title: `R${String(n)}`,
      done: 0,
      total: 1,
    }))
    const { tracks, went } = await tracksMenu('#/', many)
    const entries = tracks.entries()
    expect(entries).toHaveLength(MENU_CAP + 2)
    expect(shape(entries.slice(MENU_CAP))).toEqual([
      ['separator', 'tracks-sep-all', ''],
      ['item', 'tracks-all', `Ver todos (${String(MENU_CAP + 3)})…`],
    ])
    item(entries, `Ver todos (${String(MENU_CAP + 3)})…`).onActivate?.()
    tracks.onActivate?.()
    expect(went.map(routeHref)).toEqual(['#/tracks', '#/tracks'])
  })
})

describe('menu bar: Problemas, Flashcards, Roadmaps, Configurações', () => {
  it('Problemas by topic, by difficulty and the recent ones', async () => {
    const { problems, went } = await problemsMenu('#/', [
      indexedProblem('problems/a', ['grafos'], 'easy', '2026-12-01T10:00:00Z'),
      indexedProblem('problems/b', ['Grafos', 'heap'], 'hard', '2026-12-02T10:00:00Z'),
      indexedProblem('problems/c', []),
    ])
    const entries = problems.entries()
    const topics = item(entries, 'Por tópico').children?.() ?? []
    expect(items(topics).map((entry) => [entry.label, entry.meta])).toEqual([
      ['grafos', '2'],
      ['heap', '1'],
    ])
    const difficulty = item(entries, 'Por dificuldade').children?.() ?? []
    expect(items(difficulty).map((entry) => [entry.label, entry.meta])).toEqual([
      ['Fácil', '1'],
      ['Médio', '0'],
      ['Difícil', '1'],
    ])
    item(topics, 'heap').onActivate?.()
    item(difficulty, 'Difícil').onActivate?.()
    item(entries, 'Por tópico').onActivate?.()
    expect(
      items(entries)
        .slice(2)
        .map((entry) => entry.label),
    ).toEqual(['b', 'a', 'c'])
    expect(went.map(routeHref)).toEqual([
      '#/problems?topico=heap',
      '#/problems?dificuldade=hard',
      '#/problems',
    ])
  })

  it('Flashcards by category, then packs with what is due', async () => {
    const { ctx, went } = context()
    const decks: DeckFolderSummary = {
      name: '',
      path: 'flashcards',
      decks: 3,
      children: [
        {
          name: 'Programação',
          path: 'flashcards/Programação',
          decks: 2,
          children: [
            {
              name: 'Python',
              path: 'flashcards/Programação/Python',
              decks: 2,
              children: [],
              packs: [
                { dir: 'flashcards/Programação/Python/Básico', title: 'Python básico', due: 3 },
                { dir: 'flashcards/Programação/Python/Avançado', title: 'Avançado', due: 0 },
              ],
            },
          ],
          packs: [],
        },
        { name: 'Vazia', path: 'flashcards/Vazia', decks: 0, children: [], packs: [] },
      ],
      packs: [{ dir: 'flashcards/Solto', title: 'Solto', due: 0 }],
    }
    const menus = buildMenus(NO_MENU_DATA, {
      ...ctx,
      moduleMenus: await moduleMenus('decks'),
      moduleMenuData: new Map([['decks', decks]]),
    })
    const entries = menu(menus, 'decks').entries()
    expect(entries.map((entry) => (entry.kind === 'separator' ? '—' : entry.label))).toEqual([
      'Programação',
      '—',
      'Solto',
    ])
    const python = item(item(entries, 'Programação').children?.() ?? [], 'Python')
    const packs = python.children?.() ?? []
    expect(items(packs).map((entry) => [entry.label, entry.meta, entry.name])).toEqual([
      ['Python básico', '3', 'Python básico, 3 cartões para hoje'],
      ['Avançado', undefined, undefined],
    ])
    python.onActivate?.()
    item(packs, 'Python básico').onActivate?.()
    expect(went.map(routeHref)).toEqual([
      '#/flashcards/c/Programa%C3%A7%C3%A3o/Python',
      '#/flashcards/p/Programa%C3%A7%C3%A3o/Python/B%C3%A1sico',
    ])
  })

  it('Roadmaps, each a place', async () => {
    const { ctx, went } = context({ name: 'settings', section: 'dados' })
    const menus = buildMenus(NO_MENU_DATA, {
      ...ctx,
      moduleMenus: await installedMenus(),
      moduleMenuData: new Map([
        ['tracks', [{ path: 'tracks/T.md', title: 'T', done: 1, total: 4 }]],
      ]),
    })
    item(menu(menus, 'tracks').entries(), 'T').onActivate?.()
    expect(went.map(routeHref)).toEqual(['#/tracks/T.md'])
  })
})

describe('menu bar: Enxuto', () => {
  it('names each area at the top of its menu, the only place its name shows', async () => {
    const { ctx } = context()
    const menus = buildMenus(NO_MENU_DATA, {
      ...ctx,
      titled: true,
      moduleMenus: await installedMenus(),
    })
    for (const id of ['home', 'tasks', 'notes', 'tracks', 'graph']) {
      const [first] = menu(menus, id).entries()
      expect(first).toEqual({
        kind: 'heading',
        id: `${id}-title`,
        label: menu(menus, id).label,
        title: true,
      })
    }
    // Without it, a menu starts with what it holds.
    expect(menu(buildMenus(NO_MENU_DATA, ctx), 'home').entries()[0]?.kind).toBe('item')
  })

  it('shows every area of a folded group by itself: there are no group titles to fold to', () => {
    const { ctx } = context()
    const menus = buildMenus(NO_MENU_DATA, {
      ...ctx,
      titled: true,
      folded: new Set(['library']),
      fold: () => undefined,
    })
    expect(menus.some((entry) => entry.id.startsWith('group:'))).toBe(false)
    expect(menus.map((entry) => entry.id)).toContain('readings')
    expect((menu(menus, 'readings').context ?? []).map((entry) => entry.id)).not.toContain('fold')
  })
})

describe('menu bar: reading', () => {
  it('reads again only the areas a change touches', () => {
    expect([...areasTouched(['notes/a.md', 'flashcards/p/deck.md'])].sort()).toEqual(['notes'])
    expect(areasTouched(['']).size).toBe(1)
    expect(areasTouched([]).size).toBe(1)
    // The blog's, Cursos', Flashcards', Problemas' and Roadmaps' folders, Tarefas' tasks and
    // Revisão's cards written anywhere, are their modules' menus' to read (see module-menus.ts).
    expect([...areasTouched(['courses/x/course.md'])]).toEqual([])
    expect([...areasTouched(['blog/Post.md'])]).toEqual([])
    expect([...areasTouched(['problems/x/problem.md'])]).toEqual([])
    expect([...areasTouched(['tracks/T.md'])]).toEqual([])
  })

  it('builds and opens every menu of a large vault in a few milliseconds', async () => {
    const many = 2000
    const tree = Array.from({ length: many }, (_, index) => ({
      path: `notes/area ${String(index % 40)}/sub ${String(index % 7)}/Nota ${String(index)}.md`,
      kind: 'file' as const,
      size: 1,
      mtime: index,
    }))
    const notes = notesSummary(
      tree,
      tree.map((entry) => ({ path: entry.path, title: entry.path, mtime: entry.mtime })),
    )
    const courses = Array.from({ length: 300 }, (_, index) =>
      course(`courses/c${String(index)}`, `Curso ${String(index)}`, [
        `Área ${String(index % 9)}`,
        `Tema ${String(index % 5)}`,
      ]),
    )
    const { ctx } = context()
    const arrived = await moduleMenus('courses')
    const started = performance.now()
    const menus = buildMenus(data({ notes }), {
      ...ctx,
      moduleMenus: arrived,
      moduleMenuData: new Map([['courses', courses]]),
    })
    // Opening every menu and every submenu, as far as they go.
    const open = (entries: readonly MenuBarEntry[]): number =>
      items(entries).reduce((sum, entry) => sum + 1 + open(entry.children?.() ?? []), 0)
    const opened = menus.reduce((sum, entry) => sum + open(entry.entries()), 0)
    const ms = performance.now() - started
    expect(opened).toBeGreaterThan(100)
    expect(notes.folders).toHaveLength(40)
    expect(ms).toBeLessThan(250)
  })
})
