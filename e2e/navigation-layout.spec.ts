import type { Locator, Page } from '@playwright/test'
import { DEVICE_DEFAULTS, expect, test, vaultFiles } from './app/fixtures'

// The areas' layout in the built app: in Configurações › Aparência › "Áreas do app", an area moved
// into another group by the keyboard and another hidden by its switch; the bar follows at once and
// again after a reload (the layout is kept in the vault's settings, `navigation.items`); an area
// hidden by a right click on the bar; a hidden area opened by its address shows its screen with a
// line that offers to show it again; "Restaurar a ordem padrão" brings everything back.

const greeting = /^Bo(m dia|a tarde|a noite)\./

const DEFAULT_BAR = [
  'Início',
  'Tarefas',
  'Revisão',
  'Notas',
  'Fontes',
  'Roadmaps',
  'Flashcards',
  'Leituras',
  'Grafo',
  'Quadros',
  'Problemas',
  'Questões',
  'Entrevistas',
  'Blog',
  'Configurações',
]

/** The menu bar's top items shown, left to right ("Mais" is shown only when some do not fit). */
async function barItems(page: Page): Promise<string[]> {
  return page
    .locator('.app-menubar-row .ui-menubar-trigger:not([data-overflow]) .ui-menu-label')
    .evaluateAll((labels) => labels.map((label) => label.textContent))
}

/** The sidebar's groups, each with its areas, top to bottom. */
async function sidebarGroups(page: Page): Promise<[string, string[]][]> {
  return page
    .locator('.app-sidebar .app-nav-group')
    .evaluateAll((groups) =>
      groups.map((group): [string, string[]] => [
        group.querySelector('.app-nav-group-label')?.textContent ?? '',
        [...group.querySelectorAll('.app-nav-label')].map((label) => label.textContent),
      ]),
    )
}

async function storedItems(page: Page): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const entry = (await vaultFiles(page))['.studydom/settings.json']
      if (entry === undefined) return undefined
      const settings = JSON.parse(entry.slice(entry.indexOf(' ') + 1)) as {
        navigation?: { items?: unknown }
      }
      return settings.navigation?.items
    } catch (error) {
      if (attempt >= 5) throw error
    }
  }
}

