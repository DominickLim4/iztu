import type { Page } from '@playwright/test'
import { expect, test, vaultFiles, writeVaultFile, type AppFixture } from './app/fixtures'
import { pressShortcut } from './app/keys'

// Fontes in the built app, in the place of Cursos: nothing arrives by itself, not even for someone
// who studies software; the Acervos panel suggests the collection to them, and adding it writes
// its categories as Markdown in fontes/, each with its theme group; the page shows them grouped;
// a guide shows its path, where to start and its links, each opening in another tab, and filters
// them; a link added by the dialog is one line more in the guide's file and nothing else changes;
// the search finds links across the guides; a roadmap shows its guides under "Onde estudar" and
// opens one beside it. A category the collection wrote before groups existed is grouped by its
// name and never rewritten; "Adicionar o que falta" never writes over a file. A course left from
// Cursos opens as a note. No request leaves the app's address: the app never fetches a site, not
// even its icon.

const greeting = /^Bo(m dia|a tarde|a noite)\./

function outsideRequests(app: AppFixture): string[] {
  const outside: string[] = []
  app.context.on('request', (request) => {
    const url = request.url()
    if (url.startsWith('data:') || url.startsWith('blob:')) return
    if (new URL(url).origin !== app.server.origin) outside.push(url)
  })
  return outside
}

async function fileText(page: Page, path: string): Promise<string | undefined> {
  for (let attempt = 1; ; attempt++) {
    try {
      return (await vaultFiles(page))[path]?.replace(/^\d+ /u, '')
    } catch (error) {
      if (attempt >= 5) throw error
    }
  }
}

async function guideFiles(page: Page): Promise<string[]> {
  return Object.keys(await vaultFiles(page))
    .filter((path) => path.startsWith('fontes/'))
    .sort()
}

