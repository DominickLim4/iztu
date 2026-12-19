import type { Page } from '@playwright/test'
import { expect, test, vaultFiles, writeVaultFile, type AppFixture } from './app/fixtures'
import { pressShortcut } from './app/keys'

// Fontes in the built app, in the place of Cursos: for someone who studies software the ready-made
// guides arrive on the first visit, written as Markdown in fontes/; a guide shows where to start
// and its links, each opening in another tab; a link added by the dialog is one line more in the
// guide's file and nothing else changes; the search finds links across the guides; a roadmap shows
// its guides under "Onde estudar" and opens one beside it. A course left from Cursos opens as a
// note. No request leaves the app's address: the app never fetches a site, not even its icon.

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
  test('the ready-made guides, a guide, a link added, the search and a roadmap', async ({
    app,
  }) => {
    test.setTimeout(120_000)
    const outside = outsideRequests(app)
    const { page } = app
    await createVault(app, { study: { field: 'software' } })

    // ---- the first visit brings the ready-made guides ------------------------------------------
    await page.getByRole('navigation').getByRole('link', { name: 'Fontes', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Fontes' })).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 2, name: 'Treino de algoritmos' }),
    ).toBeVisible()
    await expect(page.getByText(/^25 categorias, \d{3} links$/u)).toBeVisible()
    await expect.poll(async () => (await guideFiles(page)).length).toBe(25)
    expect(await guideFiles(page)).toContain('fontes/Python.md')
    const settings = JSON.parse((await fileText(page, '.studydom/settings.json')) ?? '{}') as {
      sources?: { seeded?: unknown }
      study?: { field?: unknown }
    }
    expect(settings.sources?.seeded).toBe(1)
    expect(settings.study?.field).toBe('software')
    const python = (await fileText(page, 'fontes/Python.md')) ?? ''
    expect(python).toMatch(/^---\ntype: sources\nid: [0-9A-HJKMNP-TV-Z]{26}\ntitle: Python\n/u)

    // ---- a guide: where to start, its links in another tab ---------------------------------------
    await page.getByRole('link', { name: 'Python', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Python' })).toBeVisible()
    await expect(page).toHaveURL(/#\/fontes\/Python$/u)
    await expect(page.getByRole('region', { name: 'Por onde começar' })).toBeVisible()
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
    await page.getByRole('navigation', { name: 'Voltar para Fontes' }).getByRole('link').click()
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

  test('without software, nothing arrives by itself; the button adds it, never over a file', async ({
    app,
  }) => {
    const { page } = app
    await createVault(app)
    await writeVaultFile(
      page,
      'fontes/Python.md',
      '---\ntype: sources\ntitle: Minhas fontes de Python\n---\n- [Meu](https://example.org/) — O meu.\n',
    )
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await pressShortcut(page, 'Mod+K')
    await page.keyboard.type('Adicionar o acervo pronto')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: 'Fontes' })).toBeVisible()
    await expect(
      page.getByText('24 categorias adicionadas; 1 pulada porque já existia com o mesmo nome.'),
    ).toBeVisible()
    await expect.poll(async () => (await guideFiles(page)).length).toBe(25)
    expect(await fileText(page, 'fontes/Python.md')).toBe(
      '---\ntype: sources\ntitle: Minhas fontes de Python\n---\n- [Meu](https://example.org/) — O meu.\n',
    )
    await expect(
      page.getByRole('heading', { level: 2, name: 'Minhas fontes de Python' }),
    ).toBeVisible()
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