test.describe('the areas of the app, with the menu bar', () => {
  test.use({ device: { ...DEVICE_DEFAULTS, 'nav-mode': 'menubar' } })

  test('moves one area, hides another, keeps both after a reload, and restores', async ({
    app,
  }) => {
    test.setTimeout(120_000)
    const { page } = app
    await app.open()
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect.poll(() => barItems(page)).toEqual(DEFAULT_BAR)

    await page.getByRole('menubar').getByRole('menuitem', { name: 'Configurações' }).click()
    const section = page.getByRole('group', { name: 'Áreas do app' })

    // Fontes goes down past Roadmaps, Flashcards, Leituras, Grafo, Quadros and the divider of
    // Prática.
    await section.getByRole('button', { name: /^Fontes, 5 de 16: mover/u }).focus()
    for (let step = 0; step < 6; step++) await page.keyboard.press('ArrowDown')
    await expect(section.getByText('Fontes agora está em Prática, 1 de 4.')).toBeAttached()

    // Flashcards leaves the bar by its switch.
    const decks = section.getByRole('switch', { name: 'Mostrar Flashcards' })
    await decks.focus()
    await page.keyboard.press('Space')
    await expect(decks).not.toBeChecked()

    const changed = [
      'Início',
      'Tarefas',
      'Revisão',
      'Notas',
      'Roadmaps',
      'Leituras',
      'Grafo',
      'Quadros',
      'Fontes',
      'Problemas',
      'Questões',
      'Entrevistas',
      'Blog',
      'Configurações',
    ]
    await expect.poll(() => barItems(page)).toEqual(changed)
    // Seven changes, each its own write: where the engine keeps file times in whole seconds
    // (WebKit), each write waits for the next second, and the last lands about 7 s later.
    await expect
      .poll(() => storedItems(page), { timeout: 15_000 })
      .toEqual([
        { group: 'today' },
        { area: 'home' },
        { area: 'tasks' },
        { area: 'review' },
        { group: 'library' },
        { area: 'notes' },
        { area: 'tracks' },
        { area: 'decks', hidden: true },
        { area: 'readings' },
        { area: 'graph' },
        { area: 'boards' },
        { group: 'practice' },
        { area: 'references' },
        { area: 'problems' },
        { area: 'questions' },
        { area: 'interview' },
        { group: 'writing' },
        { area: 'blog' },
      ])

    // ---- kept: the same bar after a reload ---------------------------------------------------
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect.poll(() => barItems(page)).toEqual(changed)

    // ---- a right click on the bar hides Blog -------------------------------------------------
    await page
      .getByRole('menubar')
      .getByRole('menuitem', { name: 'Blog' })
      .click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Ocultar Blog' }).click()
    await expect.poll(() => barItems(page)).toEqual(changed.filter((name) => name !== 'Blog'))

    // ---- Blog opened by its address: its screen, with the line that shows it again -----------
    await page.evaluate(() => {
      location.hash = '#/blog'
    })
    const line = page.getByText('A área Blog está oculta na navegação.')
    await expect(line).toBeVisible()
    await page.getByRole('button', { name: 'Mostrar Blog' }).click()
    await expect(line).toBeHidden()
    await expect.poll(() => barItems(page)).toEqual(changed)

    // ---- "Restaurar a ordem padrão" ------------------------------------------------------------
    await page.getByRole('menubar').getByRole('menuitem', { name: 'Configurações' }).click()
    await section.getByRole('button', { name: 'Restaurar a ordem padrão' }).click()
    await expect.poll(() => barItems(page)).toEqual(DEFAULT_BAR)
    await expect(section.getByRole('switch', { name: 'Mostrar Flashcards' })).toBeChecked()
  })
})

test.describe('the areas of the app, with the sidebar', () => {
  test('hides an area by a right click and organizes them from the same menu', async ({ app }) => {
    test.setTimeout(90_000)
    const { page } = app
    await app.open()
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()

    const nav = page.locator('.app-sidebar').getByRole('navigation')
    await nav.getByRole('link', { name: 'Blog' }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Ocultar Blog' }).click()
    // Escrita had only Blog: the group goes with it.
    await expect
      .poll(() => sidebarGroups(page))
      .toEqual([
        ['Hoje', ['Início', 'Tarefas', 'Revisão']],
        [
          'Biblioteca',
          ['Notas', 'Fontes', 'Roadmaps', 'Flashcards', 'Leituras', 'Grafo', 'Quadros'],
        ],
        ['Prática', ['Problemas', 'Questões', 'Entrevistas']],
      ])
    await expect.poll(() => storedItems(page)).toContainEqual({ area: 'blog', hidden: true })
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect.poll(() => sidebarGroups(page)).toHaveLength(3)

    await nav.getByRole('link', { name: 'Notas' }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Organizar áreas…' }).click()
    const section = page.getByRole('group', { name: 'Áreas do app' })
    await expect(section).toBeFocused()
    await expect(section.getByRole('switch', { name: 'Mostrar Blog' })).not.toBeChecked()
  })
})

/** Holds the mouse on `from`, moves it in steps to `to` (a point on the page), and lets go. */
async function dragTo(
  page: Page,
  from: Locator,
  to: { x: number; y: number },
  { release = true }: { release?: boolean } = {},
): Promise<void> {
  const box = await from.boundingBox()
  if (box === null) throw new Error('nothing to drag')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 12 })
  if (release) await page.mouse.up()
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('not on screen')
  return box
}