async function createVault(app: AppFixture, settings?: unknown): Promise<void> {
  await app.open()
  await app.page.getByRole('button', { name: 'Começar' }).click()
  await expect(app.page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  if (settings !== undefined) {
    await writeVaultFile(app.page, '.studydom/settings.json', JSON.stringify(settings))
    await app.page.reload()
    await expect(app.page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  }
}

const ROADMAP = [
  '---',
  'type: track',
  'id: t-python',
  'title: Python do zero',
  'category: Linguagens',
  '---',
  'Da sintaxe aos pacotes.',
  '',
  '## Básico',
  '',
  '- Variáveis',
  '',
].join('\n')

test.describe('fontes', () => {
  test('the collection added from Acervos, a guide, a link added, the search and a roadmap', async ({
    app,
  }) => {
    test.setTimeout(120_000)
    const outside = outsideRequests(app)
    const { page } = app
    await createVault(app, { study: { field: 'software' } })

    // ---- the first visit brings nothing: Acervos, suggested by the opening's answer -------------
    await page.getByRole('navigation').getByRole('link', { name: 'Fontes', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Fontes' })).toBeVisible()
    await expect(page.getByText('Nenhuma fonte ainda')).toBeVisible()
    expect(await guideFiles(page)).toEqual([])
    await page.getByRole('button', { name: 'Acervos' }).last().click()
    const acervos = page.getByRole('dialog', { name: 'Acervos' })
    const desenvolvimento = acervos.getByRole('listitem', { name: 'Desenvolvimento de software' })
    await expect(desenvolvimento).toContainText('Sugerido pela sua resposta na abertura')
    await expect(desenvolvimento).toContainText(/25 categorias, \d{3} links/u)
    // Every state the action goes through, from the click to "Adicionado".
    await page.evaluate(() => {
      const seen: string[] = []
      Object.assign(window, { acervoStates: seen })
      const read = () => {
        const action = document.querySelector('.src-acervo-action')
        const button = action?.querySelector('button')
        const state =
          button === null || button === undefined
            ? `text:${action?.textContent ?? ''}`
            : `button:${button.textContent}:${button.getAttribute('aria-busy') ?? 'idle'}`
        if (seen.at(-1) !== state) seen.push(state)
      }
      read()
      new MutationObserver(read).observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      })
    })
    await desenvolvimento.getByRole('button', { name: 'Adicionar' }).click()
    await expect(desenvolvimento.getByText('Adicionado')).toBeVisible()
    await expect(
      page.getByText('25 categorias adicionadas de Desenvolvimento de software.'),
    ).toBeVisible()
    // Busy until the new files are read: never "Adicionar" again for a moment before "Adicionado".
    const states = await page.evaluate(
      () => (window as unknown as { acervoStates: string[] }).acervoStates,
    )
    const busyFrom = states.findIndex((state) => state.endsWith(':true'))
    expect(busyFrom).toBeGreaterThan(-1)
    expect(states.slice(busyFrom).filter((state) => !state.endsWith(':true'))).toEqual([
      'text:Adicionado',
    ])
    await acervos.getByRole('button', { name: 'Fechar' }).first().click()
    await expect(acervos).toBeHidden()
    await expect(page.getByText(/^25 categorias, \d{3} links$/u)).toBeVisible()
    await expect.poll(async () => (await guideFiles(page)).length).toBe(25)
    expect(await guideFiles(page)).toContain('fontes/Python.md')

    // ---- grouped by theme, each group with its categories ------------------------------------------
    const groups = page.locator('.src-groups').getByRole('heading', { level: 2 })
    await expect(groups).toHaveText([
      'Fundamentos',
      'Linguagens',
      'Frontend',
      'Backend',
      'Fullstack e mobile',
      'Arquitetura',
      'Infra e DevOps',
      'Carreira',
    ])
    await expect(
      page.getByRole('region', { name: 'Linguagens' }).getByRole('heading', { level: 3 }),
    ).toHaveText(['JavaScript', 'TypeScript', 'Python'])
    const settings = JSON.parse((await fileText(page, '.studydom/settings.json')) ?? '{}') as {
      sources?: unknown
      study?: { field?: unknown }
    }
    expect(settings.sources).toBeUndefined()
    expect(settings.study?.field).toBe('software')
    const python = (await fileText(page, 'fontes/Python.md')) ?? ''
    expect(python).toMatch(
      /^---\ntype: sources\nid: [0-9A-HJKMNP-TV-Z]{26}\ntitle: Python\nicon: [a-z-]+\ngroup: linguagens\n/u,
    )

    // ---- a guide: where to start, its links in another tab ---------------------------------------
    await page.getByRole('link', { name: 'Python', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Python' })).toBeVisible()
    await expect(page).toHaveURL(/#\/fontes\/Python$/u)
    await expect(page.getByRole('region', { name: 'Por onde começar' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Caminho' })).toHaveText('Fontes›Linguagens')
    // Filters inside the guide, each with how many links it keeps.
    const all = await page.locator('.src-link').count()
    const video = page.getByRole('group', { name: 'Mostrar só' }).getByRole('button', {
      name: /^Vídeo/u,
    })
    const videos = Number(/\d+/u.exec((await video.textContent()) ?? '')?.[0])
    await video.click()
    await expect(page.locator('.src-link')).toHaveCount(videos)
    await expect(page.getByRole('status').filter({ hasText: / de \d+ links$/u })).toHaveText(
      `${String(videos)} de ${String(all)} links`,
    )
    await page.getByRole('button', { name: 'Limpar filtros' }).click()
    await expect(page.locator('.src-link')).toHaveCount(all)
    const first = page.locator('.src-link-name').first()
    await expect(first).toHaveAttribute('target', '_blank')
    await expect(first).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(first).toHaveAttribute('href', /^https:\/\//u)

    // ---- "Adicionar link": its line (and a blank one), the rest of the file as it was ------------
    await page.getByRole('button', { name: 'Adicionar link' }).click()
    const dialog = page.getByRole('dialog', { name: 'Adicionar link' })
    await dialog.getByRole('textbox', { name: 'Endereço' }).fill('ftp://example.org/x')
    await dialog.getByRole('textbox', { name: 'Nome' }).fill('Meu site de exercícios')
    await dialog.getByRole('button', { name: 'Adicionar' }).click()
    await expect(
      dialog.getByText('Use um endereço que comece com https:// ou http://.'),
    ).toBeVisible()
    await dialog.getByRole('textbox', { name: 'Endereço' }).fill('https://example.org/exercicios')
    await dialog.getByRole('textbox', { name: 'Para que serve' }).fill('Exercícios curtos.')
    await dialog.getByRole('button', { name: 'Prática' }).click()
    await dialog.getByRole('button', { name: 'Adicionar' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('link', { name: /^Meu site de exercícios/u })).toBeVisible()
    const added =
      '- [Meu site de exercícios](https://example.org/exercicios) — Exercícios curtos. [prática]'
    await expect.poll(() => fileText(page, 'fontes/Python.md')).toContain(added)
    const after = (await fileText(page, 'fontes/Python.md')) ?? ''
    // With no section chosen it goes before the first one, as a block of its own.
    expect(after).toBe(python.replace('\n\n## Para começar', `\n\n${added}\n\n## Para começar`))

    // ---- the search, across every guide --------------------------------------------------------
    await page.getByRole('navigation', { name: 'Caminho' }).getByRole('link').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Fontes' })).toBeVisible()
    await page.getByRole('searchbox', { name: 'Buscar nas fontes' }).fill('exercícios curtos')
    await expect(page.getByRole('link', { name: /^Meu site de exercícios/u })).toBeVisible()
    await expect(page.locator('.src-link')).toHaveCount(1)

    // ---- a roadmap: "Onde estudar", opened beside it -------------------------------------------
    await writeVaultFile(page, 'tracks/Python do zero.md', ROADMAP)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.getByRole('navigation').getByRole('link', { name: 'Roadmaps', exact: true }).click()
    await page
      .locator('.rml-card')
      .filter({ hasText: 'Python do zero' })
      .getByRole('link')
      .first()
      .click()
    await expect(page.getByRole('heading', { level: 1, name: 'Python do zero' })).toBeVisible()
    const study = page.getByRole('navigation', { name: 'Onde estudar' })
    await expect(study.getByRole('link').first()).toContainText('Python')
    await study
      .getByRole('link', { name: /^Python/u })
      .first()
      .click()
    await expect(page.getByRole('heading', { level: 1, name: 'Python', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Python do zero' })).toBeVisible()
    expect(await fileText(page, 'tracks/Python do zero.md')).toBe(ROADMAP)

    expect(outside).toEqual([])
  })

  test('what the collection wrote before groups is grouped, and what is missing never overwrites', async ({
    app,
  }) => {
    const { page } = app
    await createVault(app)
    // A category the collection wrote before groups existed (no group), and one of the person's.
    const mine =
      '---\ntype: sources\ntitle: Minhas fontes de Python\n---\n- [Meu](https://example.org/) — O meu.\n'
    const own = '---\ntype: sources\ntitle: Receitas\ngroup: Cozinha\n---\n'
    await writeVaultFile(page, 'fontes/Python.md', mine)
    await writeVaultFile(page, 'fontes/Receitas.md', own)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await page.getByRole('navigation').getByRole('link', { name: 'Fontes', exact: true }).click()
    await expect(
      page
        .getByRole('region', { name: 'Linguagens' })
        .getByRole('heading', { level: 3, name: 'Minhas fontes de Python' }),
    ).toBeVisible()
    // A group the app does not know: in Outras, without an error.
    await expect(
      page.getByRole('region', { name: 'Outras' }).getByRole('heading', { level: 3 }),
    ).toHaveText(['Receitas'])

    await pressShortcut(page, 'Mod+K')
    await page.keyboard.type('Abrir acervos')
    await page.keyboard.press('Enter')
    const acervos = page.getByRole('dialog', { name: 'Acervos' })
    const desenvolvimento = acervos.getByRole('listitem', { name: 'Desenvolvimento de software' })
    // Nobody said they study software here: nothing is marked as suggested.
    await expect(desenvolvimento).not.toContainText('Sugerido')
    await desenvolvimento.getByRole('button', { name: 'Adicionar o que falta (24)' }).click()
    await expect(
      page.getByText('24 categorias adicionadas; 1 pulada porque já existia com o mesmo nome.'),
    ).toBeVisible()
    await expect(desenvolvimento.getByText('Adicionado')).toBeVisible()
    await expect.poll(async () => (await guideFiles(page)).length).toBe(26)
    // Read, never rewritten: grouping by its name changed nothing in the file.
    expect(await fileText(page, 'fontes/Python.md')).toBe(mine)
    expect(await fileText(page, 'fontes/Receitas.md')).toBe(own)
    await page.keyboard.press('Escape')
    await expect(acervos).toBeHidden()
    await expect(
      page
        .getByRole('region', { name: 'Linguagens' })
        .getByRole('heading', { level: 3, name: 'Minhas fontes de Python' }),
    ).toBeVisible()

    // The category dialog writes the group chosen, and only then.
    await page.getByRole('link', { name: 'Receitas', exact: true }).click()
    await expect(page.getByRole('navigation', { name: 'Caminho' })).toHaveText('Fontes›Outras')
    await page.getByRole('button', { name: 'Mais ações de Receitas' }).click()
    await page.getByRole('menuitem', { name: 'Editar categoria' }).click()
    const dialog = page.getByRole('dialog', { name: 'Editar categoria' })
    await dialog.getByRole('combobox', { name: 'Grupo' }).selectOption({ label: 'Carreira' })
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('navigation', { name: 'Caminho' })).toHaveText('Fontes›Carreira')
    await expect.poll(() => fileText(page, 'fontes/Receitas.md')).toContain('group: carreira')

    // "Outras" on a category the collection groups by its name stays in Outras: it is written.
    await page.getByRole('navigation', { name: 'Caminho' }).getByRole('link').click()
    await page.getByRole('link', { name: 'Minhas fontes de Python', exact: true }).click()
    await expect(page.getByRole('navigation', { name: 'Caminho' })).toHaveText('Fontes›Linguagens')
    await page.getByRole('button', { name: 'Mais ações de Minhas fontes de Python' }).click()
    await page.getByRole('menuitem', { name: 'Editar categoria' }).click()
    await dialog.getByRole('combobox', { name: 'Grupo' }).selectOption({ label: 'Outras' })
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('navigation', { name: 'Caminho' })).toHaveText('Fontes›Outras')
    await expect.poll(() => fileText(page, 'fontes/Python.md')).toContain('group: outras')

    // So does a new one whose name the collection knows ("Cloud" would read as Infra e DevOps).
    await page.getByRole('navigation', { name: 'Caminho' }).getByRole('link').click()
    const before = await guideFiles(page)
    await page.getByRole('button', { name: 'Mais ações de Fontes' }).click()
    await page.getByRole('menuitem', { name: 'Nova categoria' }).click()
    const created = page.getByRole('dialog', { name: 'Nova categoria' })
    await created.getByRole('textbox', { name: 'Nome' }).fill('Cloud')
    await created.getByRole('button', { name: 'Criar' }).click()
    await expect(created).toBeHidden()
    await expect(page.getByRole('navigation', { name: 'Caminho' })).toHaveText('Fontes›Outras')
    await expect.poll(async () => (await guideFiles(page)).length).toBe(before.length + 1)
    const path = (await guideFiles(page)).find((file) => !before.includes(file)) ?? ''
    expect(await fileText(page, path)).toContain('group: outras')
  })

  test('a course left from Cursos opens as a note, and Cursos is no longer an area', async ({
    app,
  }) => {
    const { page } = app
    await createVault(app)
    await writeVaultFile(
      page,
      'courses/Python/course.md',
      '---\ntype: course\nid: c-py\ntitle: Python\n---\n## Básico\n- [[01-a]]\n',
    )
    await writeVaultFile(
      page,
      'courses/Python/01-a.md',
      '---\ntype: lesson\nid: l-a\ncourse: c-py\ntitle: Variáveis\n---\nTexto da aula.\n',
    )
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Cursos' })).toHaveCount(0)
    await page.getByRole('navigation').getByRole('link', { name: 'Notas', exact: true }).click()
    await page
      .getByRole('treeitem', { name: /courses/u })
      .first()
      .click()
    await page
      .getByRole('treeitem', { name: /Python/u })
      .first()
      .click()
    await page
      .getByRole('treeitem', { name: /Variáveis|01-a/u })
      .first()
      .click()
    await expect(page.getByText('Texto da aula.')).toBeVisible()
    await expect(page).toHaveURL(/#\/notes\/courses\/Python\/01-a\.md/u)
    expect(await fileText(page, 'courses/Python/01-a.md')).toBe(
      '---\ntype: lesson\nid: l-a\ncourse: c-py\ntitle: Variáveis\n---\nTexto da aula.\n',
    )
  })
})