test.describe('dragging an area to another place', () => {
  test('in the sidebar: within its group, into another, Desfazer; a click still goes', async ({
    app,
  }) => {
    test.setTimeout(90_000)
    const { page } = app
    await app.open()
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    const nav = page.locator('.app-sidebar').getByRole('navigation')
    const link = (name: string) => nav.getByRole('link', { name, exact: true })

    // Fontes goes below Roadmaps: the line shows where while the mouse is held.
    const roadmaps = await boxOf(link('Roadmaps'))
    await dragTo(
      page,
      link('Fontes'),
      { x: roadmaps.x + 40, y: roadmaps.y + roadmaps.height - 2 },
      { release: false },
    )
    await expect(page.locator('.app-nav-drag-line')).toBeVisible()
    await expect(page.locator('.app-nav-drag-ghost')).toBeVisible()
    await page.mouse.up()
    await expect(page.locator('.app-nav-drag-line')).toHaveCount(0)
    await expect(page.locator('.app-nav-drag-ghost')).toHaveCount(0)
    const library = ['Notas', 'Roadmaps', 'Fontes', 'Flashcards', 'Leituras', 'Grafo', 'Quadros']
    await expect.poll(() => sidebarGroups(page)).toContainEqual(['Biblioteca', library])
    await expect(page.getByText('Fontes agora está em Biblioteca, 3 de 7.')).toBeVisible()
    // Letting go over the area is no click on it: the screen stays.
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(link('Fontes')).not.toHaveAttribute('aria-current', 'page')
    await expect
      .poll(() => storedItems(page))
      .toEqual(
        expect.arrayContaining([{ area: 'tracks' }, { area: 'references' }, { area: 'decks' }]),
      )
    const stored = (await storedItems(page)) as { area?: string }[]
    const order = stored.map((entry) => entry.area)
    expect(order.indexOf('references')).toBe(order.indexOf('tracks') + 1)

    // Problemas goes up into Biblioteca, first; Desfazer takes it back.
    const notes = await boxOf(link('Notas'))
    await dragTo(page, link('Problemas'), { x: notes.x + 40, y: notes.y + 2 })
    await expect
      .poll(() => sidebarGroups(page))
      .toContainEqual(['Biblioteca', ['Problemas', ...library]])
    await expect(page.getByText('Problemas agora está em Biblioteca, 1 de 8.')).toBeVisible()
    await page.getByRole('button', { name: 'Desfazer' }).click()
    await expect
      .poll(() => sidebarGroups(page))
      .toContainEqual(['Prática', ['Problemas', 'Questões', 'Entrevistas']])

    // Esc while held puts it back; the release after it goes nowhere.
    const before = await sidebarGroups(page)
    const blog = await boxOf(link('Blog'))
    await dragTo(page, link('Leituras'), { x: blog.x + 40, y: blog.y + 2 }, { release: false })
    await expect(page.locator('.app-nav-drag-line')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.app-nav-drag-line')).toHaveCount(0)
    await page.mouse.move(blog.x + 40, blog.y + 8, { steps: 3 })
    await page.mouse.up()
    expect(await sidebarGroups(page)).toEqual(before)
    await expect(link('Leituras')).not.toHaveAttribute('aria-current', 'page')

    // A press that moves a pixel or two is still a click.
    const tasks = await boxOf(link('Tarefas'))
    await page.mouse.move(tasks.x + 30, tasks.y + tasks.height / 2)
    await page.mouse.down()
    await page.mouse.move(tasks.x + 32, tasks.y + tasks.height / 2 + 2)
    await page.mouse.up()
    await expect(link('Tarefas')).toHaveAttribute('aria-current', 'page')
    expect(await sidebarGroups(page)).toEqual(before)
  })

  test.describe('in the menu bar', () => {
    test.use({ device: { ...DEVICE_DEFAULTS, 'nav-mode': 'menubar' } })

    test('takes Blog into Biblioteca, before Notas', async ({ app }) => {
      test.setTimeout(60_000)
      const { page } = app
      await app.open()
      await page.getByRole('button', { name: 'Começar' }).click()
      await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
      await expect.poll(() => barItems(page)).toEqual(DEFAULT_BAR)
      const bar = page.getByRole('menubar')
      const notes = await boxOf(bar.getByRole('menuitem', { name: 'Notas' }))
      await dragTo(
        page,
        bar.getByRole('menuitem', { name: 'Blog' }),
        { x: notes.x + 3, y: notes.y + notes.height / 2 },
        { release: false },
      )
      await expect(page.locator('.app-nav-drag-line')).toBeVisible()
      await page.mouse.up()
      const moved = DEFAULT_BAR.filter((name) => name !== 'Blog')
      moved.splice(3, 0, 'Blog')
      await expect.poll(() => barItems(page)).toEqual(moved)
      await expect(page.getByText('Blog agora está em Biblioteca, 1 de 8.')).toBeVisible()
      await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
      await expect.poll(() => storedItems(page)).toContainEqual({ area: 'blog' })
      const stored = (await storedItems(page)) as { area?: string; group?: string }[]
      const library = stored.findIndex((entry) => entry.group === 'library')
      expect(stored[library + 1]).toEqual({ area: 'blog' })
    })
  })
})

/**
 * What is wrong with the menu bar's row as drawn: a top item (or the profile chip) over another,
 * past the row's edge, or not the element found at its own centre.
 */
async function barClashes(page: Page): Promise<string[]> {
  return page.locator('.app-menubar-row').evaluate((row) => {
    const edge = row.getBoundingClientRect()
    const items = [
      ...row.querySelectorAll<HTMLElement>(
        '.ui-menubar-trigger:not([data-overflow]), .app-menubar-entry .app-nav-item',
      ),
    ].map((element) => ({
      name: element.getAttribute('aria-label') ?? element.innerText.replace(/\s+/gu, ' ').trim(),
      element,
      box: element.getBoundingClientRect(),
    }))
    const found: string[] = []
    items.forEach(({ name, element, box }, index) => {
      if (box.left < edge.left - 0.5 || box.right > edge.right + 0.5)
        found.push(`${name}: past the edge`)
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      if (hit === null || !element.contains(hit)) found.push(`${name}: covered`)
      for (const other of items.slice(index + 1)) {
        const across = Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left)
        if (across > 0.5) found.push(`${name} over ${other.name}`)
      }
    })
    return found
  })
}

for (const textScale of [100, 150]) {
  test.describe(`the menu bar with every area, text at ${String(textScale)}%`, () => {
    test.use({
      device: {
        ...DEVICE_DEFAULTS,
        'nav-mode': 'menubar',
        ...(textScale === 100 ? {} : { reading: { textScale } }),
      },
    })

    test('never draws one item over another, from 1024 to 1920 wide', async ({ app }) => {
      test.setTimeout(90_000)
      const { page } = app
      await app.open()
      await page.getByRole('button', { name: 'Começar' }).click()
      await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
      await page.evaluate(() => document.fonts.ready)

      const found: string[] = []
      for (let width = 1024; width <= 1920; width += 64) {
        await page.setViewportSize({ width, height: 720 })
        await page.mouse.move(width / 2, 600)
        await page.waitForTimeout(100)
        found.push(...(await barClashes(page)).map((line) => `${String(width)}: ${line}`))
      }
      expect(found).toEqual([])

      // At the narrowest, what does not fit is in "Mais", each area still a place.
      await page.setViewportSize({ width: 1024, height: 720 })
      const bar = page.getByRole('menubar')
      await bar.getByRole('menuitem', { name: 'Mais áreas' }).click()
      await page.getByRole('menu').getByRole('menuitem', { name: 'Blog' }).click()
      await expect(page).toHaveURL(/#\/blog$/u)
      await bar.getByRole('menuitem', { name: 'Configurações' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Aparência' })).toBeVisible()
    })
  })
}
